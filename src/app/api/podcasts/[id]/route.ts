import { after, type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthSession } from "@/lib/mobile-auth";
import { EPISODE_ROW, isAdmin, progressFor } from "@/lib/podcast-queries";
import { refreshIfStale } from "@/lib/podcasts";

// GET /api/podcasts/:id?offset=&limit=&q= — a podcast and a page of its episodes
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await getAuthSession(request);
  const userId = session?.user?.id;
  const { searchParams } = new URL(request.url);
  const limit = Math.min(Number(searchParams.get("limit")) || 50, 200);
  const offset = Math.max(Number(searchParams.get("offset")) || 0, 0);
  const q = searchParams.get("q")?.trim();
  const order = searchParams.get("order") === "oldest" ? "asc" : "desc";

  const podcast = await prisma.podcast.findUnique({ where: { id } });
  if (!podcast || (!podcast.isPublic && !(await isAdmin(userId)))) {
    return NextResponse.json({ message: "Podcast not found" }, { status: 404 });
  }

  const where = {
    podcastId: id,
    ...(q ? { title: { contains: q, mode: "insensitive" as const } } : {}),
  };
  const [episodes, total, subscription, subscriberCount] = await Promise.all([
    prisma.podcastEpisode.findMany({
      where,
      select: EPISODE_ROW,
      orderBy: [
        { publishedAt: { sort: order, nulls: "last" } },
        { createdAt: order },
      ],
      take: limit,
      skip: offset,
    }),
    prisma.podcastEpisode.count({ where }),
    userId
      ? prisma.podcastSubscription.findUnique({
          where: { userId_podcastId: { userId, podcastId: id } },
        })
      : Promise.resolve(null),
    prisma.podcastSubscription.count({ where: { podcastId: id } }),
  ]);
  const progress = await progressFor(
    userId,
    episodes.map((e) => e.id),
  );

  // Keep the feed fresh without making the viewer wait for it.
  after(() => refreshIfStale(podcast));

  const { feedUrl: _feedUrl, lastFetchError: _err, ...publicFields } = podcast;
  return NextResponse.json({
    podcast: { ...publicFields, subscribed: !!subscription, subscriberCount },
    episodes: episodes.map((e) => ({
      ...e,
      progress: progress.get(e.id) ?? null,
    })),
    total,
  });
}
