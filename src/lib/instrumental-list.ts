import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

export const SING_FILTERS = [
  "all",
  "review",
  "chosen",
  "matched",
  "separated",
  "queue",
  "none",
  "instrumental",
  "off",
] as const;
export type SingFilter = (typeof SING_FILTERS)[number];

const FILTER_WHERE: Record<SingFilter, Prisma.TrackWhereInput> = {
  all: {},
  review: { instrumentalSuggestions: { some: { status: "pending" } } },
  chosen: { instrumental: { manual: true } },
  matched: { instrumental: { manual: false, source: "linked" } },
  separated: { instrumental: { source: "separated", status: "ready" } },
  queue: { instrumental: { source: "separated", status: { not: "ready" } } },
  none: { instrumental: null, vocalType: { not: "instrumental" } },
  instrumental: { vocalType: "instrumental" },
  off: { singDisabled: true },
};

/** A page of tracks with their Sing status, plus counts for every filter. */
export async function listSingTracks(o: {
  scope?: Prisma.TrackWhereInput;
  filter?: string | null;
  q?: string | null;
  offset?: number;
  limit?: number;
}) {
  const scope = o.scope ?? {};
  const filter = SING_FILTERS.includes(o.filter as SingFilter)
    ? (o.filter as SingFilter)
    : "all";
  const q = o.q?.trim();
  const contains = { contains: q, mode: "insensitive" as const };
  const where: Prisma.TrackWhereInput = {
    AND: [
      scope,
      FILTER_WHERE[filter],
      q
        ? {
            OR: [
              { title: contains },
              { artist: { name: contains } },
              { album: { title: contains } },
            ],
          }
        : {},
    ],
  };
  const [tracks, total, ...counts] = await Promise.all([
    prisma.track.findMany({
      where,
      orderBy: [{ playCount: "desc" }, { title: "asc" }, { id: "asc" }],
      skip: Math.max(0, o.offset ?? 0),
      take: Math.min(100, Math.max(1, o.limit ?? 25)),
      select: {
        id: true,
        title: true,
        duration: true,
        vocalType: true,
        singDisabled: true,
        artistDisplay: true,
        coverImageUrl: true,
        artist: { select: { id: true, name: true } },
        album: { select: { id: true, title: true, coverImageUrl: true } },
        instrumental: {
          select: {
            source: true,
            status: true,
            manual: true,
            linkedTrack: { select: { id: true, title: true } },
          },
        },
        _count: {
          select: {
            instrumentalSuggestions: { where: { status: "pending" } },
          },
        },
      },
    }),
    prisma.track.count({ where }),
    ...SING_FILTERS.map((f) =>
      prisma.track.count({ where: { AND: [scope, FILTER_WHERE[f]] } }),
    ),
  ]);
  return {
    tracks,
    total,
    filter,
    counts: Object.fromEntries(SING_FILTERS.map((f, i) => [f, counts[i]])),
  };
}
