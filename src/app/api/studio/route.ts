import { type NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/artist-studio";
import { prisma } from "@/lib/db";
import { getAuthSession } from "@/lib/mobile-auth";

export const dynamic = "force-dynamic";

const DAY = 24 * 60 * 60 * 1000;

/**
 * GET /api/studio[?artistId=]
 * The artists this account runs, and for the selected one (default: first)
 * its numbers, top songs and releases.
 */
export async function GET(request: NextRequest) {
  const session = await getAuthSession(request);
  if (!session?.user?.id)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const userId = session.user.id;

  const artists = await prisma.artist.findMany({
    where: { ownerId: userId },
    orderBy: { name: "asc" },
    select: { id: true, name: true, imageUrl: true, verified: true },
  });

  const wanted = request.nextUrl.searchParams.get("artistId");
  let selectedId = artists[0]?.id ?? null;
  if (wanted) {
    if (artists.some((a) => a.id === wanted)) selectedId = wanted;
    else if (await isAdmin(userId)) selectedId = wanted;
    else return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  }
  if (!selectedId) return NextResponse.json({ artists, artist: null });

  const since28 = new Date(Date.now() - 28 * DAY);
  const since56 = new Date(Date.now() - 56 * DAY);
  // Plays and listeners count for every credited artist, not only the lead.
  const credited = {
    OR: [
      { artistId: selectedId },
      { credits: { some: { artistId: selectedId } } },
    ],
  };
  const trackWhere = { track: credited };

  const [
    artist,
    followers,
    playTotals,
    plays28,
    playsPrev28,
    listeners28,
    topTracks,
    albums,
    singles,
  ] = await Promise.all([
    prisma.artist.findUnique({
      where: { id: selectedId },
      select: {
        id: true,
        name: true,
        bio: true,
        imageUrl: true,
        bannerUrl: true,
        website: true,
        verified: true,
      },
    }),
    prisma.artistFollow.count({ where: { artistId: selectedId } }),
    prisma.track.aggregate({
      where: credited,
      _sum: { playCount: true },
      _count: true,
    }),
    prisma.listeningHistory.count({
      where: { ...trackWhere, playedAt: { gte: since28 } },
    }),
    prisma.listeningHistory.count({
      where: { ...trackWhere, playedAt: { gte: since56, lt: since28 } },
    }),
    prisma.listeningHistory.groupBy({
      by: ["userId"],
      where: { ...trackWhere, playedAt: { gte: since28 } },
    }),
    prisma.track.findMany({
      where: credited,
      orderBy: { playCount: "desc" },
      take: 10,
      select: {
        id: true,
        title: true,
        duration: true,
        playCount: true,
        isPublic: true,
        coverImageUrl: true,
        album: { select: { id: true, title: true, coverImageUrl: true } },
        _count: { select: { likes: true } },
      },
    }),
    prisma.album.findMany({
      where: { artistId: selectedId },
      orderBy: [{ releaseDate: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        title: true,
        coverImageUrl: true,
        albumType: true,
        releaseDate: true,
        isPublic: true,
        createdAt: true,
        _count: { select: { tracks: true } },
      },
    }),
    prisma.track.count({ where: { artistId: selectedId, albumId: null } }),
  ]);

  return NextResponse.json({
    artists,
    artist,
    stats: {
      followers,
      tracks: playTotals._count,
      totalPlays: Number(playTotals._sum.playCount ?? 0),
      plays28,
      playsPrev28,
      listeners28: listeners28.length,
      releases: albums.length,
      looseTracks: singles,
    },
    topTracks: topTracks.map((t) => ({ ...t, playCount: Number(t.playCount) })),
    albums,
  });
}
