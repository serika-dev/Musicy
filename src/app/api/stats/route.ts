import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { validateApiKey } from "@/lib/api-utils"

export async function GET(req: any) {
  try {
    const session = await getServerSession(authOptions)
    const apiKeyUser = await validateApiKey(req)
    
    if (!session && !apiKeyUser) {
      return NextResponse.json(
        { message: "Unauthorized" },
        { status: 401 }
      )
    }

    // Get overall stats (not user-specific since we want to show platform stats)
    const [
      totalTracks,
      totalPlaylists,
      totalArtists,
      totalAlbums,
      recentTracks,
      releasePool,
    ] = await Promise.all([
      prisma.track.count({ where: { isPublic: true } }),
      prisma.playlist.count({ where: { isPublic: true } }),
      prisma.artist.count(),
      prisma.album.count({ where: { isPublic: true } }),
      // Get recently added tracks
      prisma.track.findMany({
        where: { isPublic: true },
        select: {
          id: true,
          title: true,
          duration: true,
          filePath: true,
          format: true,
          bitRate: true,
          sampleRate: true,
          genre: true,
          artist: {
            select: {
              id: true,
              name: true,
              verified: true,
            },
          },
          album: {
            select: {
              id: true,
              title: true,
              coverImageUrl: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
        take: 10,
      }),
      // A wider window of recent tracks, folded into albums below
      prisma.track.findMany({
        where: { isPublic: true },
        select: {
          id: true,
          title: true,
          duration: true,
          filePath: true,
          format: true,
          genre: true,
          artist: { select: { id: true, name: true, verified: true } },
          album: {
            select: {
              id: true,
              title: true,
              coverImageUrl: true,
              albumType: true,
              isPublic: true,
              artist: { select: { id: true, name: true } },
              _count: { select: { tracks: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 400,
      }),
    ])

    // New releases grouped by album: one card per album (placed where its
    // newest track lands), loose tracks without a public album stay singles.
    type Release =
      | {
          type: "album"
          id: string
          title: string
          coverImageUrl: string | null
          albumType: string
          artist: { id: string; name: string }
          trackCount: number
        }
      | { type: "track"; track: Omit<(typeof releasePool)[number], "album"> & { album: { id: string; title: string; coverImageUrl: string | null } | null } }
    const recentReleases: Release[] = []
    const seenAlbums = new Set<string>()
    for (const t of releasePool) {
      if (recentReleases.length >= 20) break
      const { album, ...track } = t
      if (album?.isPublic) {
        if (seenAlbums.has(album.id)) continue
        seenAlbums.add(album.id)
        recentReleases.push({
          type: "album",
          id: album.id,
          title: album.title,
          coverImageUrl: album.coverImageUrl,
          albumType: album.albumType,
          artist: album.artist,
          trackCount: album._count.tracks,
        })
      } else {
        recentReleases.push({
          type: "track",
          track: {
            ...track,
            album: album
              ? { id: album.id, title: album.title, coverImageUrl: album.coverImageUrl }
              : null,
          },
        })
      }
    }

    return NextResponse.json({
      stats: {
        tracks: totalTracks,
        playlists: totalPlaylists,
        artists: totalArtists,
        albums: totalAlbums,
      },
      recentTracks,
      recentReleases,
    })
  } catch (error) {
    console.error("Error fetching stats:", error)
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    )
  }
}
