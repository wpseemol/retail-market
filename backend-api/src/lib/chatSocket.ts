import type { IncomingMessage, Server } from "node:http";
import type { Duplex } from "node:stream";
import jwt from "jsonwebtoken";
import { WebSocket, WebSocketServer } from "ws";
import { env } from "./env.js";
import { prisma } from "./prisma.js";

/**
 * Real-time layer for store chat.
 *
 * - Browsers connect to `/ws/chat?ticket=<jwt>`; the ticket is minted by `POST /api/chat/ws-ticket`
 *   (the session token lives in an httpOnly cookie, so JS cannot send it itself).
 * - Messages are always written through the REST API (validation, limits, DB); this module only
 *   pushes events to open sockets and tracks who is online.
 * - If sockets are blocked by the host, clients fall back to polling and the dashboard keeps the
 *   store "online" through `POST /api/chat/heartbeat`.
 * - State is per process. Run one process, or put Redis pub/sub in front before scaling out.
 */

export const CHAT_WS_PATH = "/ws/chat";
const TICKET_TTL_SECONDS = 60;
/** A dashboard tab that has not pinged for this long no longer counts as online. */
const HEARTBEAT_TTL_MS = 75_000;
const SWEEP_MS = 20_000;
const PING_MS = 30_000;
const MAX_WATCHES = 10;
const MAX_FRAMES_PER_WINDOW = 40;
const FRAME_WINDOW_MS = 10_000;

export type ChatSide = "customer" | "store";

export type ChatEvent =
  | { type: "message"; chat_id: string; message: unknown }
  | { type: "read"; chat_id: string; side: ChatSide }
  | { type: "typing"; chat_id: string; side: ChatSide }
  /** The shopper deleted the conversation: the store side shows it as closed. */
  | { type: "closed"; chat_id: string }
  | { type: "presence"; vendor_id: string; online: boolean; last_seen_at: string | null };

type TicketPayload = { typ: "chat_ws"; sub: string; as: ChatSide };

type Client = WebSocket & {
  userId?: string;
  side?: ChatSide;
  alive?: boolean;
  watching?: Set<string>;
  frames?: { count: number; resetAt: number };
};

const sockets = new Map<string, Set<Client>>();
/** vendorId → customer sockets watching that store's presence. */
const watchers = new Map<string, Set<Client>>();
const heartbeats = new Map<string, number>();
const lastSeen = new Map<string, number>();
const lastBroadcast = new Map<string, boolean>();
const memberCache = new Map<string, { ids: string[]; at: number }>();
/** Presence / team key for platform chats (no store): the active moderators answer them. */
export const PLATFORM_CHAT_ID = "0";
const OVERSIGHT_KEY = "oversight";

export function signChatTicket(userId: bigint, side: ChatSide) {
  const payload: TicketPayload = { typ: "chat_ws", sub: userId.toString(), as: side };
  return jwt.sign(payload, env.jwtSecret, { expiresIn: TICKET_TTL_SECONDS });
}

function readTicket(raw: string | null): TicketPayload | null {
  if (!raw) return null;
  try {
    const decoded = jwt.verify(raw, env.jwtSecret, { algorithms: ["HS256"] }) as Partial<TicketPayload>;
    if (decoded.typ !== "chat_ws" || !decoded.sub) return null;
    if (decoded.as !== "customer" && decoded.as !== "store") return null;
    return { typ: "chat_ws", sub: decoded.sub, as: decoded.as };
  } catch {
    return null;
  }
}

/**
 * The team that answers a chat, cached briefly (presence checks run often):
 * a store's owner + helpers, or — for platform chats (`null` / `0`) — the active moderators.
 */
export async function storeMemberIds(vendorId: bigint | null): Promise<string[]> {
  const key = vendorId === null ? PLATFORM_CHAT_ID : vendorId.toString();
  const cached = memberCache.get(key);
  if (cached && Date.now() - cached.at < 30_000) return cached.ids;

  if (key === PLATFORM_CHAT_ID) {
    const moderators = await prisma.user.findMany({
      where: { role: "moderator", status: "active", deleted_at: null },
      select: { id: true },
    });
    const list = moderators.map((m) => m.id.toString());
    memberCache.set(key, { ids: list, at: Date.now() });
    return list;
  }

  const [vendor, members] = await Promise.all([
    prisma.vendor.findUnique({ where: { id: vendorId! }, select: { user_id: true } }),
    prisma.vendorMember.findMany({ where: { vendor_id: vendorId! }, select: { user_id: true } }),
  ]);
  const ids = new Set(members.map((m) => m.user_id.toString()));
  if (vendor) ids.add(vendor.user_id.toString());
  const list = [...ids];
  memberCache.set(key, { ids: list, at: Date.now() });
  return list;
}

/**
 * Platform staff who oversee every chat (super admins and admins). They are never counted for
 * presence — only the store team makes a store "online" — but they receive live events and may
 * read and answer any conversation from the dashboard inbox.
 */
