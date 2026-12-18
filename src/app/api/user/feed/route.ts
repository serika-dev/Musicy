import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { CREDITS_SELECT } from "@/lib/credits"
import { getAuthSession } from "@/lib/mobile-auth";
import { getHiddenRecent, isHiddenHistory } from "@/lib/hidden-recent"
import { cached } from "@/lib/server-cache"

export async function GET(request: NextRequest) {
  try {
    const session = await getAuthSession(request)

    if (!session?.user?.id) {
      return NextResponse.json(
        { message: "Unauthorized" },
        { status: 401 }
      )
    }

    const userId = session.user.id
    // The independent reads go out together instead of one after another.
    const [hiddenRecent, followed, likedTracks, settingsRow] = await Promise.all([
      getHiddenRecent(userId),
      // Followed artist IDs
      prisma.artistFollow.findMany({
        where: { userId },
        select: { artistId: true },
      }),
      // Liked track genres and artist IDs
      prisma.userLike.findMany({
        where: { userId },
        include: {
          track: {
            select: {
              id: true,
              genre: true,
              artistId: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      // Genres picked during onboarding seed recommendations until real
      // listening signals (likes, history) exist; they trail those signals.
      prisma.userSettings.findUnique({
        where: { userId },
        select: { data: true },
      }),
    ])
    const followedArtistIds = followed.map((f) => f.artistId)

    const rawFavorites = (settingsRow?.data as { favoriteGenres?: unknown } | null)?.favoriteGenres
    const favoriteGenres = Array.isArray(rawFavorites)
      ? rawFavorites.filter((g): g is string => typeof g === "string")
      : []

    const likedGenres = [
      ...new Set([
        ...(likedTracks
          .map((l) => l.track.genre)
          .filter(Boolean) as string[]),
        ...favoriteGenres,
      ]),
    ]
    const likedArtistIds = [
      ...new Set(
        likedTracks.map((l) => l.track.artistId).filter(Boolean) as string[]
      ),
    ]

    // Combine followed + liked artists for recommendations
    const relevantArtistIds = [
      ...new Set([...followedArtistIds, ...likedArtistIds]),
    ]

    // 1. New releases from followed artists
    const followedAlbums = followedArtistIds.length > 0
      ? await prisma.album.findMany({
          where: {
            isPublic: true,
            artistId: { in: followedArtistIds },
          },
          select: {
            id: true,
            title: true,
            coverImageUrl: true,
            releaseDate: true,
            albumType: true,
            genre: true,
            credits: CREDITS_SELECT,
            artist: {
              select: {
                id: true,
                name: true,
                verified: true,
                imageUrl: true,
              },
            },
            _count: {
              select: {
                tracks: {
                  where: { isPublic: true },
                },
              },
            },
          },
          orderBy: { releaseDate: "desc" },
          take: 12,
        })
      : []

    // 2. Recommended tracks based on liked genres / followed artists / listening history
    // Get recently played track IDs to exclude from recommendations
    const recentHistory = await prisma.listeningHistory.findMany({
      where: { userId },
      select: { trackId: true, track: { select: { genre: true, artistId: true } } },
      orderBy: { playedAt: "desc" },
      take: 50,
    })
    const recentTrackIds = recentHistory.map((h) => h.trackId)
    const recentGenres = [
      ...new Set(
        recentHistory
          .map((h) => h.track.genre)
          .filter(Boolean) as string[]
      ),
    ]
    const recentArtistIds = [
      ...new Set(
        recentHistory
          .map((h) => h.track.artistId)
          .filter(Boolean) as string[]
      ),
    ]

    // Build recommendation query: prioritize tracks from recently played genres/artists
    const recommendationArtistIds = [
      ...new Set([...relevantArtistIds, ...recentArtistIds]),
    ]
    const recommendationGenres = [
      ...new Set([...likedGenres, ...recentGenres]),
    ]

    const recommendedTracks = await prisma.track.findMany({
      where: {
        isPublic: true,
        id: {
          notIn: [
            ...likedTracks.map((l) => l.track.id),
            ...recentTrackIds,
          ],
        },
        ...(recommendationArtistIds.length > 0
          ? { artistId: { in: recommendationArtistIds } }
          : recommendationGenres.length > 0
            ? { genre: { in: recommendationGenres } }
            : {}),
      },
      include: {
        credits: CREDITS_SELECT,
        artist: {
          select: { id: true, name: true, verified: true, imageUrl: true },
        },
        album: {
          select: { id: true, title: true, coverImageUrl: true, albumType: true },
        },
      },
      orderBy: { playCount: "desc" },
      take: 10,
    })

    // 3. Recently added tracks (fallback if no recommendations)
    const recentTracks =
      recommendedTracks.length < 5
        ? await prisma.track.findMany({
            where: {
              isPublic: true,
              id: {
                notIn: [
                  ...likedTracks.map((l) => l.track.id),
                  ...recommendedTracks.map((t) => t.id),
                ],
              },
            },
            include: {
              credits: CREDITS_SELECT,
              artist: {
                select: { id: true, name: true, verified: true, imageUrl: true },
              },
              album: {
                select: { id: true, title: true, coverImageUrl: true, albumType: true },
              },
            },
            orderBy: { createdAt: "desc" },
            take: 10 - recommendedTracks.length,
          })
        : []

    // 4. Discover albums (not from followed artists, but matching liked genres)
    const discoverAlbums = likedGenres.length > 0 || recentGenres.length > 0
      ? await prisma.album.findMany({
          where: {
            isPublic: true,
            genre: { in: [...likedGenres, ...recentGenres] },
            ...(followedArtistIds.length > 0
              ? { artistId: { notIn: followedArtistIds } }
              : {}),
          },
          select: {
            id: true,
            title: true,
            coverImageUrl: true,
            releaseDate: true,
            albumType: true,
            genre: true,
            credits: CREDITS_SELECT,
            artist: {
              select: {
                id: true,
                name: true,
                verified: true,
                imageUrl: true,
              },
            },
            _count: {
              select: {
                tracks: {
                  where: { isPublic: true },
                },
              },
            },
          },
          orderBy: { releaseDate: "desc" },
          take: 12,
        })
      : []

    // 5. Recently played tracks (distinct, for "Jump back in" section)
    const recentlyPlayedHistory = await prisma.listeningHistory.findMany({
      where: { userId },
      include: {
        track: {
          include: {
            credits: CREDITS_SELECT,
            artist: {
              select: { id: true, name: true, verified: true, imageUrl: true },
            },
            album: {
              select: { id: true, title: true, coverImageUrl: true, albumType: true },
            },
          },
        },
      },
      orderBy: { playedAt: "desc" },
      take: 30,
      distinct: ["trackId"],
    })
    const recentlyPlayed = recentlyPlayedHistory
      .filter((h) => !isHiddenHistory(hiddenRecent, h))
      .map((h) => h.track)
      .slice(0, 12)

    // "Jump back in" items: plays that came from an album collapse into one
    // album entry (resuming at the last track played from it); anything else
    // stays a single track.
    const contextHistory = await prisma.listeningHistory.findMany({
      where: { userId },
      select: { trackId: true, contextType: true, contextId: true, playedAt: true },
      orderBy: { playedAt: "desc" },
      take: 200,
    })
    const recentSlots: { key: string; trackId: string; albumId?: string }[] = []
    const seenSlots = new Set<string>()
    for (const h of contextHistory) {
      if (isHiddenHistory(hiddenRecent, h)) continue
      const albumId =
        h.contextType === "album" && h.contextId ? h.contextId : undefined
      const key = albumId ? `album:${albumId}` : `track:${h.trackId}`
      if (seenSlots.has(key)) continue
      seenSlots.add(key)
      recentSlots.push({ key, trackId: h.trackId, albumId })
      if (recentSlots.length >= 12) break
    }
    const [slotAlbums, slotTracks] = await Promise.all([
      prisma.album.findMany({
        where: {
          id: { in: recentSlots.flatMap((s) => (s.albumId ? [s.albumId] : [])) },
          isPublic: true,
        },
        select: {
          id: true,
          title: true,
          coverImageUrl: true,
          albumType: true,
          credits: CREDITS_SELECT,
          artist: { select: { id: true, name: true, verified: true, imageUrl: true } },
        },
      }),
      prisma.track.findMany({
        where: { id: { in: recentSlots.map((s) => s.trackId) } },
        include: {
          credits: CREDITS_SELECT,
          artist: {
            select: { id: true, name: true, verified: true, imageUrl: true },
          },
          album: {
            select: { id: true, title: true, coverImageUrl: true, albumType: true },
          },
        },
      }),
    ])
    const albumById = new Map(slotAlbums.map((a) => [a.id, a]))
    const trackById = new Map(slotTracks.map((t) => [t.id, t]))
    const recentlyPlayedItems: (
      | { type: "album"; album: (typeof slotAlbums)[number]; lastTrackId: string }
      | { type: "track"; track: (typeof slotTracks)[number] }
    )[] = []
    const shownTracks = new Set<string>()
    for (const slot of recentSlots) {
      const album = slot.albumId ? albumById.get(slot.albumId) : undefined
      if (album) {
        recentlyPlayedItems.push({ type: "album", album, lastTrackId: slot.trackId })
        continue
      }
      // Album gone or private: fall back to the track itself.
      const track = trackById.get(slot.trackId)
      if (track && !shownTracks.has(track.id)) {
        shownTracks.add(track.id)
        recentlyPlayedItems.push({ type: "track", track })
      }
    }

    // 6. Top artists from listening history + followed artists (min 6)
    const topArtistIds = [
      ...new Set(
        recentHistory
          .map((h) => h.track.artistId)
          .filter(Boolean) as string[]
      ),
    ].slice(0, 12)

    let topArtists = topArtistIds.length > 0
      ? await prisma.artist.findMany({
          where: { id: { in: topArtistIds } },
          select: {
            id: true,
            name: true,
            imageUrl: true,
            verified: true,
            _count: {
              select: {
                tracks: { where: { isPublic: true } },
                albums: { where: { isPublic: true } },
              },
            },
          },
        })
      : []

    // Backfill with followed artists if we have fewer than 6
    if (topArtists.length < 6 && followedArtistIds.length > 0) {
      const existingIds = new Set(topArtists.map((a) => a.id))
      const followed = await prisma.artist.findMany({
        where: {
          id: {
            in: followedArtistIds.filter((id) => !existingIds.has(id)),
          },
        },
        select: {
          id: true,
          name: true,
          imageUrl: true,
          verified: true,
          _count: {
            select: {
              tracks: { where: { isPublic: true } },
              albums: { where: { isPublic: true } },
            },
          },
        },
        take: 6 - topArtists.length,
      })
      topArtists = [...topArtists, ...followed]
    }

    // 7. Recommended artists (based on liked/listened genres, not already followed)
    const recommendedArtists = recommendationGenres.length > 0
      ? await prisma.artist.findMany({
          where: {
            id: {
              notIn: [...followedArtistIds, ...topArtists.map((a) => a.id)],
            },
            tracks: {
              some: {
                isPublic: true,
                genre: { in: recommendationGenres },
              },
            },
          },
          select: {
            id: true,
            name: true,
            imageUrl: true,
            verified: true,
            _count: {
              select: {
                tracks: { where: { isPublic: true } },
                albums: { where: { isPublic: true } },
              },
            },
          },
          orderBy: {
            followers: { _count: "desc" },
          },
          take: 12,
        })
      : []

    // 8. Popular tracks (most played across platform) for fallback
    const popularTracks = recommendedTracks.length < 5
      ? await prisma.track.findMany({
          where: {
            isPublic: true,
            id: {
              notIn: [
                ...likedTracks.map((l) => l.track.id),
                ...recommendedTracks.map((t) => t.id),
                ...recentTrackIds,
              ],
            },
          },
          include: {
            credits: CREDITS_SELECT,
            artist: {
              select: { id: true, name: true, verified: true, imageUrl: true },
            },
            album: {
              select: { id: true, title: true, coverImageUrl: true, albumType: true },
            },
          },
          orderBy: { playCount: "desc" },
          take: 10 - recommendedTracks.length,
        })
      : []

    const serialized = JSON.parse(
      JSON.stringify({
        followedAlbums,
        // Catalogue-wide latest albums, so surfaces like the home spotlight
        // aren't limited to whoever the user happens to follow.
        // The same 120 newest albums for everyone: cached for a minute.
        newReleases: await cached("feed:new-releases", 60_000, () => prisma.album.findMany({
          where: { isPublic: true },
          select: {
            id: true,
            title: true,
            coverImageUrl: true,
            releaseDate: true,
            albumType: true,
            genre: true,
            credits: CREDITS_SELECT,
            artist: {
              select: { id: true, name: true, verified: true, imageUrl: true },
            },
            _count: { select: { tracks: { where: { isPublic: true } } } },
          },
          orderBy: { releaseDate: "desc" },
          take: 120,
        })),
        recommendedTracks: [...recommendedTracks, ...recentTracks, ...popularTracks],
        discoverAlbums,
        likedGenres,
        followedArtistCount: followedArtistIds.length,
        recentlyPlayed,
        recentlyPlayedItems,
        topArtists,
        recommendedArtists,
      }, (_key, value) => (typeof value === "bigint" ? value.toString() : value))
    )

    return NextResponse.json(serialized)
  } catch (error) {
    console.error("Error fetching personalized feed:", error)
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    )
  }
}
