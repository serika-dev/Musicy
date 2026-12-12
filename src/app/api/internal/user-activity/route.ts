import { NextRequest, NextResponse } from "next/server"
import { timingSafeEqual } from "node:crypto"
import { prisma } from "@/lib/db"

/**
 * What another Serika product (Serika Dating) may show about someone's music:
 *   GET ?accountsId=<Serika Account id>   (x-service-key)
 * Top artists and tracks of the last 30 days and what's on repeat. People in a
 * private session show nothing; private tracks never appear.
 */

export const dynamic = "force-dynamic"

const PUBLIC_DEFAULT_KEY = "serika-internal-auth-key-change-in-production"
const KEY = process.env.AUTH_SERVICE_INTERNAL_KEY || process.env.INTERNAL_SERVICE_KEY || process.env.SERIKA_ACCOUNTS_INTERNAL_KEY || ""
const SITE = (process.env.NEXT_PUBLIC_APP_URL || "https://music.serika.dev").replace(/\/$/, "")
const NO_STORE = { "Cache-Control": "no-store" }

function keyMatches(provided: string | null): boolean {
  if (!provided || !KEY || KEY === PUBLIC_DEFAULT_KEY) return false
  const a = Buffer.from(provided)
  const b = Buffer.from(KEY)
  return a.length === b.length && timingSafeEqual(a, b)
}

export async function GET(req: NextRequest) {
  if (!keyMatches(req.headers.get("x-service-key"))) {
    return NextResponse.json({ error: "Invalid service key" }, { status: 401, headers: NO_STORE })
  }
  const accountsId = req.nextUrl.searchParams.get("accountsId") || ""
  const musicId = req.nextUrl.searchParams.get("musicId") || ""
  if (!/^[a-f0-9]{24}$/i.test(accountsId) && !musicId) {
    return NextResponse.json({ error: "accountsId is required" }, { status: 400, headers: NO_STORE })
  }

  const user =
    (accountsId && (await prisma.user.findUnique({ where: { serikaAccountId: accountsId }, select: { id: true } }))) ||
    (musicId && (await prisma.user.findUnique({ where: { id: musicId }, select: { id: true } }))) ||
    null
  if (!user) return NextResponse.json({ visible: false }, { headers: NO_STORE })

  const settings = await prisma.userSettings.findUnique({ where: { userId: user.id }, select: { data: true } })
  if ((settings?.data as { privateSession?: boolean } | null)?.privateSession) {
    return NextResponse.json({ visible: false }, { headers: NO_STORE })
  }

  const since = new Date(Date.now() - 30 * 24 * 3600 * 1000)
  const history = await prisma.listeningHistory.findMany({
    where: { userId: user.id, playedAt: { gte: since }, track: { isPublic: true } },
    orderBy: { playedAt: "desc" },
    take: 800,
    select: {
      playedAt: true,
      track: {
        select: {
          id: true,
          title: true,
          coverImageUrl: true,
          album: { select: { coverImageUrl: true } },
          artist: { select: { id: true, name: true, imageUrl: true } },
        },
      },
    },
  })
  if (!history.length) return NextResponse.json({ visible: true, topArtists: [], topTracks: [], recent: [] }, { headers: NO_STORE })

  const artists = new Map<string, { id: string; name: string; image: string | null; plays: number; url: string }>()
  const tracks = new Map<string, { id: string; title: string; artist: string; cover: string | null; plays: number; url: string }>()
  for (const h of history) {
    const t = h.track
    if (t.artist) {
      const a = artists.get(t.artist.id) || { id: t.artist.id, name: t.artist.name, image: t.artist.imageUrl, plays: 0, url: `${SITE}/artists/${t.artist.id}` }
      a.plays++
      artists.set(t.artist.id, a)
    }
    const k = tracks.get(t.id) || { id: t.id, title: t.title, artist: t.artist?.name || "", cover: t.coverImageUrl || t.album?.coverImageUrl || null, plays: 0, url: `${SITE}/tracks/${t.id}` }
    k.plays++
    tracks.set(t.id, k)
  }
  const seen = new Set<string>()
  const recent = history
    .filter((h) => (seen.has(h.track.id) ? false : (seen.add(h.track.id), true)))
    .slice(0, 8)
    .map((h) => ({ ...tracks.get(h.track.id)!, playedAt: h.playedAt.toISOString() }))

  return NextResponse.json(
    {
      visible: true,
      topArtists: [...artists.values()].sort((a, b) => b.plays - a.plays).slice(0, 6),
      topTracks: [...tracks.values()].sort((a, b) => b.plays - a.plays).slice(0, 6),
      recent,
    },
    { headers: NO_STORE }
  )
}
