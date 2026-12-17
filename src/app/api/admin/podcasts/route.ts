import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { adminOnly } from "@/lib/podcast-admin-auth";
import { importPodcastFeed } from "@/lib/podcasts";

export const maxDuration = 120;

// GET /api/admin/podcasts — every podcast, including hidden ones and feed errors
export async function GET(request: NextRequest) {
  const denied = await adminOnly(request);
  if (denied) return denied;
  const podcasts = await prisma.podcast.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      title: true,
      author: true,
      imageUrl: true,
      feedUrl: true,
      isPublic: true,
      lastFetchedAt: true,
      lastFetchError: true,
      _count: { select: { episodes: true, subscriptions: true } },
    },
  });
  return NextResponse.json({ podcasts });
}

// POST /api/admin/podcasts { feedUrl } — add a podcast from its RSS feed
export async function POST(request: NextRequest) {
  const denied = await adminOnly(request);
  if (denied) return denied;
  const { feedUrl } = (await request.json().catch(() => ({}))) as {
    feedUrl?: string;
  };
  if (!feedUrl?.trim())
    return NextResponse.json(
      { message: "feedUrl is required" },
      { status: 400 },
    );
  try {
    const result = await importPodcastFeed(feedUrl);
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json(
      { message: e instanceof Error ? e.message : "Import failed" },
      { status: 422 },
    );
  }
}
