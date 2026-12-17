import { type NextRequest, NextResponse } from "next/server";
import { adminOnly } from "@/lib/podcast-admin-auth";
import { refreshPodcast } from "@/lib/podcasts";

export const maxDuration = 120;

// POST /api/admin/podcasts/:id/refresh — re-read the feed now
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = await adminOnly(request);
  if (denied) return denied;
  const { id } = await params;
  try {
    const { podcast, added, updated } = await refreshPodcast(id);
    return NextResponse.json({
      id: podcast.id,
      title: podcast.title,
      added,
      updated,
    });
  } catch (e) {
    return NextResponse.json(
      { message: e instanceof Error ? e.message : "Refresh failed" },
      { status: 422 },
    );
  }
}
