import { type NextRequest, NextResponse } from "next/server";
import { canManageArtist } from "@/lib/artist-studio";
import { listSingTracks } from "@/lib/instrumental-list";
import { getAuthSession } from "@/lib/mobile-auth";

export const dynamic = "force-dynamic";

/** GET ?filter=&q=&offset= : this artist's tracks with their Sing status. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getAuthSession(request);
  if (!session?.user?.id)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!(await canManageArtist(session.user.id, id)))
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  const sp = request.nextUrl.searchParams;
  return NextResponse.json(
    await listSingTracks({
      scope: { artistId: id },
      filter: sp.get("filter"),
      q: sp.get("q"),
      offset: Number(sp.get("offset")) || 0,
    }),
  );
}
