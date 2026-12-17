import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthSession } from "@/lib/mobile-auth";
import { EPISODE_ROW, PODCAST_CARD, progressFor } from "@/lib/podcast-queries";

// GET /api/podcasts/library — the user's shows, in-progress and new episodes
export async function GET(request: NextRequest) {
  const session = await getAuthSession(request);
  const userId = session?.user?.id;
  if (!userId)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });

  const subs = await prisma.podcastSubscription.findMany({
    where: { userId, podcast: { isPublic: true } },
    select: { podcast: { select: PODCAST_CARD } },
    orderBy: { createdAt: "desc" },
  });
  const podcastIds = subs.map((s) => s.podcast.id);

  const [inProgress, latest] = await Promise.all([
    prisma.podcastEpisodeProgress.findMany({
      where: {
        userId,
        completed: false,
        position: { gt: 0 },
        episode: { podcast: { isPublic: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 12,
      select: {
        position: true,
        completed: true,
        episode: { select: EPISODE_ROW },
      },
    }),
    podcastIds.length
      ? prisma.podcastEpisode.findMany({
          where: { podcastId: { in: podcastIds } },
          select: EPISODE_ROW,
          orderBy: { publishedAt: { sort: "desc", nulls: "last" } },
          take: 30,
        })
      : Promise.resolve([]),
  ]);
  const progress = await progressFor(
    userId,
    latest.map((e) => e.id),
  );

  return NextResponse.json({
    subscriptions: subs.map((s) => ({ ...s.podcast, subscribed: true })),
    continueListening: inProgress.map((p) => ({
      ...p.episode,
      progress: { position: p.position, completed: p.completed },
    })),
    latestEpisodes: latest.map((e) => ({
      ...e,
      progress: progress.get(e.id) ?? null,
    })),
  });
}
