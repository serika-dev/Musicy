import { type NextRequest, NextResponse } from "next/server";
import { isAdmin } from "@/lib/artist-studio";
import { prisma } from "@/lib/db";
import { getAuthSession } from "@/lib/mobile-auth";
import { resolveArtist } from "@/lib/track-import";

export const dynamic = "force-dynamic";

const STATUSES = ["PENDING", "APPROVED", "REJECTED"] as const;

/** GET /api/admin/artist-applications?status=PENDING */
export async function GET(request: NextRequest) {
  const session = await getAuthSession(request);
  if (!session?.user?.id || !(await isAdmin(session.user.id)))
    return NextResponse.json({ message: "Forbidden" }, { status: 403 });

  const raw = request.nextUrl.searchParams.get("status")?.toUpperCase();
  const status = STATUSES.find((s) => s === raw) ?? "PENDING";
  const [applications, counts] = await Promise.all([
    prisma.artistApplication.findMany({
      where: { status },
      orderBy: { createdAt: status === "PENDING" ? "asc" : "desc" },
      take: 100,
      include: {
        user: {
          select: {
            id: true,
            username: true,
            displayName: true,
            email: true,
            avatarUrl: true,
            createdAt: true,
          },
        },
        artist: {
          select: {
            id: true,
            name: true,
            imageUrl: true,
            ownerId: true,
            _count: { select: { tracks: true, albums: true } },
          },
        },
      },
    }),
    prisma.artistApplication.groupBy({ by: ["status"], _count: true }),
  ]);

  // For new-artist applications, flag a catalogue artist with the same name
  // so the reviewer can link it instead of creating a duplicate.
  const withMatches = await Promise.all(
    applications.map(async (a) => {
      if (a.artist) return { ...a, nameMatch: null };
      const match = await resolveArtist(a.artistName);
      return {
        ...a,
        nameMatch: match
          ? { id: match.id, name: match.name, ownerId: match.ownerId }
          : null,
      };
    }),
  );

  return NextResponse.json({
    applications: withMatches,
    counts: Object.fromEntries(counts.map((c) => [c.status, c._count])),
  });
}
