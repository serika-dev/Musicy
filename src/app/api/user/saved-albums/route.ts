import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { CREDITS_SELECT } from "@/lib/credits"
import { getAuthSession } from "@/lib/mobile-auth";

// GET /api/user/saved-albums?limit=&offset= — albums in Your Library, newest first
export async function GET(request: NextRequest) {
  const session = await getAuthSession(request);
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const limit = Math.min(Number(searchParams.get("limit")) || 50, 200);
  const offset = Math.max(Number(searchParams.get("offset")) || 0, 0);
  const where = { userId: session.user.id, album: { isPublic: true } };

  const [rows, total] = await Promise.all([
    prisma.savedAlbum.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      skip: offset,
      select: {
        createdAt: true,
        album: {
          select: {
            id: true,
            title: true,
            coverImageUrl: true,
            albumType: true,
            releaseDate: true,
            credits: CREDITS_SELECT,
            artist: { select: { id: true, name: true, verified: true } },
            _count: { select: { tracks: { where: { isPublic: true } } } },
          },
        },
      },
    }),
    prisma.savedAlbum.count({ where }),
  ]);

  return NextResponse.json({
    albums: rows.map((r) => ({ ...r.album, savedAt: r.createdAt })),
    total,
    limit,
    offset,
  });
}
