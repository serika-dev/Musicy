import { type NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getHiddenRecent, isHiddenPlay } from "@/lib/hidden-recent";
import { getAuthSession } from "@/lib/mobile-auth";

/** What the player calls a collection → the prefix of its library key. */
const PREFIX: Record<string, string> = {
  album: "album",
  playlist: "playlist",
  "daily-mix": "mix",
};

/**
 * GET /api/user/library-recents — when each album, playlist and mix was last
 * played, as { "album:<id>": milliseconds }. For Your Library's "Recent" sort.
 */
export async function GET(request: NextRequest) {
  const session = await getAuthSession(request);
  if (!session?.user?.id) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  const [rows, hidden] = await Promise.all([
    prisma.listeningHistory.groupBy({
      by: ["contextType", "contextId"],
      where: {
        userId: session.user.id,
        contextType: { in: Object.keys(PREFIX) },
        contextId: { not: null },
      },
      _max: { playedAt: true },
      orderBy: { _max: { playedAt: "desc" } },
      take: 300,
    }),
    getHiddenRecent(session.user.id),
  ]);

  const played: Record<string, number> = {};
  for (const row of rows) {
    const at = row._max.playedAt;
    if (!at || !row.contextType) continue;
    const key = `${PREFIX[row.contextType]}:${row.contextId}`;
    if (!isHiddenPlay(hidden, key, at)) played[key] = at.getTime();
  }
  return NextResponse.json({ played });
}
