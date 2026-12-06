import { createHash, randomUUID } from "node:crypto";
import type { Request, Response } from "express";
import { z } from "zod";
import type { DeviceType, UserRole } from "@prisma/client";
import { countryFromIp } from "./geo.js";
import { prisma } from "./prisma.js";
import { clientAddress } from "./rateLimit.js";
import {
  issueAuthTokens,
  tokenTtlsForRole,
  verifyAccessToken,
  verifyRefreshToken,
} from "./token.js";

/** Mirrors Prisma `LoginMethod` enum. */
type LoginMethod = "password" | "google" | "facebook" | "apple" | "refresh";

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function parseUserAgent(userAgent: string | undefined): {
  device_type: DeviceType;
  browser: string | null;
  os: string | null;
} {
  const ua = userAgent ?? "";
  const lower = ua.toLowerCase();

  let device_type: DeviceType = "unknown";
  if (/ipad|tablet|kindle|playbook|silk|(android(?!.*mobile))/i.test(ua)) {
    device_type = "tablet";
  } else if (/mobi|iphone|ipod|android.*mobile|windows phone/i.test(ua)) {
    device_type = "mobile";
  } else if (ua) {
    device_type = "desktop";
  }

  let browser: string | null = null;
  const edge = ua.match(/Edg(?:e|A|iOS)?\/([\d.]+)/i);
  const chrome = ua.match(/Chrome\/([\d.]+)/i);
  const firefox = ua.match(/Firefox\/([\d.]+)/i);
  const safari = ua.match(/Version\/([\d.]+).*Safari/i);
  if (edge) browser = `Edge ${edge[1]}`;
  else if (chrome && !/Edg/i.test(ua)) browser = `Chrome ${chrome[1]}`;
  else if (firefox) browser = `Firefox ${firefox[1]}`;
  else if (safari) browser = `Safari ${safari[1]}`;
  else if (ua) browser = "Unknown";

  let os: string | null = null;
  if (/windows nt 10/i.test(ua)) os = "Windows 10/11";
  else if (/windows nt 6\.3/i.test(ua)) os = "Windows 8.1";
  else if (/mac os x ([\d_]+)/i.test(ua)) {
    const m = ua.match(/mac os x ([\d_]+)/i);
    os = `macOS ${(m?.[1] ?? "").replace(/_/g, ".")}`;
  } else if (/android ([\d.]+)/i.test(ua)) {
    const m = ua.match(/android ([\d.]+)/i);
    os = `Android ${m?.[1] ?? ""}`.trim();
  } else if (/iphone os ([\d_]+)/i.test(ua) || /ipad; cpu os ([\d_]+)/i.test(ua)) {
    const m = ua.match(/(?:iphone os|cpu os) ([\d_]+)/i);
    os = `iOS ${(m?.[1] ?? "").replace(/_/g, ".")}`;
  } else if (/linux/i.test(lower)) os = "Linux";
  else if (ua) os = "Unknown";

  return { device_type, browser, os };
}

/** Convert env durations like `365d`, `1h`, `30m` into a future Date. */
export function expiresAtFromDuration(duration: string, from = new Date()): Date {
  const match = duration.trim().match(/^(\d+)([smhd])$/i);
  if (!match) {
    return new Date(from.getTime() + 365 * 24 * 60 * 60 * 1000);
  }
  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  const ms =
    unit === "s"
      ? amount * 1000
      : unit === "m"
        ? amount * 60 * 1000
        : unit === "h"
          ? amount * 60 * 60 * 1000
          : amount * 24 * 60 * 60 * 1000;
  return new Date(from.getTime() + ms);
}

function clientIp(req: Request): string | null {
  const ip = clientAddress(req);
  return ip === "unknown" ? null : ip;
}

/**
 * On login / register / Google: create a `user_sessions` row, or refresh the
 * active session for the same user + user-agent (same browser/device).
 */
export async function createUserSession(input: {
  userId: bigint;
  role: UserRole;
  req: Request;
  loginMethod: LoginMethod;
}) {
  const ua = reqUserAgent(input.req);
  const uaStored = ua?.slice(0, 2000) || null;
  const parsed = parseUserAgent(ua);
  const now = new Date();
  const refreshTtl = tokenTtlsForRole(input.role).refreshExpiresIn;
  const expiresAt = expiresAtFromDuration(refreshTtl, now);
  const ip = clientIp(input.req);

  const existing = uaStored
    ? await prisma.userSession.findFirst({
        where: {
          user_id: input.userId,
          user_agent: uaStored,
          is_revoked: false,
          expires_at: { gt: now },
        },
        orderBy: { last_activity_at: "desc" },
      })
    : null;

  const sessionId = existing?.id ?? randomUUID();
  const tokens = issueAuthTokens({
    sub: input.userId.toString(),
    role: input.role,
    sid: sessionId,
  });

  const sessionFields = {
    token_hash: hashToken(tokens.refreshToken),
    ip_address: ip,
    country: countryFromIp(ip),
    user_agent: uaStored,
    device_type: parsed.device_type,
    browser: parsed.browser,
    os: parsed.os,
    login_method: input.loginMethod,
    is_revoked: false,
    revoked_at: null as Date | null,
    last_activity_at: now,
    expires_at: expiresAt,
  };

  if (existing) {
    await prisma.userSession.update({
      where: { id: existing.id },
      data: sessionFields,
    });
  } else {
    await prisma.userSession.create({
      data: {
        id: sessionId,
        user_id: input.userId,
        ...sessionFields,
      },
    });
  }

  return { sessionId, tokens };
}

