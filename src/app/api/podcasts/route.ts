import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthSession } from "@/lib/mobile-auth";
import { PODCAST_CARD } from "@/lib/podcast-queries";

// GET /api/podcasts?q=&limit=&offset= — browse public podcasts
export async function GET(request: NextRequest) {
  const session = await getAuthSession(request);
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim();
  const limit = Math.min(Number(searchParams.get("limit")) || 48, 100);
  const offset = Math.max(Number(searchParams.get("offset")) || 0, 0);

  const where = {
    isPublic: true,
    ...(q
      ? {
          OR: [
            { title: { contains: q, mode: "insensitive" as const } },
            { author: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };
  const [podcasts, total, subs] = await Promise.all([
    prisma.podcast.findMany({
      where,
      select: PODCAST_CARD,
      orderBy: { title: "asc" },
      take: limit,
      skip: offset,
    }),
    prisma.podcast.count({ where }),
    session?.user?.id
      ? prisma.podcastSubscription.findMany({
          where: { userId: session.user.id },
          select: { podcastId: true },
        })
      : Promise.resolve([]),
  ]);
  const subscribed = new Set(subs.map((s) => s.podcastId));
  return NextResponse.json({
    podcasts: podcasts.map((p) => ({ ...p, subscribed: subscribed.has(p.id) })),
    total,
  });
}
