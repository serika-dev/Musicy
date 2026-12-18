/**
 * "Remove from recently played": hides an album or track from the listener's
 * recent lists without deleting their plays (stats, mixes and scrobbles keep
 * them). Stored in the user's settings blob as key -> time hidden; playing the
 * item again after that time brings it back.
 */
import { prisma } from "@/lib/db";

const FIELD = "hiddenRecent";
const MAX_ENTRIES = 300;
export const RECENT_KEY = /^(album|track):[\w-]{1,64}$/;

export type HiddenRecent = Map<string, number>;

export async function getHiddenRecent(userId: string): Promise<HiddenRecent> {
  const row = await prisma.userSettings.findUnique({
    where: { userId },
    select: { data: true },
  });
  const raw = (row?.data as Record<string, unknown> | null)?.[FIELD];
  const map: HiddenRecent = new Map();
  if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      const t = typeof v === "string" ? Date.parse(v) : Number.NaN;
      if (RECENT_KEY.test(k) && Number.isFinite(t)) map.set(k, t);
    }
  }
  return map;
}

/** True if this play happened before the listener hid `key`. */
export function isHiddenPlay(
  hidden: HiddenRecent,
  key: string,
  playedAt: Date,
): boolean {
  const at = hidden.get(key);
  return at !== undefined && playedAt.getTime() <= at;
}

/** A listening-history row the listener has hidden (as a track or its album). */
export function isHiddenHistory(
  hidden: HiddenRecent,
  h: {
    trackId: string;
    contextType?: string | null;
    contextId?: string | null;
    playedAt: Date;
  },
): boolean {
  if (hidden.size === 0) return false;
  if (isHiddenPlay(hidden, `track:${h.trackId}`, h.playedAt)) return true;
  return (
    h.contextType === "album" &&
    !!h.contextId &&
    isHiddenPlay(hidden, `album:${h.contextId}`, h.playedAt)
  );
}

export async function hideRecent(userId: string, key: string): Promise<void> {
  const row = await prisma.userSettings.findUnique({ where: { userId } });
  const data = { ...((row?.data as Record<string, unknown> | null) ?? {}) };
  const current = (
    data[FIELD] && typeof data[FIELD] === "object" ? data[FIELD] : {}
  ) as Record<string, string>;
  const next = { ...current, [key]: new Date().toISOString() };
  // Keep the newest entries only.
  const entries = Object.entries(next)
    .sort((a, b) => Date.parse(b[1]) - Date.parse(a[1]))
    .slice(0, MAX_ENTRIES);
  data[FIELD] = Object.fromEntries(entries);
  await prisma.userSettings.upsert({
    where: { userId },
    create: { userId, data: data as object },
    update: { data: data as object },
  });
}
