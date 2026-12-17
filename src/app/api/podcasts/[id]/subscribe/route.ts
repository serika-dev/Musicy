import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAuthSession } from "@/lib/mobile-auth";

async function target(request: NextRequest, params: Promise<{ id: string }>) {
  const session = await getAuthSession(request);
  if (!session?.user?.id)
    return {
      error: NextResponse.json({ message: "Unauthorized" }, { status: 401 }),
    };
  const { id } = await params;
  const podcast = await prisma.podcast.findFirst({
    where: { id, isPublic: true },
    select: { id: true },
  });
  if (!podcast)
    return {
      error: NextResponse.json(
        { message: "Podcast not found" },
        { status: 404 },
      ),
    };
  return { userId: session.user.id, podcastId: id };
}

// POST /api/podcasts/:id/subscribe — follow a podcast
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const t = await target(request, params);
  if ("error" in t) return t.error;
  await prisma.podcastSubscription.upsert({
    where: { userId_podcastId: { userId: t.userId, podcastId: t.podcastId } },
    create: { userId: t.userId, podcastId: t.podcastId },
    update: {},
  });
  return NextResponse.json({ subscribed: true });
}

// DELETE /api/podcasts/:id/subscribe — unfollow
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const t = await target(request, params);
  if ("error" in t) return t.error;
  await prisma.podcastSubscription.deleteMany({
    where: { userId: t.userId, podcastId: t.podcastId },
  });
  return NextResponse.json({ subscribed: false });
}
