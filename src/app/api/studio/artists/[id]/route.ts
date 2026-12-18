import { type NextRequest, NextResponse } from "next/server";
import { canManageArtist, isStorageUrl } from "@/lib/artist-studio";
import { prisma } from "@/lib/db";
import { getAuthSession } from "@/lib/mobile-auth";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/studio/artists/:id  { bio?, website?, imageUrl?, bannerUrl? }
 * Artists edit their own profile. Name changes go through support (they
 * affect search, merges and other people's playlists).
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await getAuthSession(request);
  if (!session?.user?.id)
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!(await canManageArtist(session.user.id, id)))
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });

  const body = (await request.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  const data: {
    bio?: string | null;
    website?: string | null;
    imageUrl?: string | null;
    bannerUrl?: string | null;
  } = {};

  if ("bio" in body) {
    if (body.bio !== null && typeof body.bio !== "string")
      return NextResponse.json({ message: "Invalid bio" }, { status: 400 });
    data.bio = body.bio?.toString().trim().slice(0, 2000) || null;
  }
  if ("website" in body) {
    const w = typeof body.website === "string" ? body.website.trim() : "";
    if (w) {
      try {
        const u = new URL(/^https?:\/\//i.test(w) ? w : `https://${w}`);
        if (u.protocol !== "https:" && u.protocol !== "http:") throw 0;
        data.website = u.toString().slice(0, 300);
      } catch {
        return NextResponse.json(
          { message: "Website must be a web address" },
          { status: 400 },
        );
      }
    } else data.website = null;
  }
  for (const key of ["imageUrl", "bannerUrl"] as const) {
    if (!(key in body)) continue;
    const v = body[key];
    if (v === null || v === "") data[key] = null;
    else if (typeof v === "string" && isStorageUrl(v)) data[key] = v;
    else
      return NextResponse.json(
        { message: "Upload images through Artist Studio" },
        { status: 400 },
      );
  }

  const artist = await prisma.artist.update({
    where: { id },
    data,
    select: {
      id: true,
      name: true,
      bio: true,
      website: true,
      imageUrl: true,
      bannerUrl: true,
    },
  });
  return NextResponse.json({ artist });
}
