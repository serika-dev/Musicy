/** Shared shapes for the podcast API routes. */
import { prisma } from "@/lib/db";

export const PODCAST_CARD = {
  id: true,
  title: true,
  author: true,
  imageUrl: true,
  categories: true,
  explicit: true,
  isPublic: true,
  _count: { select: { episodes: true } },
} as const;

export const EPISODE_ROW = {
  id: true,
  title: true,
  description: true,
  audioUrl: true,
  duration: true,
  publishedAt: true,
  imageUrl: true,
  season: true,
  episodeNumber: true,
  explicit: true,
  podcast: { select: { id: true, title: true, author: true, imageUrl: true } },
} as const;

/** The user's progress for a set of episodes, keyed by episode id. */
export async function progressFor(
  userId: string | undefined,
  episodeIds: string[],
) {
  if (!userId || episodeIds.length === 0)
    return new Map<string, { position: number; completed: boolean }>();
  const rows = await prisma.podcastEpisodeProgress.findMany({
    where: { userId, episodeId: { in: episodeIds } },
    select: { episodeId: true, position: true, completed: true },
  });
  return new Map(
    rows.map((r) => [
      r.episodeId,
      { position: r.position, completed: r.completed },
    ]),
  );
}

export async function isAdmin(userId: string | undefined) {
  if (!userId) return false;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });
  return user?.role === "ADMIN";
}