export async function rotateUserSession(input: {
  sessionId: string;
  userId: bigint;
  role: UserRole;
  oldRefreshToken: string;
  req: Request;
}) {
  const existing = await prisma.userSession.findFirst({
    where: {
      id: input.sessionId,
      user_id: input.userId,
      is_revoked: false,
      expires_at: { gt: new Date() },
    },
  });

  if (!existing) {
    return null;
  }

  if (existing.token_hash !== hashToken(input.oldRefreshToken)) {
    await prisma.userSession.update({
      where: { id: existing.id },
      data: { is_revoked: true, revoked_at: new Date() },
    });
    return null;
  }

  const claims = {
    sub: input.userId.toString(),
    role: input.role,
    sid: existing.id,
  };
  /**
   * Storefront refreshes can run where the cookie cannot be rewritten (React
   * Server Components), so a rotated refresh token would be lost and the next
   * refresh would look like token theft. Customers keep their refresh token;
   * revoking the session row still signs them out everywhere.
   */
  const keepRefresh = input.role === "customer";
  const tokens = keepRefresh
    ? {
        ...issueAuthTokens(claims),
        refreshToken: input.oldRefreshToken,
      }
    : issueAuthTokens(claims);

  const ua = reqUserAgent(input.req);
  const parsed = parseUserAgent(ua);
  const refreshTtl = tokenTtlsForRole(input.role).refreshExpiresIn;

  await prisma.userSession.update({
    where: { id: existing.id },
    data: {
      token_hash: hashToken(tokens.refreshToken),
      ip_address: clientIp(input.req) ?? existing.ip_address,
      user_agent: ua?.slice(0, 2000) || existing.user_agent,
      device_type: parsed.device_type || existing.device_type,
      browser: parsed.browser ?? existing.browser,
      os: parsed.os ?? existing.os,
      login_method: "refresh",
      last_activity_at: new Date(),
      expires_at: keepRefresh ? existing.expires_at : expiresAtFromDuration(refreshTtl),
    },
  });

  return { sessionId: existing.id, tokens };
}

/** Sign out one session (logout). Only touches rows owned by `userId`. */
export async function revokeSession(sessionId: string, userId: bigint): Promise<void> {
  await prisma.userSession.updateMany({
    where: { id: sessionId, user_id: userId, is_revoked: false },
    data: { is_revoked: true, revoked_at: new Date() },
  });
}

/**
 * Sign out every session of a user, optionally keeping the caller's own.
 * Used after a password or authenticator change so a stolen session dies.
 */
export async function revokeUserSessions(
  userId: bigint,
  exceptSessionId?: string,
): Promise<number> {
  const result = await prisma.userSession.updateMany({
    where: {
      user_id: userId,
      is_revoked: false,
      ...(exceptSessionId ? { NOT: { id: exceptSessionId } } : {}),
    },
    data: { is_revoked: true, revoked_at: new Date() },
  });
  return result.count;
}

/** Logout by refresh token — works even when the access token has expired. */
export async function revokeSessionByRefreshToken(refreshToken: string): Promise<boolean> {
  let payload;
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    return false;
  }
  if (!payload.sid) return false;
  const result = await prisma.userSession.updateMany({
    where: {
      id: payload.sid,
      user_id: BigInt(payload.sub),
      token_hash: hashToken(refreshToken),
      is_revoked: false,
    },
    data: { is_revoked: true, revoked_at: new Date() },
  });
  return result.count > 0;
}

const logoutBodySchema = z.object({
  refreshToken: z.string().trim().min(20).max(4000).optional(),
});

/**
 * `POST …/logout` — revokes the session named by the refresh token and/or the
 * Bearer access token. Always answers 200 so a stale client can still clear itself.
 */
export async function handleLogout(req: Request, res: Response) {
  const parsed = logoutBodySchema.safeParse(req.body ?? {});
  let revoked = false;
  if (parsed.success && parsed.data.refreshToken) {
    revoked = await revokeSessionByRefreshToken(parsed.data.refreshToken);
  }
  const header = req.headers.authorization;
  if (!revoked && header?.startsWith("Bearer ")) {
    try {
      const payload = verifyAccessToken(header.slice("Bearer ".length).trim());
      if (payload.sid) {
        await revokeSession(payload.sid, BigInt(payload.sub));
        revoked = true;
      }
    } catch {
      /* expired or invalid — nothing to revoke */
    }
  }
  return res.json({ message: "Signed out", revoked });
}

function reqUserAgent(req: Request): string | undefined {
  const value = req.headers["user-agent"];
  return typeof value === "string" ? value : undefined;
}
