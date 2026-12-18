import { type NextRequest, NextResponse } from "next/server";
import { canManageArtist } from "@/lib/artist-studio";
import { prisma } from "@/lib/db";
import { getAuthSession } from "@/lib/mobile-auth";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/studio/albums/:id  { isPublic: boolean }
 * Publish or hide a release (the album and every track on it).
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getAuthSession(request);
  if (!session?.user?.id)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const album = await prisma.album.findUnique({
    where: { id },
    select: { artistId: true },
  });
  if (!album)
    return NextResponse.json({ message: "Release not found" }, { status: 404 });
  if (!(await canManageArtist(session.user.id, album.artistId)))
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });

  const body = (await request.json().catch(() => ({}))) as {
    isPublic?: unknown;
  };
  if (typeof body.isPublic !== "boolean")
    return NextResponse.json(
      { message: "isPublic must be true or false" },
      { status: 400 },
    );

  await prisma.$transaction([
    prisma.album.update({ where: { id }, data: { isPublic: body.isPublic } }),
    prisma.track.updateMany({
      where: { albumId: id, artistId: album.artistId },
      data: { isPublic: body.isPublic },
    }),
  ]);
  return NextResponse.json({ ok: true, isPublic: body.isPublic });
}
