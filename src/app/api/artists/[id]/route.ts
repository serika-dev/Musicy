import { NextRequest, NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/lib/auth"
import { prisma } from "@/lib/db"
import { CREDITS_SELECT } from "@/lib/credits"
import { validateApiKey } from "@/lib/api-utils"
import { getAuthSession } from "@/lib/mobile-auth"
import { cached } from "@/lib/server-cache"

interface RouteContext {
  params: Promise<{ id: string }>
}

export async function GET(request: NextRequest, { params }: RouteContext) {
  try {
    const session = await getServerSession(authOptions)
    
    const apiKeyUser = await validateApiKey(request)
    // Allow public access for basic metadata (needed for Embeds)

    const { id } = await params

    // Everything that's the same for every visitor, cached for 30 s; follow
    // state and file-path masking are added per request below.
    const data = await cached(`artist:${id}`, 30_000, async () => {
      const artist = await prisma.artist.findUnique({
        where: { id },
        select: {
          id: true,
          name: true,
          altNames: true,
          bio: true,
          imageUrl: true,
          bannerUrl: true,
          website: true,
          verified: true,
          isCollab: true,
          createdAt: true,
          _count: { select: { followers: true } },
        },
      })

      if (!artist) return null

      // Tracks and albums count for every credited artist, not just the lead:
      // a collab with four primary artists is on all four pages. Rows without
      // stored credits yet fall back to the old artist/featured fields.
      const TRACK_SELECT = {
        id: true,
        title: true,
        duration: true,
        coverImageUrl: true,
        genre: true,
        format: true,
        filePath: true,
        bitRate: true,
        sampleRate: true,
        playCount: true,
        artistDisplay: true,
        credits: CREDITS_SELECT,
        artist: { select: { id: true, name: true, verified: true } },
        featuredArtists: { select: { id: true, name: true } },
        album: { select: { id: true, title: true, coverImageUrl: true } },
      } as const
      const ALBUM_SELECT = {
        id: true,
        title: true,
        coverImageUrl: true,
        releaseDate: true,
        albumType: true,
        artistDisplay: true,
        credits: CREDITS_SELECT,
        artist: { select: { id: true, name: true } },
        _count: { select: { tracks: { where: { isPublic: true } } } },
      } as const
      const primaryTrack = {
        isPublic: true,
        OR: [
          { artistId: id },
          { credits: { some: { artistId: id, role: 'primary' } } },
        ],
      }
      const otherTrack = {
        isPublic: true,
        NOT: primaryTrack.OR,
        OR: [
          { credits: { some: { artistId: id } } },
          { featuredArtists: { some: { id } }, credits: { none: {} } },
        ],
      }
      const primaryAlbum = {
        isPublic: true,
        OR: [
          { artistId: id },
          { credits: { some: { artistId: id, role: 'primary' } } },
        ],
      }
      const order = [{ playCount: 'desc' as const }, { createdAt: 'desc' as const }]
      const [tracks, featuredInTracks, albums, featuredInAlbums, trackCount, albumCount] =
        await Promise.all([
          prisma.track.findMany({ where: primaryTrack, select: TRACK_SELECT, orderBy: order, take: 5 }),
          prisma.track.findMany({ where: otherTrack, select: TRACK_SELECT, orderBy: order, take: 5 }),
          prisma.album.findMany({
            where: primaryAlbum,
            select: ALBUM_SELECT,
            orderBy: { releaseDate: 'desc' },
          }),
          // "Appears on": albums by others that credit this artist, on the
          // album or on one of its tracks.
          prisma.album.findMany({
            where: {
              isPublic: true,
              NOT: primaryAlbum.OR,
              OR: [
                { credits: { some: { artistId: id } } },
                { featuredArtists: { some: { id } } },
                { tracks: { some: { isPublic: true, credits: { some: { artistId: id } } } } },
              ],
            },
            select: ALBUM_SELECT,
            orderBy: { releaseDate: 'desc' },
            take: 20,
          }),
          prisma.track.count({ where: primaryTrack }),
          prisma.album.count({ where: primaryAlbum }),
        ])

      const isCollab = artist.isCollab === true || (artist.isCollab === null && artist.name.includes(' & '))

      // For collaborative artists, find the individual member artists
      // Prefer explicit CollabMember relation, fall back to name splitting for legacy data
      let collaborationArtists: { id: string; name: string; imageUrl: string | null; verified: boolean }[] = []
      if (isCollab) {
        // Try explicit relation first
        const explicitMembers = await prisma.collabMember.findMany({
          where: { collabId: id },
          include: {
            member: {
              select: { id: true, name: true, imageUrl: true, verified: true },
            },
          },
          orderBy: { createdAt: 'asc' },
        })

        if (explicitMembers.length > 0) {
          collaborationArtists = explicitMembers.map(m => m.member)
        } else {
          // Fallback: split name by ' & ' for legacy collabs without explicit members
          const individualNames = artist.name.split(' & ').map(n => n.trim()).filter(Boolean)
          for (const name of individualNames) {
            const found = await prisma.artist.findFirst({
              where: { name: { equals: name, mode: 'insensitive' } },
              select: { id: true, name: true, imageUrl: true, verified: true },
            })
            if (found) collaborationArtists.push(found)
          }
        }
      }

      // For individual artists, find collaborations they're part of
      // Prefer explicit CollabMember relation, fall back to name matching for legacy data
      let collaborations: { id: string; name: string; imageUrl: string | null; bio: string | null }[] = []
      if (!isCollab) {
        // Try explicit relation first
        const explicitCollabs = await prisma.collabMember.findMany({
          where: { memberId: id },
          include: {
            collab: {
              select: { id: true, name: true, imageUrl: true, bio: true },
            },
          },
          orderBy: { createdAt: 'asc' },
        })

        if (explicitCollabs.length > 0) {
          collaborations = explicitCollabs.map(c => c.collab)
        }

        // Also check legacy name-based matching for collabs not yet migrated
        const legacyCollabArtists = await prisma.artist.findMany({
          where: {
            id: { notIn: collaborations.map(c => c.id) },
            OR: [
              { isCollab: true, name: { startsWith: `${artist.name} & `, mode: 'insensitive' } },
              { isCollab: true, name: { contains: ` & ${artist.name}`, mode: 'insensitive' } },
              { isCollab: null, name: { contains: ' & ', mode: 'insensitive' }, OR: [
                { name: { startsWith: `${artist.name} & `, mode: 'insensitive' } },
                { name: { contains: ` & ${artist.name}`, mode: 'insensitive' } },
              ] },
            ],
          },
          select: { id: true, name: true, imageUrl: true, bio: true },
        })
        collaborations = [...collaborations, ...legacyCollabArtists]
      }
      return {
        artist,
        tracks,
        featuredInTracks,
        albums,
        featuredInAlbums,
        trackCount,
        albumCount,
        collaborationArtists,
        collaborations,
        isCollab,
      }
    })
    if (!data) {
      return NextResponse.json({ message: "Artist not found" }, { status: 404 })
    }
    const {
      artist,
      tracks,
      featuredInTracks,
      albums,
      featuredInAlbums,
      trackCount,
      albumCount,
      collaborationArtists,
      collaborations,
      isCollab,
    } = data

    // Attach follow state — check both web session and mobile API key auth
    let isFollowing = false
    const authSession = await getAuthSession(request)
    const followUserId = session?.user?.id || authSession?.user?.id
    if (followUserId) {
      const follow = await prisma.artistFollow.findUnique({
        where: {
          userId_artistId: {
            userId: followUserId,
            artistId: id,
          },
        },
        select: { userId: true },
      })
      isFollowing = !!follow
    }

    const isAuthorized = session || apiKeyUser;
    
    // Mask file paths for unauthorized access
    const maskTracks = (tracks: any[]) =>
      tracks.map((track: any) => ({
        ...track,
        filePath: isAuthorized ? track.filePath : undefined,
      }))

    // Limit albums to top 5 for profile preview
    const limitedAlbums = albums.slice(0, 5)

    const returnedArtist = {
      ...artist,
      _count: { ...artist._count, tracks: trackCount, albums: albumCount },
      tracks: maskTracks(tracks),
      albums: limitedAlbums,
      featuredInTracks: maskTracks(featuredInTracks),
      featuredInAlbums,
      collaborationArtists,
      collaborations,
      isCollab,
    }

    return NextResponse.json({ ...returnedArtist, isFollowing })
  } catch (error) {
    console.error("Error fetching artist:", error)
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    )
  }
}
