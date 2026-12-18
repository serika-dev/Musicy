import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthSession } from "@/lib/mobile-auth";

// PUT /api/podcasts/episodes/:id/progress { position, completed? }
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getAuthSession(request);
  if (!session?.user?.id)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const body = (await request.json().catch(() => ({}))) as {
    position?: unknown;
    completed?: unknown;
  };
  const position = Math.max(0, Math.round(Number(body.position) || 0));
  const episode = await prisma.podcastEpisode.findUnique({
    where: { id },
    select: { duration: true },
  });
  if (!episode)
    return NextResponse.json({ message: "Episode not found" }, { status: 404 });
  // Within the last 30s (or explicitly marked) counts as played.
  const completed =
    typeof body.completed === "boolean"
      ? body.completed
      : episode.duration > 0 && position >= episode.duration - 30;
  const saved = await prisma.podcastEpisodeProgress.upsert({
    where: { userId_episodeId: { userId: session.user.id, episodeId: id } },
    create: {
      userId: session.user.id,
      episodeId: id,
      position: completed ? 0 : position,
      completed,
    },
    update: { position: completed ? 0 : position, completed },
    select: { position: true, completed: true },
  });
  return NextResponse.json(saved);
}

// DELETE /api/podcasts/episodes/:id/progress: forget where the listener got
// to, which takes the episode out of "Continue listening".
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getAuthSession(request);
  if (!session?.user?.id)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  await prisma.podcastEpisodeProgress.deleteMany({
    where: { userId: session.user.id, episodeId: id },
  });
  return NextResponse.json({ ok: true });
}
