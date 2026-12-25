import type { Prisma } from "@prisma/client";
import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { instrumentalFailure, trackManager } from "@/lib/instrumental-access";

export const dynamic = "force-dynamic";

/**
 * GET ?q= : tracks to pick an instrumental from. The lead artist's own
 * tracks, instrumentals first; admins searching see the whole library.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const { artistId, admin } = await trackManager(request, id);
    const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";
    const contains = { contains: q, mode: "insensitive" as const };
    const where: Prisma.TrackWhereInput = {
      id: { not: id },
      ...(admin && q ? {} : { artistId }),
      ...(q
        ? {
            OR: [
              { title: contains },
              { album: { title: contains } },
              { artist: { name: contains } },
            ],
          }
        : {}),
    };
    const tracks = await prisma.track.findMany({
      where,
      // "instrumental" sorts before "unknown" and "vocal".
      orderBy: [{ vocalType: "asc" }, { title: "asc" }],
      take: 30,
      select: {
        id: true,
        title: true,
        duration: true,
        vocalType: true,
        artistDisplay: true,
        artist: { select: { id: true, name: true } },
        album: { select: { id: true, title: true, coverImageUrl: true } },
      },
    });
    return NextResponse.json({ tracks });
  } catch (e) {
    return instrumentalFailure(e);
  }
}
