/**
 * Library management tools for the admin MCP server: browse, edit, organise,
 * merge, clean up and maintain tracks, albums, artists and genres.
 */
import { CopyObjectCommand } from "@aws-sdk/client-s3";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Prisma } from "@prisma/client";
import { after } from "next/server";
import { z } from "zod";
import { findDuplicateAlbums, mergeAlbums } from "@/lib/admin-merge/albums";
import { findDuplicateArtists, mergeArtists } from "@/lib/admin-merge/artists";
import { findDuplicateTracks, mergeTracks } from "@/lib/admin-merge/tracks";
import {
  CREDITS_SELECT,
  ConflictError,
  claimVersion,
  dropArtistFromCredits,
  getAlbumCredits,
  getTrackCredits,
  setAlbumCredits,
  setTrackCredits,
} from "@/lib/credits";
import { prisma } from "@/lib/db";
import { genreTagFilter, setAlbumTags, setTrackTags } from "@/lib/genres";
import {
  creditFields,
  creditsOut,
  nextCredits,
  registerCreditTools,
} from "@/lib/mcp/credit-tools";
import {
  assertOwnStagingKey,
  deleteObject,
  errorMessage,
  fail,
  filenameFromStagingKey,
  json,
  keyFromPublicUrl,
  MAX_AUDIO_BYTES,
  type McpAdmin,
  mapLimit,
  readObject,
  storeImage,
} from "@/lib/mcp/shared";
import { B2_BUCKET, b2Client, getPublicUrl } from "@/lib/r2-client";
import { registerInstrumentalTools } from "@/lib/mcp/instrumental-tools";
import { refreshAfterAudioChange } from "@/lib/instrumentals";
import { ensureRenditions } from "@/lib/rendition-service";
import {
  ALBUM_TYPES,
  audioMimeFor,
  extractAudioMetadata,
  fileExtension,
  findOrCreateAlbum,
  findOrCreateArtist,
} from "@/lib/track-import";

// ─── Shared shapes ───────────────────────────────────────────────────────────

const id = z.string().min(1);

const imageSource = z
  .object({
    stagingKey: z
      .string()
      .optional()
      .describe("An image uploaded via create_upload_urls"),
    url: z.string().url().optional().describe("An https image URL to copy"),
  })
  .describe(
    "Where the new image comes from: a staged upload or an https URL (it is re-hosted)",
  );

const TRACK_ROW = {
  id: true,
  title: true,
  trackNumber: true,
  year: true,
  genre: true,
  isPublic: true,
  duration: true,
  format: true,
  renditionStatus: true,
  playCount: true,
  createdAt: true,
  updatedAt: true,
  coverImageUrl: true,
  artistDisplay: true,
  credits: CREDITS_SELECT,
  artist: { select: { id: true, name: true } },
  featuredArtists: { select: { id: true, name: true } },
  album: { select: { id: true, title: true } },
  tags: {
    orderBy: { position: "asc" },
    select: { genre: { select: { name: true } } },
  },
} satisfies Prisma.TrackSelect;

type TrackRow = Prisma.TrackGetPayload<{ select: typeof TRACK_ROW }>;

/** Flatten tags and split the disc-encoded track number for readability. */
function trackOut(t: TrackRow) {
  const { tags, credits: _credits, artistDisplay: _display, ...rest } = t;
  const n = t.trackNumber;
  return {
    ...rest,
    // Every credited artist in order, and how they display ("A, B & C").
    ...creditsOut(t),
    genres: tags.map((g) => g.genre.name),
    ...(n != null && n >= 100
      ? { disc: Math.floor(n / 100), position: n % 100 }
      : {}),
  };
}

function storedTrackNumber(
  trackNumber: number | null | undefined,
  disc?: number,
) {
  if (trackNumber == null) return trackNumber;
  return disc && disc > 1 ? disc * 100 + trackNumber : trackNumber;
}

function parseReleaseDate(v: string): Date {
  const m = v.trim().match(/^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/);
  if (!m)
    throw new Error(`releaseDate must look like 2024 or 2024-05-31 (got ${v})`);
  return new Date(Date.UTC(+m[1], m[2] ? +m[2] - 1 : 0, m[3] ? +m[3] : 1));
}

async function artistIdsFor(names: string[]): Promise<string[]> {
  const ids: string[] = [];
  for (const n of names) {
    if (!n.trim()) continue;
    ids.push((await findOrCreateArtist(n)).artist.id);
  }
  return [...new Set(ids)];
}

/** Every stored file belonging to these tracks (original, renditions, covers). */
async function trackFileUrls(where: Prisma.TrackWhereInput) {
  const rows = await prisma.track.findMany({
    where,
    select: {
      filePath: true,
      coverImageUrl: true,
      renditions: { select: { filePath: true } },
      instrumental: {
        select: {
          filePath: true,
          renditions: { select: { filePath: true } },
        },
      },
    },
  });
  return rows.flatMap((r) => [
    r.filePath,
    r.coverImageUrl,
    ...r.renditions.map((x) => x.filePath),
    // Null for a linked library track: that file isn't ours to delete.
    r.instrumental?.filePath,
    ...(r.instrumental?.renditions.map((x) => x.filePath) ?? []),
  ]);
}

/**
 * Delete stored files by URL, skipping any URL something in the database
 * still points at (a track cover can be the album's cover, for example).
 * Call after the rows that used them are gone or updated.
 */
async function deleteFiles(urls: (string | null | undefined)[]) {
  const candidates = [...new Set(urls.filter((u): u is string => !!u))].filter(
    (u) => keyFromPublicUrl(u),
  );
  if (!candidates.length) return 0;
  const inList = { in: candidates };
  const [t1, t2, r, al, a1, a2] = await Promise.all([
    prisma.track.findMany({
      where: { filePath: inList },
      select: { filePath: true },
    }),
    prisma.track.findMany({
      where: { coverImageUrl: inList },
      select: { coverImageUrl: true },
    }),
    prisma.trackRendition.findMany({
      where: { filePath: inList },
      select: { filePath: true },
    }),
    prisma.album.findMany({
      where: { coverImageUrl: inList },
      select: { coverImageUrl: true },
    }),
    prisma.artist.findMany({
      where: { imageUrl: inList },
      select: { imageUrl: true },
    }),
    prisma.artist.findMany({
      where: { bannerUrl: inList },
      select: { bannerUrl: true },
    }),
  ]);
  const used = new Set<string | null>([
    ...t1.map((x) => x.filePath),
    ...t2.map((x) => x.coverImageUrl),
    ...r.map((x) => x.filePath),
    ...al.map((x) => x.coverImageUrl),
    ...a1.map((x) => x.imageUrl),
    ...a2.map((x) => x.bannerUrl),
  ]);
  const keys = candidates
    .filter((u) => !used.has(u))
    .map((u) => keyFromPublicUrl(u) as string);
  await mapLimit(keys, 8, (k) => deleteObject(k));
  return keys.length;
}

async function callLib(res: Response) {
  const data = await res.json();
  return res.ok ? json(data) : fail(data?.message ?? `Failed (${res.status})`);
}

// ─── LRCLib ──────────────────────────────────────────────────────────────────

interface LrcRecord {
  id: number;
  trackName: string;
  artistName: string;
  albumName?: string;
  duration?: number;
  instrumental?: boolean;
  plainLyrics: string | null;
  syncedLyrics: string | null;
}

const LRC_HEADERS = { "User-Agent": "Musicy (https://music.serika.dev)" };

