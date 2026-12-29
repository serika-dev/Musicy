import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { artPath, parseArtPath } from "@/lib/art-path";
import { resizedArt } from "@/lib/art-resize";
import { prisma } from "@/lib/db";
import { type CoverCandidate, shareOutCovers } from "@/lib/genre-covers";

interface GenreSummary {
  name: string;
  count: number;
  /** Covers of its most played albums; no two genres lead with the same one. */
  covers: string[];
}

const FRESH_FOR = 10 * 60 * 1000;
let saved: { at: number; genres: Promise<GenreSummary[]> } | null = null;

async function loadGenres(): Promise<GenreSummary[]> {
  // Individual genre tags, ranked by how many public tracks carry them.
  const tagCounts = await prisma.trackTag.groupBy({
    by: ["genreId"],
    where: { track: { isPublic: true } },
    _count: { trackId: true },
    orderBy: { _count: { trackId: "desc" } },
    take: 20,
  });
  const ids = tagCounts.map((t) => t.genreId);
  if (ids.length === 0) return [];

  const [genres, candidates] = await Promise.all([
    prisma.genre.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    }),
    prisma.$queryRaw<CoverCandidate[]>`
      SELECT "genreId", cover FROM (
        SELECT tt."genreId",
               a."coverImageUrl" AS cover,
               ROW_NUMBER() OVER (
                 PARTITION BY tt."genreId"
                 ORDER BY SUM(t."playCount") DESC, a.id
               ) AS place
        FROM track_tags tt
        JOIN tracks t ON t.id = tt."trackId"
        JOIN albums a ON a.id = t."albumId"
        WHERE tt."genreId" IN (${Prisma.join(ids)})
          AND t."isPublic" AND a."isPublic"
          AND a."coverImageUrl" IS NOT NULL
        GROUP BY tt."genreId", a.id
      ) ranked
      WHERE place <= 60
      ORDER BY "genreId", place`,
  ]);

  const nameById = new Map(genres.map((g) => [g.id, g.name]));
  const covers = shareOutCovers(candidates);
  // Every tile on the category page is new at once after a deploy. Make their
  // covers before somebody is waiting for twenty of them.
  void warm([...covers.values()].flatMap((c) => c.slice(0, 1)));
  return tagCounts.flatMap((t) => {
    const name = nameById.get(t.genreId);
    return name
      ? [{ name, count: t._count.trackId, covers: covers.get(t.genreId) ?? [] }]
      : [];
  });
}

async function warm(covers: string[]) {
  for (const cover of covers) {
    for (const width of [384, 640, 128] as const) {
      const art = parseArtPath(artPath(cover, width) ?? "");
      if (art) await resizedArt(art.source, art.width).catch(() => null);
    }
  }
}

export async function GET() {
  try {
    if (!saved || Date.now() - saved.at > FRESH_FOR) {
      saved = { at: Date.now(), genres: loadGenres() };
    }
    return NextResponse.json({ genres: await saved.genres });
  } catch (error) {
    saved = null;
    console.error("Error fetching genres:", error);
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 },
    );
  }
}
