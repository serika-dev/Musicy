import { type NextRequest, NextResponse } from "next/server"
import { getAuthSession } from "@/lib/mobile-auth"
import { prisma } from "@/lib/db"
import { CREDITS_SELECT } from "@/lib/credits"
import {
  getHiddenRecent,
  hideRecent,
  isHiddenHistory,
  RECENT_KEY,
} from "@/lib/hidden-recent"

export async function GET(request: NextRequest) {
  try {
    const session = await getAuthSession(request)

    if (!session?.user?.id) {
      return NextResponse.json(
        { message: "Unauthorized" },
        { status: 401 }
      )
    }

    // Get recently played tracks from listening history
    const history = await prisma.listeningHistory.findMany({
      where: { userId: session.user.id },
      include: {
        track: {
          select: {
            id: true,
            title: true,
            duration: true,
            coverImageUrl: true,
            filePath: true,
            format: true,
            bitRate: true,
            sampleRate: true,
            genre: true,
            playCount: true,
            credits: CREDITS_SELECT,
            artist: {
              select: {
                id: true,
                name: true,
                imageUrl: true,
                verified: true,
              },
            },
            album: {
              select: {
                id: true,
                title: true,
                coverImageUrl: true,
                albumType: true,
              },
            },
          },
        },
      },
      orderBy: { playedAt: "desc" },
      take: 20,
      distinct: ["trackId"],
    })

    const hidden = await getHiddenRecent(session.user.id)
    const tracks = history
      .filter((h) => !isHiddenHistory(hidden, h))
      .map((h) => h.track)

    return NextResponse.json({
      tracks: JSON.parse(
        JSON.stringify(tracks, (_key, value) =>
          typeof value === "bigint" ? value.toString() : value
        )
      ),
    })
  } catch (error) {
    console.error("Error fetching recently played:", error)
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    )
  }
}

/**
 * DELETE /api/user/recently-played?key=album:<id>|track:<id>
 * Hides the album or track from recently played (plays are kept for stats).
 */
export async function DELETE(request: NextRequest) {
  const session = await getAuthSession(request)
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 })
  }
  const key = request.nextUrl.searchParams.get("key") ?? ""
  if (!RECENT_KEY.test(key)) {
    return NextResponse.json({ message: "Invalid key" }, { status: 400 })
  }
  await hideRecent(session.user.id, key)
  return NextResponse.json({ ok: true })
}