async function lookupLyrics(t: {
  title: string;
  artist: string;
  album?: string | null;
  duration: number;
}): Promise<LrcRecord | null> {
  const qs = new URLSearchParams({
    artist_name: t.artist,
    track_name: t.title,
    ...(t.album ? { album_name: t.album } : {}),
    ...(t.duration ? { duration: String(t.duration) } : {}),
  });
  const direct = await fetch(`https://lrclib.net/api/get?${qs}`, {
    headers: LRC_HEADERS,
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (direct?.ok) {
    const rec = (await direct.json()) as LrcRecord;
    if (rec.plainLyrics || rec.syncedLyrics || rec.instrumental) return rec;
  }
  const search = await fetch(
    `https://lrclib.net/api/search?${new URLSearchParams({ artist_name: t.artist, track_name: t.title })}`,
    { headers: LRC_HEADERS, signal: AbortSignal.timeout(15_000) },
  ).catch(() => null);
  if (!search?.ok) return null;
  const results = (await search.json()) as LrcRecord[];
  const withLyrics = results.filter((r) => r.plainLyrics || r.syncedLyrics);
  // Prefer synced lyrics from a recording of about the same length.
  const close = (r: LrcRecord) =>
    !t.duration || !r.duration || Math.abs(r.duration - t.duration) <= 3;
  return (
    withLyrics.find((r) => r.syncedLyrics && close(r)) ??
    withLyrics.find(close) ??
    null
  );
}

// ─── Tools ───────────────────────────────────────────────────────────────────

const trackFields = {
  title: z.string().min(1).optional(),
  ...creditFields,
  artistId: z
    .string()
    .optional()
    .describe("Set the lead (first primary) artist by id; other credits stay"),
  artistName: z
    .string()
    .optional()
    .describe(
      "Set the lead artist by name (matched case-insensitively and via alternate names; created if new); other credits stay",
    ),
  featuredArtists: z
    .array(z.string())
    .optional()
    .describe(
      "Replace the featured credits (names, in order; [] clears). For collabs use `artists` instead",
    ),
  albumId: z
    .string()
    .nullable()
    .optional()
    .describe("Move to this album; null removes it from its album"),
  albumTitle: z
    .string()
    .optional()
    .describe(
      "Move to the album with this title by albumArtistName (default: the track's artist), creating it if needed",
    ),
  albumArtistName: z.string().optional(),
  trackNumber: z.number().int().min(0).nullable().optional(),
  discNumber: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe("With trackNumber: disc 2+ is stored as disc*100+track"),
  year: z.number().int().min(1000).max(2100).nullable().optional(),
  genre: z
    .string()
    .nullable()
    .optional()
    .describe(
      'Genre tags, comma-separated, first is primary ("J-Pop, Rock"); null or "" clears',
    ),
  isPublic: z.boolean().optional(),
  cover: imageSource
    .nullable()
    .optional()
    .describe(
      "Track-specific artwork (overrides the album cover); null clears",
    ),
  plainLyrics: z.string().nullable().optional(),
  syncedLyrics: z
    .string()
    .nullable()
    .optional()
    .describe("LRC format, e.g. [00:12.34] line"),
  lrcId: z.number().int().nullable().optional(),
};

type TrackPatch = {
  [K in keyof typeof trackFields]?: z.infer<(typeof trackFields)[K]>;
};

async function applyTrackPatch(
  admin: McpAdmin,
  trackId: string,
  p: TrackPatch,
) {
  const track = await prisma.track.findUnique({
    where: { id: trackId },
    select: {
      id: true,
      title: true,
      artistId: true,
      coverImageUrl: true,
      artist: { select: { name: true } },
    },
  });
  if (!track) throw new Error("Track not found");

  const data: Prisma.TrackUncheckedUpdateInput = {};
  // Credits: `artists` replaces them all (order kept exactly), add/remove
  // edit them, and the legacy artistId/artistName/featuredArtists still work.
  const credits = await nextCredits(await getTrackCredits(prisma, trackId), {
    artists: p.artists,
    addArtists: p.addArtists,
    removeArtists: p.removeArtists,
    leadArtistId: p.artistId,
    leadArtistName: p.artistName,
    featuredNames: p.featuredArtists,
  });
  const lead = credits ? (credits.find((c) => c.role === "primary") ?? credits[0]) : null;
  const artistId = lead?.artistId ?? track.artistId;
  const title = p.title?.trim() || track.title;
  if (p.title) data.title = title;

  if (p.title || (lead && lead.artistId !== track.artistId)) {
    const clash = await prisma.track.findFirst({
      where: {
        id: { not: trackId },
        artistId,
        title: { equals: title, mode: "insensitive" },
      },
      select: { id: true },
    });
    if (clash)
      throw new Error(
        `Another track by this artist is already called "${title}" (${clash.id}); use merge to combine them`,
      );
  }

  if (p.albumId !== undefined) {
    if (p.albumId) {
      const a = await prisma.album.findUnique({
        where: { id: p.albumId },
        select: { id: true },
      });
      if (!a) throw new Error(`Album ${p.albumId} not found`);
    }
    data.albumId = p.albumId;
  } else if (p.albumTitle?.trim()) {
    const albumArtist = p.albumArtistName?.trim()
      ? (await findOrCreateArtist(p.albumArtistName)).artist.id
      : artistId;
    const found = await findOrCreateAlbum({
      title: p.albumTitle,
      artistId: albumArtist,
      isPublic: true,
    });
    if (found.created)
      await setAlbumCredits(prisma, found.album.id, [{ artistId: albumArtist }]);
    data.albumId = found.album.id;
  }

  if (p.trackNumber !== undefined)
    data.trackNumber = storedTrackNumber(p.trackNumber, p.discNumber);
  if (p.year !== undefined) data.year = p.year;
  if (p.isPublic !== undefined) data.isPublic = p.isPublic;

  if (p.cover === null) {
    data.coverImageUrl = null;
  } else if (p.cover) {
    data.coverImageUrl = await storeImage(
      admin,
      p.cover,
      `covers/tracks/${trackId}`,
    );
  }

  if (
    p.plainLyrics !== undefined ||
    p.syncedLyrics !== undefined ||
    p.lrcId !== undefined
  ) {
    if (p.plainLyrics !== undefined) data.plainLyrics = p.plainLyrics || null;
    if (p.syncedLyrics !== undefined)
      data.syncedLyrics = p.syncedLyrics || null;
    if (p.lrcId !== undefined) data.lrcId = p.lrcId;
    // The romanized cache was computed from the old lyrics.
    data.romanizedPlain = null;
    data.romanizedSynced = null;
    data.romanizedLanguage = null;
  }

  const updated = await prisma.$transaction(async (tx) => {
    // Refuse to overwrite a newer edit (e.g. a stale form on the site).
    await claimVersion(tx, "track", trackId, p.expectedUpdatedAt);
    if (p.genre !== undefined) await setTrackTags(tx, trackId, p.genre);
    await tx.track.update({ where: { id: trackId }, data });
    if (credits) await setTrackCredits(tx, trackId, credits);
    return tx.track.findUniqueOrThrow({
      where: { id: trackId },
      select: TRACK_ROW,
    });
  });
  if (p.cover !== undefined) await deleteFiles([track.coverImageUrl]);
  return updated;
}

export function registerLibraryTools(server: McpServer, admin: McpAdmin) {
  registerInstrumentalTools(server, admin);
  registerCreditTools(server);

  // ── Reading ──

  server.registerTool(
    "library_overview",
    {
      title: "Library overview",
      description:
        "Counts across the library and what needs attention: tracks missing genres, lyrics, albums or covers, rendition problems, private items, and the latest uploads.",
      annotations: { readOnlyHint: true },
    },
    async () => {
      const c = (where: Prisma.TrackWhereInput) =>
        prisma.track.count({ where });
      const [
        tracks,
        albums,
        artists,
        genres,
        privateTracks,
        noGenre,
        noLyrics,
        noSynced,
        noAlbum,
        noYear,
        renditionFailed,
        renditionPending,
        albumsNoCover,
        emptyAlbums,
        artistsNoImage,
        latest,
      ] = await Promise.all([
        prisma.track.count(),
        prisma.album.count(),
        prisma.artist.count(),
        prisma.genre.count(),
        c({ isPublic: false }),
        c({ genre: null, tags: { none: {} } }),
        c({ plainLyrics: null, syncedLyrics: null }),
        c({ syncedLyrics: null }),
        c({ albumId: null }),
        c({ year: null }),
        c({ renditionStatus: "failed" }),
        c({
          OR: [
            { renditionStatus: null },
            { renditionStatus: { in: ["pending", "processing"] } },
          ],
        }),
        prisma.album.count({ where: { coverImageUrl: null } }),
        prisma.album.count({ where: { tracks: { none: {} } } }),
        prisma.artist.count({ where: { imageUrl: null } }),
        prisma.track.findMany({
          orderBy: { createdAt: "desc" },
          take: 10,
          select: TRACK_ROW,
        }),
      ]);
      return json({
        totals: { tracks, albums, artists, genres, privateTracks },
        needsAttention: {
          tracksWithoutGenre: noGenre,
          tracksWithoutLyrics: noLyrics,
          tracksWithoutSyncedLyrics: noSynced,
          tracksWithoutAlbum: noAlbum,
          tracksWithoutYear: noYear,
          renditionsFailed: renditionFailed,
          renditionsPendingOrMissing: renditionPending,
          albumsWithoutCover: albumsNoCover,
          emptyAlbums,
          artistsWithoutImage: artistsNoImage,
        },
        latestTracks: latest.map(trackOut),
        hint: "list_tracks with `missing` finds the tracks behind each count.",
      });
    },
  );

  server.registerTool(
    "list_tracks",
    {
      title: "List tracks",
      description:
        "Find tracks with filters (text, artist, album, genre, visibility, rendition status, missing metadata, upload date) and sorting. Returns compact rows with ids for update_tracks; page with offset.",
      inputSchema: {
        query: z
          .string()
          .optional()
          .describe("Matches title, artist name or album title"),
        artistId: z
          .string()
          .optional()
          .describe("Tracks crediting this artist in any role (see `role`)"),
        role: z
          .enum(["primary", "featured", "remixer", "producer", "composer", "lyricist", "vocalist", "with"])
          .optional()
          .describe("With artistId: only credits in this role"),
        albumId: z
          .string()
          .optional()
          .describe('An album id, or "none" for tracks without an album'),
        genre: z.string().optional(),
        isPublic: z.boolean().optional(),
        renditionStatus: z
          .enum(["ready", "pending", "processing", "failed", "none"])
          .optional(),
        missing: z
          .array(
            z.enum([
              "genre",
              "lyrics",
              "syncedLyrics",
              "album",
              "year",
              "trackNumber",
              "cover",
              "featuredArtists",
            ]),
          )
          .optional()
          .describe("Only tracks lacking all of these"),
        createdAfter: z
          .string()
          .optional()
          .describe("ISO date/time, e.g. 2026-12-01"),
        createdBefore: z.string().optional(),
        sort: z
          .enum(["newest", "oldest", "title", "plays", "album_order"])
          .optional(),
        limit: z.number().int().min(1).max(200).optional(),
        offset: z.number().int().min(0).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (a) => {
      const and: Prisma.TrackWhereInput[] = [];
      if (a.query?.trim()) {
        const q = a.query.trim();
        and.push({
          OR: [
            { title: { contains: q, mode: "insensitive" } },
            { artist: { name: { contains: q, mode: "insensitive" } } },
            { artist: { altNames: { has: q } } },
            {
              credits: {
                some: { artist: { name: { contains: q, mode: "insensitive" } } },
              },
            },
            { album: { title: { contains: q, mode: "insensitive" } } },
          ],
        });
      }
      if (a.artistId)
        and.push(
          a.role
            ? {
                OR: [
                  { credits: { some: { artistId: a.artistId, role: a.role } } },
                  // Rows without stored credits yet: the legacy fields.
                  ...(a.role === "primary"
                    ? [{ artistId: a.artistId, credits: { none: {} } }]
                    : a.role === "featured"
                      ? [
                          {
                            featuredArtists: { some: { id: a.artistId } },
                            credits: { none: {} },
                          },
                        ]
                      : []),
                ],
              }
            : {
                OR: [
                  { artistId: a.artistId },
                  { credits: { some: { artistId: a.artistId } } },
                  { featuredArtists: { some: { id: a.artistId } } },
                ],
              },
        );
      if (a.albumId)
        and.push({ albumId: a.albumId === "none" ? null : a.albumId });
      if (a.genre) and.push(genreTagFilter(a.genre));
      if (a.isPublic !== undefined) and.push({ isPublic: a.isPublic });
      if (a.renditionStatus)
        and.push({
          renditionStatus:
            a.renditionStatus === "none" ? null : a.renditionStatus,
        });
      for (const m of a.missing ?? []) {
        if (m === "genre") and.push({ genre: null, tags: { none: {} } });
        if (m === "lyrics") and.push({ plainLyrics: null, syncedLyrics: null });
        if (m === "syncedLyrics") and.push({ syncedLyrics: null });
        if (m === "album") and.push({ albumId: null });
        if (m === "year") and.push({ year: null });
        if (m === "trackNumber") and.push({ trackNumber: null });
        if (m === "featuredArtists")
          and.push({ featuredArtists: { none: {} } });
        if (m === "cover")
          and.push({
            coverImageUrl: null,
            OR: [{ albumId: null }, { album: { coverImageUrl: null } }],
          });
      }
      if (a.createdAfter)
        and.push({ createdAt: { gte: new Date(a.createdAfter) } });
      if (a.createdBefore)
        and.push({ createdAt: { lt: new Date(a.createdBefore) } });

      const orderBy: Prisma.TrackOrderByWithRelationInput[] =
        a.sort === "oldest"
          ? [{ createdAt: "asc" }]
          : a.sort === "title"
            ? [{ title: "asc" }]
            : a.sort === "plays"
              ? [{ playCount: "desc" }]
              : a.sort === "album_order"
                ? [{ album: { title: "asc" } }, { trackNumber: "asc" }]
                : [{ createdAt: "desc" }];
      const where = { AND: and };
      const limit = a.limit ?? 50;
      const offset = a.offset ?? 0;
      const [total, rows] = await Promise.all([
        prisma.track.count({ where }),
        prisma.track.findMany({
          where,
          orderBy,
          take: limit,
          skip: offset,
          select: TRACK_ROW,
        }),
      ]);
      return json({
        total,
        offset,
        returned: rows.length,
        nextOffset: offset + rows.length < total ? offset + rows.length : null,
        tracks: rows.map(trackOut),
      });
    },
  );

  server.registerTool(
    "get_track",
    {
      title: "Get track",
      description:
        "Everything about one track: metadata, artists, album, genres, audio file, renditions, lyrics (with includeLyrics), and how many playlists/likes/plays it has.",
      inputSchema: {
        trackId: id,
        includeLyrics: z.boolean().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ trackId, includeLyrics }) => {
      const t = await prisma.track.findUnique({
        where: { id: trackId },
        select: {
          ...TRACK_ROW,
          filePath: true,
          fileSize: true,
          bitRate: true,
          sampleRate: true,
          updatedAt: true,
          lrcId: true,
          plainLyrics: true,
          syncedLyrics: true,
          romanizedLanguage: true,
          album: {
            select: {
              id: true,
              title: true,
              coverImageUrl: true,
              artist: { select: { id: true, name: true } },
            },
          },
          renditions: {
            select: {
              quality: true,
              format: true,
              bitRate: true,
              fileSize: true,
            },
          },
          _count: {
            select: { playlists: true, likes: true, comments: true },
          },
        },
      });
      if (!t) return fail(`Track ${trackId} not found`);
      const { plainLyrics, syncedLyrics, ...rest } = t;
      return json({
        ...trackOut(rest as unknown as TrackRow),
        url: `/tracks/${t.id}`,
        lyrics: {
          hasPlain: !!plainLyrics,
          hasSynced: !!syncedLyrics,
          ...(includeLyrics ? { plainLyrics, syncedLyrics } : {}),
        },
      });
    },
  );

  server.registerTool(
    "get_album",
    {
      title: "Get album",
      description:
        "Album details (description, genres, featured artists, cover) with every track in order, each with its genres, lyrics flags and rendition status.",
      inputSchema: { albumId: id },
      annotations: { readOnlyHint: true },
    },
    async ({ albumId }) => {
      const album = await prisma.album.findUnique({
        where: { id: albumId },
        select: {
          id: true,
          title: true,
          description: true,
          albumType: true,
          releaseDate: true,
          genre: true,
          isPublic: true,
          coverImageUrl: true,
          createdAt: true,
          updatedAt: true,
          artistDisplay: true,
          credits: CREDITS_SELECT,
          artist: { select: { id: true, name: true } },
          featuredArtists: { select: { id: true, name: true } },
          tags: {
            orderBy: { position: "asc" },
            select: { genre: { select: { name: true } } },
          },
          tracks: {
            orderBy: [{ trackNumber: "asc" }, { title: "asc" }],
            select: {
              ...TRACK_ROW,
              lrcId: true,
            },
          },
        },
      });
      if (!album) return fail(`Album ${albumId} not found`);
      const lyricFlags = await prisma.track.findMany({
        where: { albumId },
        select: {
          id: true,
          plainLyrics: true,
          syncedLyrics: true,
        },
      });
      const flags = new Map(
        lyricFlags.map((l) => [
          l.id,
          l.syncedLyrics ? "synced" : l.plainLyrics ? "plain" : null,
        ]),
      );
      const { tags, tracks, credits: _c, artistDisplay: _d, ...rest } = album;
      return json({
        ...rest,
        ...creditsOut(album),
        genres: tags.map((g) => g.genre.name),
        url: `/albums/${album.id}`,
        trackCount: tracks.length,
        tracks: tracks.map((t) => ({
          ...trackOut(t),
          lyrics: flags.get(t.id) ?? null,
        })),
      });
    },
  );

  server.registerTool(
    "list_albums",
    {
      title: "List albums",
      description:
        "Find albums by text, artist, genre, type, visibility, or problems (no cover, empty). Page with offset.",
      inputSchema: {
        query: z.string().optional(),
        artistId: z.string().optional(),
        genre: z.string().optional(),
        albumType: z.enum(ALBUM_TYPES).optional(),
        isPublic: z.boolean().optional(),
        missingCover: z.boolean().optional(),
        empty: z.boolean().optional().describe("Only albums with no tracks"),
        sort: z.enum(["newest", "oldest", "title", "release"]).optional(),
        limit: z.number().int().min(1).max(200).optional(),
        offset: z.number().int().min(0).optional(),
      },
      annotations: { readOnlyHint: true },
    },
    async (a) => {
      const and: Prisma.AlbumWhereInput[] = [];
      if (a.query?.trim())
        and.push({
          OR: [
            { title: { contains: a.query.trim(), mode: "insensitive" } },
            {
              artist: {
                name: { contains: a.query.trim(), mode: "insensitive" },
              },
            },
          ],
        });
      if (a.artistId) and.push({ artistId: a.artistId });
      if (a.genre) and.push(genreTagFilter(a.genre));
      if (a.albumType) and.push({ albumType: a.albumType });
      if (a.isPublic !== undefined) and.push({ isPublic: a.isPublic });
      if (a.missingCover) and.push({ coverImageUrl: null });
      if (a.empty) and.push({ tracks: { none: {} } });
      const where = { AND: and };
      const limit = a.limit ?? 50;
      const offset = a.offset ?? 0;
      const [total, rows] = await Promise.all([
        prisma.album.count({ where }),
        prisma.album.findMany({
          where,
          take: limit,
          skip: offset,
          orderBy:
            a.sort === "oldest"
              ? { createdAt: "asc" }
              : a.sort === "title"
                ? { title: "asc" }
                : a.sort === "release"
                  ? { releaseDate: "desc" }
                  : { createdAt: "desc" },
          select: {
            id: true,
            title: true,
            albumType: true,
            releaseDate: true,
            genre: true,
            isPublic: true,
            coverImageUrl: true,
            createdAt: true,
            artist: { select: { id: true, name: true } },
            _count: { select: { tracks: true } },
          },
        }),
      ]);
      return json({
        total,
        offset,
        nextOffset: offset + rows.length < total ? offset + rows.length : null,
        albums: rows,
      });
    },
  );

  server.registerTool(
    "get_artist",
    {
      title: "Get artist",
      description:
        "Artist profile (alternate names, bio, links, images, collab members), their albums, appearances and most played tracks.",
      inputSchema: { artistId: id },
      annotations: { readOnlyHint: true },
    },
    async ({ artistId }) => {
      const artist = await prisma.artist.findUnique({
        where: { id: artistId },
        select: {
          id: true,
          name: true,
          altNames: true,
          bio: true,
          website: true,
          imageUrl: true,
          bannerUrl: true,
          verified: true,
          isCollab: true,
          createdAt: true,
          _count: {
            select: {
              tracks: true,
              albums: true,
              followers: true,
              featuredInTracks: true,
            },
          },
          collabMembers: {
            select: { member: { select: { id: true, name: true } } },
          },
          collabOf: {
            select: { collab: { select: { id: true, name: true } } },
          },
          albums: {
            orderBy: { releaseDate: "desc" },
            select: {
              id: true,
              title: true,
              albumType: true,
              releaseDate: true,
              isPublic: true,
              _count: { select: { tracks: true } },
            },
          },
          featuredInAlbums: { select: { id: true, title: true } },
          tracks: {
            orderBy: { playCount: "desc" },
            take: 10,
            select: { id: true, title: true, playCount: true },
          },
        },
      });
      if (!artist) return fail(`Artist ${artistId} not found`);
      const { collabMembers, collabOf, ...rest } = artist;
      return json({
        ...rest,
        url: `/artists/${artist.id}`,
        members: collabMembers.map((m) => m.member),
        memberOf: collabOf.map((m) => m.collab),
      });
    },
  );

  server.registerTool(
    "list_genres",
    {
      title: "List genres",
      description: "All genre tags with how many tracks and albums use each.",
      inputSchema: { query: z.string().optional() },
      annotations: { readOnlyHint: true },
    },
    async ({ query }) => {
      const genres = await prisma.genre.findMany({
        where: query
          ? { name: { contains: query, mode: "insensitive" } }
          : undefined,
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          _count: { select: { tracks: true, albums: true } },
        },
      });
      return json({
        genres: genres.map((g) => ({
          id: g.id,
          name: g.name,
          tracks: g._count.tracks,
          albums: g._count.albums,
        })),
      });
    },
  );

  server.registerTool(
    "find_duplicates",
    {
      title: "Find duplicates",
      description:
        "Detect likely duplicate artists (same name, alternate/romanized names), albums (same title) or tracks (same title + artist, or same title in an album). Fix them with merge.",
      inputSchema: { kind: z.enum(["artists", "albums", "tracks"]) },
      annotations: { readOnlyHint: true },
    },
    async ({ kind }) =>
      callLib(
        kind === "artists"
          ? await findDuplicateArtists()
          : kind === "albums"
            ? await findDuplicateAlbums()
            : await findDuplicateTracks(),
      ),
  );

  // ── Editing ──

  server.registerTool(
    "update_tracks",
    {
      title: "Update tracks",
      description:
        "Edit any track metadata: title, artist credits, album (move or remove), track/disc number, year, genres, visibility, artwork and lyrics. Artists: `artists` sets every credited artist in order (collabs = several primary artists; order is kept exactly), `addArtists`/`removeArtists` edit the list. Pass `expectedUpdatedAt` (from get_track/list_tracks) to fail with a conflict instead of overwriting a newer edit. Give per-track changes in `tracks`, and/or changes for every listed track in `applyToAll` (per-track values win). Only the fields you pass change. Up to 200 tracks per call; each succeeds or fails on its own.",
      inputSchema: {
        tracks: z
          .array(z.object({ trackId: id, ...trackFields }))
          .min(1)
          .max(200),
        applyToAll: z
          .object(trackFields)
          .optional()
          .describe("Fields set on every track in `tracks`"),
      },
      annotations: { idempotentHint: true },
    },
    async ({ tracks, applyToAll = {} }) => {
      const results = await mapLimit(tracks, 4, async ({ trackId, ...own }) => {
        try {
          const t = await applyTrackPatch(admin, trackId, {
            ...applyToAll,
            ...own,
          });
          return { trackId, status: "updated" as const, track: trackOut(t) };
        } catch (e) {
          if (e instanceof ConflictError)
            return {
              trackId,
              status: "conflict" as const,
              error: e.message,
              currentUpdatedAt: e.current.updatedAt,
            };
          return { trackId, status: "failed" as const, error: errorMessage(e) };
        }
      });
      return json({
        updated: results.filter((r) => r.status === "updated").length,
        failed: results.filter((r) => r.status === "failed").length,
        conflicts: results.filter((r) => r.status === "conflict").length,
        results,
      });
    },
  );

  server.registerTool(
    "update_album",
    {
      title: "Update album",
      description:
        "Edit an album: title, artist credits, description, release date/year, type, genres, visibility, cover. Artists: `artists` sets every credited album artist in order (collabs = several primary artists; order kept exactly), `addArtists`/`removeArtists` edit the list; tracks keep their own credits. Pass `expectedUpdatedAt` to fail with a conflict instead of overwriting a newer edit. `applyToTracks` copies the album's genre, year and/or visibility onto all its tracks.",
      inputSchema: {
        albumId: id,
        title: z.string().min(1).optional(),
        ...creditFields,
        artistId: z
          .string()
          .optional()
          .describe("Set the lead album artist by id; other credits stay"),
        artistName: z
          .string()
          .optional()
          .describe("Set the lead album artist by name (tracks keep their own artists)"),
        description: z.string().nullable().optional(),
        releaseDate: z
          .string()
          .nullable()
          .optional()
          .describe("2024, 2024-05 or 2024-05-31; null clears"),
        year: z.number().int().min(1000).max(2100).optional(),
        albumType: z.enum(ALBUM_TYPES).optional(),
        genre: z.string().nullable().optional(),
        featuredArtists: z
          .array(z.string())
          .optional()
          .describe("Replace the featured credits (names, in order)"),
        isPublic: z.boolean().optional(),
        cover: imageSource.nullable().optional(),
        applyToTracks: z
          .array(z.enum(["genre", "year", "isPublic"]))
          .optional(),
      },
      annotations: { idempotentHint: true },
    },
    async (a) => {
      try {
        const album = await prisma.album.findUnique({
          where: { id: a.albumId },
        });
        if (!album) return fail(`Album ${a.albumId} not found`);
        const data: Prisma.AlbumUncheckedUpdateInput = {};
        const credits = await nextCredits(await getAlbumCredits(prisma, album.id), {
          artists: a.artists,
          addArtists: a.addArtists,
          removeArtists: a.removeArtists,
          leadArtistId: a.artistId,
          leadArtistName: a.artistName,
          featuredNames: a.featuredArtists,
        });
        const lead = credits ? (credits.find((c) => c.role === "primary") ?? credits[0]) : null;
        const title = a.title?.trim() || album.title;
        if (a.title) data.title = title;
        if (a.title || (lead && lead.artistId !== album.artistId)) {
          const clash = await prisma.album.findFirst({
            where: {
              id: { not: album.id },
              artistId: lead?.artistId ?? album.artistId,
              title: { equals: title, mode: "insensitive" },
            },
            select: { id: true },
          });
          if (clash)
            return fail(
              `That artist already has an album called "${title}" (${clash.id}); use merge to combine them`,
            );
        }
        if (a.description !== undefined)
          data.description = a.description?.trim() || null;
        if (a.releaseDate !== undefined)
          data.releaseDate = a.releaseDate
            ? parseReleaseDate(a.releaseDate)
            : null;
        else if (a.year) data.releaseDate = new Date(Date.UTC(a.year, 0, 1));
        if (a.albumType) data.albumType = a.albumType;
        if (a.isPublic !== undefined) data.isPublic = a.isPublic;
        if (a.cover === null) data.coverImageUrl = null;
        else if (a.cover)
          data.coverImageUrl = await storeImage(
            admin,
            a.cover,
            `covers/albums/${album.id}`,
          );
        await prisma.$transaction(async (tx) => {
          await claimVersion(tx, "album", album.id, a.expectedUpdatedAt);
          if (a.genre !== undefined) await setAlbumTags(tx, album.id, a.genre);
          await tx.album.update({ where: { id: album.id }, data });
          if (credits) await setAlbumCredits(tx, album.id, credits);
        });
        if (a.cover !== undefined) await deleteFiles([album.coverImageUrl]);

        const applied: Record<string, number> = {};
        if (a.applyToTracks?.length) {
          const fresh = await prisma.album.findUniqueOrThrow({
            where: { id: album.id },
            select: {
              releaseDate: true,
              isPublic: true,
              tags: {
                orderBy: { position: "asc" },
                select: { genre: { select: { name: true } } },
              },
              tracks: { select: { id: true } },
            },
          });
          const trackIds = fresh.tracks.map((t) => t.id);
          if (
            a.applyToTracks.includes("year") ||
            a.applyToTracks.includes("isPublic")
          ) {
            const r = await prisma.track.updateMany({
              where: { albumId: album.id },
              data: {
                ...(a.applyToTracks.includes("year")
                  ? { year: fresh.releaseDate?.getUTCFullYear() ?? null }
                  : {}),
                ...(a.applyToTracks.includes("isPublic")
                  ? { isPublic: fresh.isPublic }
                  : {}),
              },
            });
            applied.tracksUpdated = r.count;
          }
          if (a.applyToTracks.includes("genre")) {
            const genre = fresh.tags.map((t) => t.genre.name).join(", ");
            await mapLimit(trackIds, 4, (tid) =>
              setTrackTags(prisma, tid, genre),
            );
            applied.genreSetOn = trackIds.length;
          }
        }

        const updated = await prisma.album.findUnique({
          where: { id: album.id },
          select: {
            id: true,
            title: true,
            description: true,
            albumType: true,
            releaseDate: true,
            genre: true,
            isPublic: true,
            coverImageUrl: true,
            updatedAt: true,
            artistDisplay: true,
            credits: CREDITS_SELECT,
            artist: { select: { id: true, name: true } },
            featuredArtists: { select: { id: true, name: true } },
          },
        });
        if (!updated) return fail(`Album ${album.id} not found`);
        const { credits: _c, artistDisplay: _d, ...albumRest } = updated;
        return json({ album: { ...albumRest, ...creditsOut(updated) }, ...applied });
      } catch (e) {
        if (e instanceof ConflictError)
          return fail(`${e.message} (currentUpdatedAt: ${e.current.updatedAt})`);
        return fail(errorMessage(e));
      }
    },
  );

  server.registerTool(
    "create_album",
    {
      title: "Create album",
      description:
        "Create an album (or reuse the artist's album of the same title) and optionally move existing tracks into it, numbered in the order given.",
      inputSchema: {
        title: z.string().min(1),
        artistName: z.string().min(1).describe("Album artist"),
        year: z.number().int().min(1000).max(2100).optional(),
        albumType: z.enum(ALBUM_TYPES).optional(),
        genre: z.string().optional(),
        description: z.string().optional(),
        isPublic: z.boolean().optional(),
        cover: imageSource.optional(),
        trackIds: z.array(z.string()).max(500).optional(),
        numberTracks: z
          .boolean()
          .optional()
          .describe(
            "Renumber moved tracks 1..n in the given order (default true)",
          ),
      },
    },
    async (a) => {
      try {
        const { artist } = await findOrCreateArtist(a.artistName);
        const { album, created } = await findOrCreateAlbum({
          title: a.title,
          artistId: artist.id,
          year: a.year,
          genre: a.genre,
          isPublic: a.isPublic ?? true,
          albumType: a.albumType,
        });
        if (a.description)
          await prisma.album.update({
            where: { id: album.id },
            data: { description: a.description },
          });
        if (a.cover)
          await prisma.album.update({
            where: { id: album.id },
            data: {
              coverImageUrl: await storeImage(
                admin,
                a.cover,
                `covers/albums/${album.id}`,
              ),
            },
          });
        let moved = 0;
        if (a.trackIds?.length) {
          await prisma.$transaction(
            a.trackIds.map((tid, i) =>
              prisma.track.update({
                where: { id: tid },
                data: {
                  albumId: album.id,
                  ...(a.numberTracks === false ? {} : { trackNumber: i + 1 }),
                },
              }),
            ),
          );
          moved = a.trackIds.length;
        }
        return json({
          album: {
            id: album.id,
            title: album.title,
            url: `/albums/${album.id}`,
          },
          created,
          tracksMoved: moved,
        });
      } catch (e) {
        return fail(errorMessage(e));
      }
    },
  );

  server.registerTool(
    "reorder_album",
    {
      title: "Reorder album",
      description:
        "Set an album's track order: tracks are numbered 1..n in the order given (per disc when `discs` is used). Every id must belong to the album.",
      inputSchema: {
        albumId: id,
        trackIds: z.array(z.string()).optional().describe("Single-disc order"),
        discs: z
          .array(z.array(z.string()))
          .optional()
          .describe("Multi-disc order: discs[0] is disc 1, …"),
      },
      annotations: { idempotentHint: true },
    },
    async ({ albumId, trackIds, discs }) => {
      const groups = discs ?? (trackIds ? [trackIds] : null);
      if (!groups?.length) return fail("Pass trackIds or discs");
      const inAlbum = new Set(
        (
          await prisma.track.findMany({
            where: { albumId },
            select: { id: true },
          })
        ).map((t) => t.id),
      );
      const all = groups.flat();
      const foreign = all.filter((t) => !inAlbum.has(t));
      if (foreign.length)
        return fail(`Not in this album: ${foreign.join(", ")}`);
      await prisma.$transaction(
        groups.flatMap((ids, d) =>
          ids.map((tid, i) =>
            prisma.track.update({
              where: { id: tid },
              data: { trackNumber: storedTrackNumber(i + 1, d + 1) },
            }),
          ),
        ),
      );
      const missing = [...inAlbum].filter((t) => !all.includes(t));
      return json({
        renumbered: all.length,
        ...(missing.length ? { notInOrder: missing } : {}),
      });
    },
  );

  server.registerTool(
    "update_artist",
    {
      title: "Update artist",
      description:
        "Edit an artist: name, alternate names (search aliases such as romanizations), bio, website, verified badge, collab flag and members, profile image and banner.",
      inputSchema: {
        artistId: id,
        name: z.string().min(1).optional(),
        altNames: z
          .array(z.string())
          .optional()
          .describe("Replace all alternate names"),
        addAltNames: z.array(z.string()).optional(),
        removeAltNames: z.array(z.string()).optional(),
        bio: z.string().nullable().optional(),
        website: z.string().nullable().optional(),
        verified: z.boolean().optional(),
        isCollab: z
          .boolean()
          .nullable()
          .optional()
          .describe("null = auto-detect from ' & ' in the name"),
        collabMembers: z
          .array(z.string())
          .optional()
          .describe("Replace the members of this collab (artist names)"),
        image: imageSource.nullable().optional(),
        banner: imageSource.nullable().optional(),
      },
      annotations: { idempotentHint: true },
    },
    async (a) => {
      try {
        const artist = await prisma.artist.findUnique({
          where: { id: a.artistId },
        });
        if (!artist) return fail(`Artist ${a.artistId} not found`);
        const data: Prisma.ArtistUpdateInput = {};
        if (a.name && a.name.trim() !== artist.name) {
          const clash = await prisma.artist.findFirst({
            where: {
              id: { not: artist.id },
              name: { equals: a.name.trim(), mode: "insensitive" },
            },
            select: { id: true },
          });
          if (clash)
            return fail(
              `Artist "${a.name}" already exists (${clash.id}); use merge to combine them`,
            );
          data.name = a.name.trim();
        }
        if (a.altNames || a.addAltNames || a.removeAltNames) {
          const drop = new Set(
            (a.removeAltNames ?? []).map((n) => n.toLowerCase()),
          );
          const names = [
            ...(a.altNames ?? artist.altNames),
            ...(a.addAltNames ?? []),
          ]
            .map((n) => n.trim())
            .filter((n) => n && !drop.has(n.toLowerCase()));
          data.altNames = [
            ...new Map(names.map((n) => [n.toLowerCase(), n])).values(),
          ];
        }
        if (a.bio !== undefined) data.bio = a.bio?.trim() || null;
        if (a.website !== undefined) data.website = a.website?.trim() || null;
        if (a.verified !== undefined) data.verified = a.verified;
        if (a.isCollab !== undefined) data.isCollab = a.isCollab;
        for (const field of ["image", "banner"] as const) {
          const src = a[field];
          if (src === undefined) continue;
          const col = field === "image" ? "imageUrl" : "bannerUrl";
          data[col] =
            src === null
              ? null
              : await storeImage(
                  admin,
                  src,
                  `covers/artists/${artist.id}_${field}`,
                );
        }
        await prisma.artist.update({ where: { id: artist.id }, data });
        if (a.image !== undefined || a.banner !== undefined)
          await deleteFiles([
            a.image !== undefined ? artist.imageUrl : null,
            a.banner !== undefined ? artist.bannerUrl : null,
          ]);
        if (a.collabMembers) {
          const members = (await artistIdsFor(a.collabMembers)).filter(
            (m) => m !== artist.id,
          );
          await prisma.$transaction([
            prisma.collabMember.deleteMany({ where: { collabId: artist.id } }),
            prisma.collabMember.createMany({
              data: members.map((memberId) => ({
                collabId: artist.id,
                memberId,
              })),
            }),
          ]);
        }
        const updated = await prisma.artist.findUnique({
          where: { id: artist.id },
          select: {
            id: true,
            name: true,
            altNames: true,
            bio: true,
            website: true,
            verified: true,
            isCollab: true,
            imageUrl: true,
            bannerUrl: true,
            collabMembers: {
              select: { member: { select: { id: true, name: true } } },
            },
          },
        });
        return json(updated);
      } catch (e) {
        return fail(errorMessage(e));
      }
    },
  );

  server.registerTool(
    "rename_genre",
    {
      title: "Rename or merge genre",
      description:
        "Rename a genre tag everywhere (tracks and albums). If the new name already exists, the two genres are merged.",
      inputSchema: { from: z.string().min(1), to: z.string().min(1) },
      annotations: { idempotentHint: true },
    },
    async ({ from, to }) => {
      const src = await prisma.genre.findFirst({
        where: { name: { equals: from.trim(), mode: "insensitive" } },
      });
      if (!src) return fail(`No genre called "${from}"`);
      const target = to.trim();
      const dst = await prisma.genre.findFirst({
        where: {
          name: { equals: target, mode: "insensitive" },
          id: { not: src.id },
        },
      });
      await prisma.$transaction(
        async (tx) => {
          if (dst) {
            // Move tags over, skipping items that already have the target.
            const [trackTags, albumTags] = await Promise.all([
              tx.trackTag.findMany({ where: { genreId: src.id } }),
              tx.albumTag.findMany({ where: { genreId: src.id } }),
            ]);
            for (const t of trackTags)
              await tx.trackTag.upsert({
                where: {
                  trackId_genreId: { trackId: t.trackId, genreId: dst.id },
                },
                create: {
                  trackId: t.trackId,
                  genreId: dst.id,
                  position: t.position,
                },
                update: {},
              });
            for (const t of albumTags)
              await tx.albumTag.upsert({
                where: {
                  albumId_genreId: { albumId: t.albumId, genreId: dst.id },
                },
                create: {
                  albumId: t.albumId,
                  genreId: dst.id,
                  position: t.position,
                },
                update: {},
              });
            await tx.genre.delete({ where: { id: src.id } });
          } else {
            await tx.genre.update({
              where: { id: src.id },
              data: { name: target },
            });
          }
          // Keep the legacy primary-genre columns in step.
          await tx.track.updateMany({
            where: { genre: { equals: src.name, mode: "insensitive" } },
            data: { genre: dst?.name ?? target },
          });
          await tx.album.updateMany({
            where: { genre: { equals: src.name, mode: "insensitive" } },
            data: { genre: dst?.name ?? target },
          });
        },
        { timeout: 60_000 },
      );
      return json({
        from: src.name,
        to: dst?.name ?? target,
        merged: !!dst,
      });
    },
  );

  server.registerTool(
    "merge",
    {
      title: "Merge duplicates",
      description:
        "Merge a duplicate artist, album or track (source) into the one to keep (target). Tracks, albums, plays, likes, playlist entries and follows move to the target; the source is deleted. Artist merges keep the source's name as an alternate name.",
      inputSchema: {
        kind: z.enum(["artists", "albums", "tracks"]),
        sourceId: id.describe("The duplicate to remove"),
        targetId: id.describe("The one to keep"),
      },
      annotations: { destructiveHint: true },
    },
    async ({ kind, sourceId, targetId }) =>
      callLib(
        kind === "artists"
          ? await mergeArtists({
              sourceArtistId: sourceId,
              targetArtistId: targetId,
            })
          : kind === "albums"
            ? await mergeAlbums({
                sourceAlbumId: sourceId,
                targetAlbumId: targetId,
              })
            : await mergeTracks({
                sourceTrackId: sourceId,
                targetTrackId: targetId,
              }),
      ),
  );

  // ── Lyrics & audio ──

  server.registerTool(
    "fetch_lyrics",
    {
      title: "Fetch lyrics",
      description:
        "Look up lyrics on LRCLib (synced when available) for tracks or a whole album and save them. Skips tracks that already have lyrics unless overwrite is set. dryRun reports matches without saving.",
      inputSchema: {
        trackIds: z.array(z.string()).max(100).optional(),
        albumId: z.string().optional(),
        overwrite: z.boolean().optional(),
        dryRun: z.boolean().optional(),
      },
    },
    async ({ trackIds, albumId, overwrite, dryRun }) => {
      if (!trackIds?.length && !albumId)
        return fail("Pass trackIds or albumId");
      const tracks = await prisma.track.findMany({
        where: {
          ...(trackIds?.length ? { id: { in: trackIds } } : { albumId }),
          ...(overwrite ? {} : { plainLyrics: null, syncedLyrics: null }),
        },
        take: 100,
        select: {
          id: true,
          title: true,
          duration: true,
          artist: { select: { name: true } },
          album: { select: { title: true } },
        },
      });
      const results = await mapLimit(tracks, 4, async (t) => {
        try {
          const rec = await lookupLyrics({
            title: t.title,
            artist: t.artist.name,
            album: t.album?.title,
            duration: t.duration,
          });
          if (!rec)
            return { trackId: t.id, title: t.title, status: "not_found" };
          const kind = rec.syncedLyrics
            ? "synced"
            : rec.plainLyrics
              ? "plain"
              : "instrumental";
          if (!dryRun && kind !== "instrumental")
            await prisma.track.update({
              where: { id: t.id },
              data: {
                lrcId: rec.id,
                plainLyrics: rec.plainLyrics || null,
                syncedLyrics: rec.syncedLyrics || null,
                romanizedPlain: null,
                romanizedSynced: null,
                romanizedLanguage: null,
              },
            });
          return {
            trackId: t.id,
            title: t.title,
            status: dryRun
              ? "found"
              : kind === "instrumental"
                ? "instrumental"
                : "saved",
            lyrics: kind,
            match: `${rec.artistName} — ${rec.trackName}`,
            lrcId: rec.id,
          };
        } catch (e) {
          return {
            trackId: t.id,
            title: t.title,
            status: "error",
            error: errorMessage(e),
          };
        }
      });
      const count = (s: string) => results.filter((r) => r.status === s).length;
      return json({
        checked: tracks.length,
        saved: count("saved"),
        found: count("found"),
        notFound: count("not_found"),
        instrumental: count("instrumental"),
        results,
      });
    },
  );

  server.registerTool(
    "regenerate_renditions",
    {
      title: "Regenerate renditions",
      description:
        "Re-create streaming qualities in the background for specific tracks, an album, or every track whose renditions are missing/failed. Check progress with get_album/list_tracks (renditionStatus).",
      inputSchema: {
        trackIds: z.array(z.string()).max(500).optional(),
        albumId: z.string().optional(),
        scope: z
          .enum(["missing_or_failed", "failed"])
          .optional()
          .describe("Library-wide instead of trackIds/albumId"),
        limit: z.number().int().min(1).max(1000).optional(),
      },
    },
    async ({ trackIds, albumId, scope, limit = 500 }) => {
      const where: Prisma.TrackWhereInput = trackIds?.length
        ? { id: { in: trackIds } }
        : albumId
          ? { albumId }
          : scope === "failed"
            ? { renditionStatus: "failed" }
            : scope
              ? {
                  OR: [
                    { renditionStatus: null },
                    { renditionStatus: { in: ["pending", "failed"] } },
                  ],
                }
              : { id: "__none__" };
      const ids = (
        await prisma.track.findMany({
          where,
          select: { id: true },
          take: limit,
        })
      ).map((t) => t.id);
      if (!ids.length) return json({ queued: 0 });
      await prisma.track.updateMany({
        where: { id: { in: ids } },
        data: { renditionStatus: "pending" },
      });
      // Sequential: ffmpeg is CPU-heavy.
      after(async () => {
        for (const tid of ids) {
          await ensureRenditions(tid).catch((e) =>
            console.error(`[mcp] renditions failed for ${tid}:`, e),
          );
        }
      });
      return json({ queued: ids.length, trackIds: ids });
    },
  );

  server.registerTool(
    "replace_track_audio",
    {
      title: "Replace track audio",
      description:
        "Swap a track's audio for a better file (e.g. lossless) uploaded with create_upload_urls, keeping its id, metadata, plays, likes and playlist entries. Duration/format are re-read and renditions rebuilt.",
      inputSchema: { trackId: id, stagingKey: id },
    },
    async ({ trackId, stagingKey }) => {
      try {
        assertOwnStagingKey(admin.id, stagingKey);
        const filename = filenameFromStagingKey(stagingKey);
        const mime = audioMimeFor(filename);
        if (!mime) return fail("That upload is not an audio file");
        const track = await prisma.track.findUnique({
          where: { id: trackId },
          select: {
            id: true,
            artistId: true,
            filePath: true,
            renditions: { select: { filePath: true } },
          },
        });
        if (!track) return fail(`Track ${trackId} not found`);
        const buffer = await readObject(stagingKey, MAX_AUDIO_BYTES);
        const { metadata } = await extractAudioMetadata(buffer, filename, mime);
        // Fresh key so nothing serves a cached copy of the old file.
        const key = `tracks/${track.artistId}/${track.id}_${Date.now()}.${fileExtension(filename) || "flac"}`;
        await b2Client.send(
          new CopyObjectCommand({
            Bucket: B2_BUCKET,
            Key: key,
            CopySource: `${B2_BUCKET}/${stagingKey.split("/").map(encodeURIComponent).join("/")}`,
          }),
        );
        await prisma.$transaction([
          prisma.trackRendition.deleteMany({ where: { trackId } }),
          prisma.track.update({
            where: { id: trackId },
            data: {
              filePath: getPublicUrl(key),
              fileSize: BigInt(buffer.length),
              duration: metadata.duration,
              bitRate: metadata.bitrate ?? null,
              sampleRate: metadata.sampleRate ?? null,
              format: metadata.format,
              renditionStatus: "pending",
            },
          }),
        ]);
        await deleteObject(stagingKey);
        await deleteFiles([
          track.filePath,
          ...track.renditions.map((r) => r.filePath),
        ]);
        after(async () => {
          await refreshAfterAudioChange(trackId).catch((e) =>
            console.error("[mcp] instrumental refresh failed:", e),
          );
          await ensureRenditions(trackId).catch((e) =>
            console.error("[mcp] rendition generation failed:", e),
          );
        });
        return json({
          trackId,
          format: metadata.format,
          duration: metadata.duration,
          bitRate: metadata.bitrate ?? null,
          sampleRate: metadata.sampleRate ?? null,
          renditionStatus: "pending",
        });
      } catch (e) {
        return fail(errorMessage(e));
      }
    },
  );

  // ── Deleting ──

  const confirm = z
    .literal(true)
    .describe("Must be true: deletion is permanent");

  server.registerTool(
    "delete_tracks",
    {
      title: "Delete tracks",
      description:
        "Permanently delete tracks and their audio files, renditions and artwork. They disappear from playlists, likes and history. Prefer merge for duplicates.",
      inputSchema: {
        trackIds: z.array(z.string()).min(1).max(200),
        confirm,
      },
      annotations: { destructiveHint: true },
    },
    async ({ trackIds }) => {
      const found = await prisma.track.findMany({
        where: { id: { in: trackIds } },
        select: { id: true, title: true, artist: { select: { name: true } } },
      });
      const urls = await trackFileUrls({ id: { in: trackIds } });
      await prisma.track.deleteMany({ where: { id: { in: trackIds } } });
      const files = await deleteFiles(urls);
      return json({
        deleted: found.map((t) => ({
          id: t.id,
          title: t.title,
          artist: t.artist.name,
        })),
        notFound: trackIds.filter((t) => !found.some((f) => f.id === t)),
        filesRemoved: files,
      });
    },
  );

  server.registerTool(
    "delete_album",
    {
      title: "Delete album",
      description:
        'Permanently delete an album. tracks: "keep" (default) leaves its tracks as loose singles; "delete" deletes them and their files too.',
      inputSchema: {
        albumId: id,
        tracks: z.enum(["keep", "delete"]).optional(),
        confirm,
      },
      annotations: { destructiveHint: true },
    },
    async ({ albumId, tracks = "keep" }) => {
      const album = await prisma.album.findUnique({
        where: { id: albumId },
        select: {
          id: true,
          title: true,
          coverImageUrl: true,
          _count: { select: { tracks: true } },
        },
      });
      if (!album) return fail(`Album ${albumId} not found`);
      let files = 0;
      if (tracks === "delete") {
        const urls = await trackFileUrls({ albumId });
        await prisma.track.deleteMany({ where: { albumId } });
        files += await deleteFiles(urls);
      } else {
        await prisma.track.updateMany({
          where: { albumId },
          data: { albumId: null },
        });
      }
      await prisma.album.delete({ where: { id: albumId } });
      files += await deleteFiles([album.coverImageUrl]);
      return json({
        deleted: { id: album.id, title: album.title },
        tracks:
          tracks === "delete"
            ? `${album._count.tracks} deleted`
            : `${album._count.tracks} kept`,
        filesRemoved: files,
      });
    },
  );

  server.registerTool(
    "delete_artist",
    {
      title: "Delete artist",
      description:
        "Permanently delete an artist together with ALL their tracks and albums (and files). To fold a duplicate artist into another, use merge instead.",
      inputSchema: { artistId: id, confirm },
      annotations: { destructiveHint: true },
    },
    async ({ artistId }) => {
      const artist = await prisma.artist.findUnique({
        where: { id: artistId },
        select: {
          id: true,
          name: true,
          imageUrl: true,
          bannerUrl: true,
          albums: { select: { coverImageUrl: true } },
          _count: { select: { tracks: true, albums: true } },
        },
      });
      if (!artist) return fail(`Artist ${artistId} not found`);
      const urls = [
        ...(await trackFileUrls({ artistId })),
        artist.imageUrl,
        artist.bannerUrl,
        ...artist.albums.map((a) => a.coverImageUrl),
      ];
      // Tracks on other artists' albums keep those albums; cascade does the rest.
      await dropArtistFromCredits(prisma, artistId);
      await prisma.artist.delete({ where: { id: artistId } });
      const files = await deleteFiles(urls);
      return json({
        deleted: { id: artist.id, name: artist.name },
        tracksDeleted: artist._count.tracks,
        albumsDeleted: artist._count.albums,
        filesRemoved: files,
      });
    },
  );
}