export async function oversightIds(): Promise<string[]> {
  const cached = memberCache.get(OVERSIGHT_KEY);
  if (cached && Date.now() - cached.at < 30_000) return cached.ids;
  const staff = await prisma.user.findMany({
    where: { role: { in: ["super_admin", "admin"] }, status: "active", deleted_at: null },
    select: { id: true },
  });
  const ids = staff.map((u) => u.id.toString());
  memberCache.set(OVERSIGHT_KEY, { ids, at: Date.now() });
  return ids;
}

/** Everyone who should receive live events for a chat on the store side: the team + oversight staff. */
export async function chatRecipientIds(vendorId: bigint | null): Promise<string[]> {
  const [members, oversight] = await Promise.all([storeMemberIds(vendorId), oversightIds()]);
  return [...new Set([...members, ...oversight])];
}

export function forgetStoreMembers(vendorId: bigint) {
  memberCache.delete(vendorId.toString());
}

function userOnline(userId: string, now = Date.now()) {
  if ((sockets.get(userId)?.size ?? 0) > 0) return true;
  const beat = heartbeats.get(userId);
  return beat !== undefined && now - beat < HEARTBEAT_TTL_MS;
}

function touchLastSeen(userId: string) {
  lastSeen.set(userId, Date.now());
}

/** Dashboard heartbeat for hosts where sockets are unavailable. */
export function recordHeartbeat(userId: bigint) {
  const id = userId.toString();
  heartbeats.set(id, Date.now());
  touchLastSeen(id);
}

export async function storePresence(vendorId: bigint | null): Promise<{
  online: boolean;
  last_seen_at: string | null;
}> {
  const ids = await storeMemberIds(vendorId);
  const now = Date.now();
  if (ids.some((id) => userOnline(id, now))) return { online: true, last_seen_at: null };
  const seen = ids.reduce((max, id) => Math.max(max, lastSeen.get(id) ?? 0), 0);
  return { online: false, last_seen_at: seen ? new Date(seen).toISOString() : null };
}

function send(client: Client, event: ChatEvent) {
  if (client.readyState !== WebSocket.OPEN) return;
  try {
    client.send(JSON.stringify(event));
  } catch {
    /* socket closed between the check and the write */
  }
}

/** Push an event to every open socket of the given users, optionally only one side. */
export function emitToUsers(userIds: Array<string | bigint>, event: ChatEvent, side?: ChatSide) {
  for (const raw of userIds) {
    const set = sockets.get(raw.toString());
    if (!set) continue;
    for (const client of set) {
      if (side && client.side !== side) continue;
      send(client, event);
    }
  }
}

/**
 * Deliver an event to the shopper of a chat. In a support chat the "shopper" can be a store owner
 * answering website support from the dashboard (a store-side socket), so those chats are sent to
 * all of that user's sockets; store chats only go to the storefront (customer-side) ones.
 */
export function emitToChatCustomer(chat: { vendor_id: bigint | null; customer_id: bigint }, event: ChatEvent) {
  emitToUsers([chat.customer_id], event, chat.vendor_id === null ? undefined : "customer");
}

async function broadcastPresence(vendorId: string, force = false) {
  const set = watchers.get(vendorId);
  if (!set || set.size === 0) return;
  const presence = await storePresence(vendorId === PLATFORM_CHAT_ID ? null : BigInt(vendorId));
  if (!force && lastBroadcast.get(vendorId) === presence.online) return;
  lastBroadcast.set(vendorId, presence.online);
  const event: ChatEvent = { type: "presence", vendor_id: vendorId, ...presence };
  for (const client of set) send(client, event);
}

/** Store the user works for (if any) — used to refresh watchers when they connect / leave. */
async function vendorIdsForUser(userId: string): Promise<string[]> {
  const [member, owned, account] = await Promise.all([
    prisma.vendorMember.findMany({ where: { user_id: BigInt(userId) }, select: { vendor_id: true } }),
    prisma.vendor.findMany({ where: { user_id: BigInt(userId) }, select: { id: true } }),
    prisma.user.findUnique({ where: { id: BigInt(userId) }, select: { role: true } }),
  ]);
  return [
    ...new Set([
      ...member.map((m) => m.vendor_id.toString()),
      ...owned.map((v) => v.id.toString()),
      ...(account?.role === "moderator" ? [PLATFORM_CHAT_ID] : []),
    ]),
  ];
}

async function refreshPresenceForUser(userId: string) {
  const vendors = await vendorIdsForUser(userId).catch(() => []);
  await Promise.all(vendors.map((v) => broadcastPresence(v)));
}

function originAllowed(req: IncomingMessage) {
  const origin = req.headers.origin;
  // Non-browser clients send no Origin; a browser always does.
  if (!origin) return true;
  return env.corsOrigins.includes(origin.replace(/\/$/, ""));
}

