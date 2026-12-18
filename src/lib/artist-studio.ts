/**
 * Artist Studio access: an account runs the artists whose ownerId is its id
 * (set when an admin approves its application). Admins can open any artist.
 */
import { prisma } from "@/lib/db";

export async function isAdmin(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });
  return user?.role === "ADMIN";
}

/** True if this account may manage `artistId` in Artist Studio. */
export async function canManageArtist(
  userId: string,
  artistId: string,
): Promise<boolean> {
  const artist = await prisma.artist.findUnique({
    where: { id: artistId },
    select: { ownerId: true },
  });
  if (!artist) return false;
  if (artist.ownerId === userId) return true;
  return isAdmin(userId);
}

/** Only our own storage may host artist images (next/image serves those). */
export function isStorageUrl(url: string): boolean {
  const bases = [
    process.env.B2_PUBLIC_DOMAIN,
    process.env.B2_ENDPOINT && process.env.B2_BUCKET_NAME
      ? `${process.env.B2_ENDPOINT}/${process.env.B2_BUCKET_NAME}`
      : undefined,
    "https://f003.backblazeb2.com/file/",
  ].filter((b): b is string => !!b);
  return bases.some((b) => url.startsWith(b.endsWith("/") ? b : `${b}/`));
}

export const APPLICATION_LIMITS = {
  name: 100,
  bio: 1500,
  message: 1500,
  links: 5,
  link: 300,
};

/** http(s) links only, trimmed, deduplicated, capped. */
export function cleanLinks(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const v of raw) {
    if (typeof v !== "string") continue;
    const t = v.trim();
    if (!t || t.length > APPLICATION_LIMITS.link) continue;
    try {
      const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
      if (u.protocol !== "https:" && u.protocol !== "http:") continue;
      const s = u.toString();
      if (!out.includes(s)) out.push(s);
    } catch {
      // Not a URL: skip it.
    }
    if (out.length >= APPLICATION_LIMITS.links) break;
  }
  return out;
}
