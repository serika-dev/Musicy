import { type NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/artist-studio";
import { listSingTracks } from "@/lib/instrumental-list";
import { getAuthSession } from "@/lib/mobile-auth";

export const dynamic = "force-dynamic";

/** GET ?filter=&q=&offset= : the whole library with its Sing status. */
export async function GET(request: NextRequest) {
  const session = await getAuthSession(request);
  if (!session?.user?.id)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  if (!(await isAdmin(session.user.id)))
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });
  const sp = request.nextUrl.searchParams;
  return NextResponse.json(
    await listSingTracks({
      filter: sp.get("filter"),
      q: sp.get("q"),
      offset: Number(sp.get("offset")) || 0,
    }),
  );
}
