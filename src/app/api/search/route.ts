import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/db"
import { CREDITS_SELECT } from "@/lib/credits"
import { cached } from "@/lib/server-cache"

/** What result rows need about an artist (not their whole bio). */
const ARTIST_CARD = { id: true, name: true, imageUrl: true, verified: true } as const

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const query = searchParams.get("q")
  const type = searchParams.get("type")?.split(",") || ["track", "album", "artist", "playlist"]
  const limit = Math.min(parseInt(searchParams.get("limit") || "20"), 50)
  const offset = parseInt(searchParams.get("offset") || "0")

  if (!query) {
    return NextResponse.json({ error: "No search query provided" }, { status: 400 })
  }

  // Same for everyone: cached briefly so repeated and typed-ahead searches
  // don't each hit the database.
  const results = await cached(
    `search:${query}:${type.join(",")}:${limit}:${offset}`,
    30_000,
    () => runSearch(query, type, limit, offset),
  )
  return NextResponse.json(results)
}

async function runSearch(query: string, type: string[], limit: number, offset: number) {
  const results: any = {}

  if (type.includes("track")) {
    const trackWhere = {
      OR: [
        { title: { contains: query, mode: "insensitive" as const } },
        { genre: { contains: query, mode: "insensitive" as const } },
        { artist: { name: { contains: query, mode: "insensitive" as const } } },
        { album: { title: { contains: query, mode: "insensitive" as const } } },
        { featuredArtists: { some: { name: { contains: query, mode: "insensitive" as const } } } },
        // Any credited artist (collabs), by name or alias.
        { credits: { some: { artist: { name: { contains: query, mode: "insensitive" as const } } } } },
        { credits: { some: { artist: { altNames: { has: query } } } } },
      ]
    }
    results.tracks = {
      items: (await prisma.track.findMany({
        where: trackWhere,
        include: { artist: { select: ARTIST_CARD }, album: true, credits: CREDITS_SELECT },
        // Lyrics are big and search never shows them.
        omit: { plainLyrics: true, syncedLyrics: true, romanizedPlain: true, romanizedSynced: true },
        take: limit,
        skip: offset,
      })).map(track => ({ ...track, fileSize: track.fileSize.toString() })),
      limit,
      offset,
      total: await prisma.track.count({ where: trackWhere })
    }
  }

  if (type.includes("artist")) {
    // altNames is a String[] which doesn't support mode:insensitive in Prisma
    // Generate case variants for hasSome search
    const queryVariants = [query, query.charAt(0).toUpperCase() + query.slice(1), query.toUpperCase(), query.toLowerCase()]
      .filter((v, i, arr) => arr.indexOf(v) === i)
    const artistWhere = {
      OR: [
        { name: { contains: query, mode: "insensitive" as const } },
        { altNames: { hasSome: queryVariants } },
      ]
    }
    results.artists = {
      items: await prisma.artist.findMany({
        where: artistWhere,
        take: limit,
        skip: offset,
      }),
      limit,
      offset,
      total: await prisma.artist.count({ where: artistWhere })
    }
  }

  if (type.includes("album")) {
    const albumWhere = {
      OR: [
        { title: { contains: query, mode: "insensitive" as const } },
        { artist: { name: { contains: query, mode: "insensitive" as const } } },
        { credits: { some: { artist: { name: { contains: query, mode: "insensitive" as const } } } } },
        { genre: { contains: query, mode: "insensitive" as const } },
      ]
    }
    results.albums = {
      items: await prisma.album.findMany({
        where: albumWhere,
        include: { artist: { select: ARTIST_CARD }, credits: CREDITS_SELECT },
        take: limit,
        skip: offset,
      }),
      limit,
      offset,
      total: await prisma.album.count({ where: albumWhere })
    }
  }

  if (type.includes("playlist")) {
    results.playlists = {
      items: await prisma.playlist.findMany({
        where: { 
          name: { contains: query, mode: "insensitive" },
          isPublic: true
        },
        // Public: only what a playlist card shows about its owner (never the
        // account row: email, password hash, plan...).
        include: {
          owner: { select: { id: true, username: true, displayName: true, avatarUrl: true } },
        },
        take: limit,
        skip: offset,
      }),
      limit,
      offset,
      total: await prisma.playlist.count({ 
        where: { name: { contains: query, mode: "insensitive" }, isPublic: true } 
      })
    }
  }

  return results
}
