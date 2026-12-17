import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { adminOnly } from "@/lib/podcast-admin-auth";
import { searchPodcastDirectory } from "@/lib/podcasts";

// GET /api/admin/podcasts/directory?q= — find feed URLs in the Apple Podcasts directory
export async function GET(request: NextRequest) {
  const denied = await adminOnly(request);
  if (denied) return denied;
  const q = new URL(request.url).searchParams.get("q")?.trim();
  if (!q) return NextResponse.json({ results: [] });
  try {
    const results = await searchPodcastDirectory(q);
    const existing = await prisma.podcast.findMany({
      where: { feedUrl: { in: results.map((r) => r.feedUrl) } },
      select: { id: true, feedUrl: true },
    });
    const added = new Map(existing.map((p) => [p.feedUrl, p.id]));
    return NextResponse.json({
      results: results.map((r) => ({
        ...r,
        podcastId: added.get(r.feedUrl) ?? null,
      })),
    });
  } catch (e) {
    return NextResponse.json(
      { message: e instanceof Error ? e.message : "Search failed" },
      { status: 502 },
    );
  }
}
