import { prisma } from "./prisma.js";

/** Choices the super admin gets for "delete chats automatically after …" (null = never). */
export const CHAT_RETENTION_MONTHS = [1, 2, 3, 6] as const;
export type ChatRetentionMonths = (typeof CHAT_RETENTION_MONTHS)[number];

const PURGE_EVERY_MS = 6 * 60 * 60 * 1000;
const FIRST_RUN_DELAY_MS = 90 * 1000;

export async function getChatSettings() {
  return prisma.chatSettings.upsert({ where: { id: 1 }, update: {}, create: { id: 1 } });
}

/**
 * Chats a shopper or store owner deleted (closed) are removed this long after the deletion.
 * Chats nobody deleted are never removed automatically.
 */
export function retentionCutoff(months: number, now = new Date()) {
  const cutoff = new Date(now);
  cutoff.setMonth(cutoff.getMonth() - months);
  return cutoff;
}

/** Deleted (closed) chats the clean-up would remove right now for a given retention. */
export async function countChatsDue(months: number | null) {
  if (!months) return 0;
  return prisma.storeChat.count({ where: { closed: true, customer_deleted_at: { lt: retentionCutoff(months) } } });
}

/** Deleted chats that are being held for admin review until the clean-up removes them. */
export async function countHeldChats() {
  return prisma.storeChat.count({ where: { closed: true } });
}

/**
 * Delete every chat (and, by cascade, its messages) that was deleted by its shopper / store owner
 * `retention_months` ago and has not been written to since. Does nothing while retention is off.
 */
export async function purgeExpiredChats(): Promise<{ deleted: number; retention_months: number | null }> {
  const settings = await getChatSettings();
  const months = settings.retention_months;
  if (!months) return { deleted: 0, retention_months: null };

  const { count } = await prisma.storeChat.deleteMany({
    where: { closed: true, customer_deleted_at: { lt: retentionCutoff(months) } },
  });
  await prisma.chatSettings.update({
    where: { id: 1 },
    data: { last_purge_at: new Date(), last_purge_count: count },
  });
  if (count > 0) console.log(`[chat-retention] removed ${count} deleted chat(s) older than ${months} month(s)`);
  return { deleted: count, retention_months: months };
}

let timer: ReturnType<typeof setInterval> | null = null;
let firstRun: ReturnType<typeof setTimeout> | null = null;

async function safePurge() {
  try {
    await purgeExpiredChats();
  } catch (error) {
    console.error("[chat-retention] clean-up failed:", error instanceof Error ? error.message : error);
  }
}

/** Runs shortly after boot, then every 6 hours. */
export function startChatRetention() {
  if (timer) return;
  firstRun = setTimeout(() => void safePurge(), FIRST_RUN_DELAY_MS);
  timer = setInterval(() => void safePurge(), PURGE_EVERY_MS);
  firstRun.unref();
  timer.unref();
}

export function stopChatRetention() {
  if (firstRun) clearTimeout(firstRun);
  if (timer) clearInterval(timer);
  firstRun = null;
  timer = null;
}