function reject(socket: Duplex, status: number, text: string) {
  socket.write(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\n\r\n`);
  socket.destroy();
}

function handleFrame(client: Client, raw: string) {
  const now = Date.now();
  const frames = client.frames ?? { count: 0, resetAt: now + FRAME_WINDOW_MS };
  if (now > frames.resetAt) {
    frames.count = 0;
    frames.resetAt = now + FRAME_WINDOW_MS;
  }
  frames.count += 1;
  client.frames = frames;
  if (frames.count > MAX_FRAMES_PER_WINDOW) {
    client.close(1008, "Too many messages");
    return;
  }

  let data: { type?: unknown; vendor_id?: unknown; chat_id?: unknown };
  try {
    data = JSON.parse(raw) as typeof data;
  } catch {
    return;
  }

  if (data.type === "watch" && client.side === "customer") {
    const vendorId = typeof data.vendor_id === "string" && /^\d{1,19}$/.test(data.vendor_id) ? data.vendor_id : null;
    if (!vendorId) return;
    const watching = client.watching ?? (client.watching = new Set());
    if (!watching.has(vendorId) && watching.size >= MAX_WATCHES) return;
    watching.add(vendorId);
    const set = watchers.get(vendorId) ?? new Set<Client>();
    set.add(client);
    watchers.set(vendorId, set);
    void storePresence(vendorId === PLATFORM_CHAT_ID ? null : BigInt(vendorId)).then((presence) =>
      send(client, { type: "presence", vendor_id: vendorId, ...presence }),
    );
    return;
  }

  if (data.type === "typing" && typeof data.chat_id === "string" && /^\d{1,19}$/.test(data.chat_id)) {
    void relayTyping(client, BigInt(data.chat_id));
  }
}

async function relayTyping(client: Client, chatId: bigint) {
  if (!client.userId || !client.side) return;
  const chat = await prisma.storeChat.findUnique({
    where: { id: chatId },
    select: { id: true, vendor_id: true, customer_id: true },
  });
  if (!chat) return;
  // In a support chat the shopper may be a store owner typing from the dashboard (a store-side socket).
  const asCustomer =
    client.side === "customer" || (chat.vendor_id === null && chat.customer_id.toString() === client.userId);
  const event: ChatEvent = { type: "typing", chat_id: chat.id.toString(), side: asCustomer ? "customer" : "store" };
  if (asCustomer) {
    if (chat.customer_id.toString() !== client.userId) return;
    emitToUsers(await chatRecipientIds(chat.vendor_id), event, "store");
  } else {
    const members = await chatRecipientIds(chat.vendor_id);
    if (!members.includes(client.userId)) return;
    emitToChatCustomer(chat, event);
  }
}

function dropClient(client: Client) {
  const userId = client.userId;
  if (userId) {
    const set = sockets.get(userId);
    set?.delete(client);
    if (set && set.size === 0) {
      sockets.delete(userId);
      touchLastSeen(userId);
    }
  }
  for (const vendorId of client.watching ?? []) watchers.get(vendorId)?.delete(client);
  if (userId && client.side === "store") void refreshPresenceForUser(userId);
}

let started = false;

/** Attach the chat WebSocket endpoint to the HTTP server (works behind Passenger too). */
export function attachChatSocket(server: Server) {
  if (started) return;
  started = true;

  const wss = new WebSocketServer({ noServer: true, maxPayload: 2048 });

  server.on("upgrade", (req, socket, head) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname !== CHAT_WS_PATH) {
      // Not ours (another upgrade handler may exist); leave the socket alone only if nobody else listens.
      if (server.listenerCount("upgrade") <= 1) reject(socket, 404, "Not Found");
      return;
    }
    if (!originAllowed(req)) return reject(socket, 403, "Forbidden");

    const ticket = readTicket(url.searchParams.get("ticket"));
    if (!ticket) return reject(socket, 401, "Unauthorized");

    wss.handleUpgrade(req, socket, head, (ws) => {
      const client = ws as Client;
      client.userId = ticket.sub;
      client.side = ticket.as;
      client.alive = true;

      const set = sockets.get(ticket.sub) ?? new Set<Client>();
      set.add(client);
      sockets.set(ticket.sub, set);
      touchLastSeen(ticket.sub);

      client.on("pong", () => {
        client.alive = true;
      });
      client.on("message", (data) => handleFrame(client, data.toString()));
      client.on("close", () => dropClient(client));
      client.on("error", () => dropClient(client));

      client.send(JSON.stringify({ type: "ready" }));
      if (ticket.as === "store") void refreshPresenceForUser(ticket.sub);
    });
  });

  const ping = setInterval(() => {
    for (const set of sockets.values()) {
      for (const client of set) {
        if (client.alive === false) {
          client.terminate();
          continue;
        }
        client.alive = false;
        client.ping();
      }
    }
  }, PING_MS);

  // Heartbeat-only stores never trigger a close event, so re-check watched stores periodically.
  const sweep = setInterval(() => {
    for (const vendorId of watchers.keys()) void broadcastPresence(vendorId);
  }, SWEEP_MS);

  ping.unref();
  sweep.unref();
}
