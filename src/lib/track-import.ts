/**
 * Server-side import of one audio file into the library: read its tags,
 * resolve (or create) its artists and album, store the audio, create the
 * Track row and give the album a cover.
 *
 * Shared by the admin album uploader (/api/admin/upload/album) and the admin
 * MCP server (/api/mcp), so both behave like the bulk-import script: artists
 * are matched case-insensitively and through altNames (花譜 → KAF) instead of
 * stopping on a name conflict, and a track that already exists is skipped.
 */
import { Prisma } from "@prisma/client";
import * as musicMetadata from "music-metadata";
import {
  creditDisplay,
  creditsFromTags,
  type SplitCredit,
  splitArtistString,
  splitTitleFeaturing,
  withJoinPhrases,
} from "@/lib/artist-credits";
import {
  forgetKnownArtistNames,
  knownArtistNames,
  setAlbumCredits,
  setTrackCredits,
} from "@/lib/credits";
import { prisma } from "@/lib/db";
import { setAlbumTags, setTrackTags } from "@/lib/genres";
import {
  generateAudioFileKey,
  uploadFileToB2,
  uploadLargeFileToB2,
} from "@/lib/r2-client";

export const AUDIO_MIME: Record<string, string> = {
  flac: "audio/flac",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  alac: "audio/mp4",
  aac: "audio/aac",
  ogg: "audio/ogg",
  opus: "audio/opus",
};

export const IMAGE_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export const ALBUM_TYPES = [
  "ALBUM",
  "EP",
  "SINGLE",
  "COMPILATION",
  "MIXTAPE",
] as const;
export type AlbumTypeName = (typeof ALBUM_TYPES)[number];

export function fileExtension(filename: string): string {
  const m = filename.toLowerCase().match(/\.([a-z0-9]+)$/);
  return m ? m[1] : "";
}

export function audioMimeFor(filename: string): string | null {
  return AUDIO_MIME[fileExtension(filename)] ?? null;
}

export function imageMimeFor(filename: string): string | null {
  return IMAGE_MIME[fileExtension(filename)] ?? null;
}

/** "01 - Song.flac" / "1-03. Song.flac" → "Song" */
export function titleFromFilename(filename: string): string {
  const base = filename.replace(/^.*[\\/]/, "").replace(/\.[^.]+$/, "");
  const stripped = base
    .replace(/^\d{1,2}-\d{1,3}\s*[-.]\s*/, "")
    .replace(/^\d{1,3}\s*[-.]\s*/, "")
    .trim();
  return stripped || base;
}

/** "01 - Song.flac" → 1, "2-03 Song.flac" → 3 */
export function trackNumberFromFilename(filename: string): number | null {
  const base = filename.replace(/^.*[\\/]/, "");
  const m = base.match(/^(?:\d{1,2}-)?(\d{1,3})(?:\s*[-.]|\s)/);
  return m ? Number.parseInt(m[1], 10) : null;
}

export interface ExtractedMetadata {
  title: string;
  /** Lead artist and the rest, split without the library's known names. */
  artist: string;
  featuredArtists: string[];
  albumArtist: string;
  /** Raw tags for credit splitting: multi-valued ARTIST/ARTISTS, display ARTIST. */
  artistTags: string[];
  artistString: string;
  /** ALBUMARTIST / ALBUMARTISTS values (several when the file has several). */
  albumArtistTags: string[];
  compilation: boolean;
  album?: string;
  trackNumber?: number;
  discNumber?: number;
  year?: number;
  genre?: string;
  duration: number;
  bitrate?: number;
  sampleRate?: number;
  format: string;
}

export async function extractAudioMetadata(
  buffer: Buffer,
  filename: string,
  mime: string,
): Promise<{
  metadata: ExtractedMetadata;
  picture: { data: Buffer; mime: string } | null;
}> {
  const parsed = await musicMetadata.parseBuffer(buffer, {
    mimeType: mime,
    size: buffer.length,
    path: filename,
  });
  const c = parsed.common;
  const artistTags = (c.artists ?? []).map((a) => a.trim()).filter(Boolean);
  const artistString = c.artist?.trim() || "";
  // music-metadata keeps one album artist; read every ALBUMARTIST(S) value.
  const albumArtistTags: string[] = [];
  for (const tags of Object.values(parsed.native)) {
    for (const t of tags) {
      const id = t.id.toUpperCase();
      if (
        (id === "ALBUMARTIST" || id === "ALBUMARTISTS" || id === "ALBUM ARTIST") &&
        typeof t.value === "string" &&
        t.value.trim() &&
        !albumArtistTags.includes(t.value.trim())
      )
        albumArtistTags.push(t.value.trim());
    }
  }
  if (albumArtistTags.length === 0 && c.albumartist?.trim())
    albumArtistTags.push(c.albumartist.trim());
  const split = creditsFromTags(
    { artists: artistTags, artist: artistString },
    { titleFeaturing: false },
  );
  const rawArtists = split.map((x) => x.name);
  const primary = rawArtists[0] || "Unknown Artist";
  const albumArtist =
    albumArtistTags[0] || (c.compilation ? "Various Artists" : primary);
  const pic = c.picture?.[0];

  return {
    metadata: {
      title: c.title?.trim() || titleFromFilename(filename),
      artist: primary,
      featuredArtists: rawArtists.slice(1),
      albumArtist,
      artistTags,
      artistString,
      albumArtistTags,
      compilation: !!c.compilation,
      album: c.album?.trim() || undefined,
      trackNumber:
        c.track?.no ?? trackNumberFromFilename(filename) ?? undefined,
      discNumber: c.disk?.no ?? undefined,
      year: c.year ?? undefined,
      genre: c.genre?.[0] ?? undefined,
      duration: Math.round(parsed.format.duration || 0),
      bitrate: parsed.format.bitrate
        ? Math.round(parsed.format.bitrate)
        : undefined,
      sampleRate: parsed.format.sampleRate ?? undefined,
      format:
        parsed.format.codec?.toUpperCase() ||
        fileExtension(filename).toUpperCase() ||
        "FLAC",
    },
    picture: pic
      ? { data: Buffer.from(pic.data), mime: pic.format || "image/jpeg" }
      : null,
  };
}

function isUniqueViolation(e: unknown): boolean {
  return (
    e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002"
  );
}

/**
 * Find an artist by exact name, case-insensitive name, or an alternate name.
 * Mirrors scripts/bulk-import-library.mjs so web/MCP imports don't fork
 * duplicates such as "花譜" next to the existing "KAF".
 */
export async function resolveArtist(name: string) {
  const trimmed = name.trim();
  if (!trimmed) return null;
  const exact = await prisma.artist.findFirst({ where: { name: trimmed } });
  if (exact) return exact;
  const ci = await prisma.artist.findFirst({
    where: { name: { equals: trimmed, mode: "insensitive" } },
  });
  if (ci) return ci;
  const byAlt = await prisma.artist.findFirst({
    where: { altNames: { has: trimmed } },
  });
  if (byAlt) return byAlt;
  const lc = trimmed.toLowerCase();
  const candidates = await prisma.artist.findMany({
    where: { altNames: { isEmpty: false } },
  });
  return (
    candidates.find((c) => c.altNames.some((a) => a.toLowerCase() === lc)) ??
    null
  );
}

export async function findOrCreateArtist(name: string) {
  const trimmed = name.trim() || "Unknown Artist";
  const existing = await resolveArtist(trimmed);
  if (existing) return { artist: existing, created: false };
  try {
    const artist = await prisma.artist.create({
      data: { name: trimmed, verified: false },
    });
    return { artist, created: true };
  } catch (e) {
    // Another track of the same album created it a moment ago.
    if (isUniqueViolation(e)) {
      const again = await resolveArtist(trimmed);
      if (again) return { artist: again, created: false };
    }
    throw e;
  }
}

function releaseDateFromYear(year?: number | string | null): Date | null {
  const y = year ? Number.parseInt(String(year), 10) : Number.NaN;
  return Number.isFinite(y) && y > 1900 && y < 2100 ? new Date(y, 0, 1) : null;
}

export async function findOrCreateAlbum(opts: {
  title: string;
  artistId: string;
  year?: number | string | null;
  genre?: string | null;
  isPublic: boolean;
  albumType?: AlbumTypeName;
}) {
  const title = opts.title.trim();
  const find = () =>
    prisma.album.findFirst({
      where: {
        artistId: opts.artistId,
        title: { equals: title, mode: "insensitive" },
      },
      orderBy: { createdAt: "asc" },
    });
  const existing = await find();
  if (existing) return { album: existing, created: false };
  try {
    const album = await prisma.album.create({
      data: {
        title,
        artistId: opts.artistId,
        releaseDate: releaseDateFromYear(opts.year),
        genre: opts.genre || null,
        albumType: opts.albumType ?? "ALBUM",
        isPublic: opts.isPublic,
      },
    });
    if (opts.genre) await setAlbumTags(prisma, album.id, opts.genre);
    return { album, created: true };
  } catch (e) {
    if (isUniqueViolation(e)) {
      const again = await find();
      if (again) return { album: again, created: false };
    }
    throw e;
  }
}

/** Upload a buffer to B2, using multipart for anything over 20MB. */
export async function storeBuffer(
  key: string,
  body: Buffer,
  contentType: string,
): Promise<string> {
  const sizeMB = body.length / 1024 / 1024;
  return sizeMB > 20
    ? uploadLargeFileToB2(key, body, contentType, sizeMB)
    : uploadFileToB2(key, body, contentType);
}

function coverKey(albumId: string, mime: string): string {
  const ext = mime.includes("png")
    ? "png"
    : mime.includes("webp")
      ? "webp"
      : "jpg";
  return `covers/albums/${albumId}_${Date.now()}.${ext}`;
}

/** Give an album a cover if it doesn't have one yet. Returns the cover URL. */
export async function ensureAlbumCover(
  album: { id: string; coverImageUrl: string | null },
  image: { data: Buffer; mime: string } | null | undefined,
  opts: { replace?: boolean } = {},
): Promise<string | null> {
  if (!image) return album.coverImageUrl;
  if (album.coverImageUrl && !opts.replace) return album.coverImageUrl;
  const url = await uploadFileToB2(
    coverKey(album.id, image.mime),
    image.data,
    image.mime,
  );
  await prisma.album.update({
    where: { id: album.id },
    data: { coverImageUrl: url },
  });
  album.coverImageUrl = url;
  return url;
}

/** One artist to credit, by id or by name (resolved, or created if new). */
export interface CreditInput {
  artistId?: string;
  name?: string;
  role?: string;
  joinPhrase?: string | null;
}

export interface ResolvedCredit {
  artistId: string;
  name: string;
  role: string;
  joinPhrase: string;
}

export interface ImportTrackOptions {
  /** Audio bytes (used for tag parsing, and for storage unless `store` is given). */
  buffer: Buffer;
  filename: string;
  /** Overrides — album-level values apply to every track of an album upload. */
  title?: string;
  /** A single artist string; split like a tag ("A feat. B"). */
  artistName?: string;
  /** Ordered track credits; replaces whatever the tags say. */
  artists?: CreditInput[];
  albumTitle?: string;
  albumArtistName?: string;
  /** Ordered album credits for a new album; replaces the album artist tags. */
  albumArtists?: CreditInput[];
  /** Put the track straight into this album (skips album lookup). */
  albumId?: string;
  trackNumber?: number;
  year?: number;
  genre?: string;
  isPublic?: boolean;
  albumType?: AlbumTypeName;
  /** Cover to use when the album has none (falls back to embedded art). */
  cover?: { data: Buffer; mime: string } | null;
  /**
   * "Song (feat. X)": X is always credited; with this on, the title is also
   * saved as "Song". Off by default (the title is kept as tagged).
   */
  stripTitleFeaturing?: boolean;
  /**
   * Artist Studio uploads: the track and its album belong to this artist
   * whatever the tags say, the album must be theirs, and other credited
   * artists are only linked if they already exist (never created).
   */
  lockArtistId?: string;
  /**
   * Put the audio at `finalKey` and return its URL. Defaults to uploading
   * `buffer`; the MCP server copies an already-uploaded staging object instead.
   */
  store?: (finalKey: string, contentType: string) => Promise<string>;
}

export type ImportTrackResult =
  | {
      status: "created";
      trackId: string;
      title: string;
      artist: { id: string; name: string };
      /** Every credited artist, in order, as resolved from tags/overrides. */
      credits: ResolvedCredit[];
      artistDisplay: string;
      album: { id: string; title: string; coverImageUrl: string | null } | null;
      albumCredits?: ResolvedCredit[];
      trackNumber: number | null;
      duration: number;
      format: string;
    }
  | {
      status: "duplicate";
      trackId: string;
      title: string;
      artist: { id: string; name: string };
      credits: ResolvedCredit[];
    };

/**
 * Turn names/ids into artists. New names are created unless `create` is off
 * (Artist Studio), in which case unknown names are dropped.
 */
export async function resolveCreditInputs(
  inputs: CreditInput[],
  opts: { create: boolean },
): Promise<ResolvedCredit[]> {
  return withJoinPhrases(await resolveCreditRefs(inputs, opts));
}

/** Like resolveCreditInputs, but join phrases that weren't given stay unset. */
export async function resolveCreditRefs(
  inputs: CreditInput[],
  opts: { create: boolean },
): Promise<(Omit<ResolvedCredit, "joinPhrase"> & { joinPhrase?: string | null })[]> {
  const out: (Omit<ResolvedCredit, "joinPhrase"> & { joinPhrase?: string | null })[] = [];
  for (const c of inputs) {
    let artist: { id: string; name: string } | null = null;
    if (c.artistId) {
      artist = await prisma.artist.findUnique({
        where: { id: c.artistId },
        select: { id: true, name: true },
      });
      if (!artist) throw new Error(`Artist ${c.artistId} not found`);
    } else if (c.name?.trim()) {
      artist = opts.create
        ? (await findOrCreateArtist(c.name)).artist
        : await resolveArtist(c.name);
      if (opts.create) forgetKnownArtistNames();
    }
    if (!artist) continue;
    const role = c.role || "primary";
    if (out.some((o) => o.artistId === artist.id && o.role === role)) continue;
    out.push({ artistId: artist.id, name: artist.name, role, joinPhrase: c.joinPhrase });
  }
  return out;
}

const fromSplit = (list: SplitCredit[]): CreditInput[] =>
  list.map((c) => ({ name: c.name, role: c.role, joinPhrase: c.joinPhrase }));

export async function importTrack(
  opts: ImportTrackOptions,
): Promise<ImportTrackResult> {
  const mime = audioMimeFor(opts.filename);
  if (!mime) {
    throw new Error(
      `Unsupported audio type: ${opts.filename} (use ${Object.keys(AUDIO_MIME).join(", ")})`,
    );
  }

  const { metadata, picture } = await extractAudioMetadata(
    opts.buffer,
    opts.filename,
    mime,
  );

  const known = await knownArtistNames();
  const isKnown = (n: string) => known.has(n.toLowerCase());

  const taggedTitle = opts.title?.trim() || metadata.title;
  const albumTitle = opts.albumTitle?.trim() || metadata.album;
  const year = opts.year ?? metadata.year;
  const genre = opts.genre?.trim() || metadata.genre;
  const isPublic = opts.isPublic ?? true;
  // Disc 2 track 3 sorts as 203 so multi-disc albums keep their order.
  const baseTrackNo = opts.trackNumber ?? metadata.trackNumber ?? null;
  const trackNumber =
    baseTrackNo != null &&
    opts.trackNumber == null &&
    (metadata.discNumber ?? 1) > 1
      ? (metadata.discNumber as number) * 100 + baseTrackNo
      : baseTrackNo;

  // ---- Track credits: explicit list > artist string > tags (+ title feat.)
  const trackInputs: CreditInput[] = opts.artists?.length
    ? opts.artists
    : opts.artistName?.trim()
      ? fromSplit(
          creditsFromTags(
            { artist: opts.artistName, title: taggedTitle },
            { isKnown },
          ),
        )
      : fromSplit(
          creditsFromTags(
            {
              artists: metadata.artistTags,
              artist: metadata.artistString,
              title: taggedTitle,
            },
            { isKnown },
          ),
        );
  if (trackInputs.length === 0) trackInputs.push({ name: "Unknown Artist" });

  let credits: ResolvedCredit[];
  if (opts.lockArtistId) {
    const lock = await prisma.artist.findUniqueOrThrow({
      where: { id: opts.lockArtistId },
      select: { id: true, name: true },
    });
    const others = (
      await resolveCreditInputs(
        trackInputs.filter(
          (c) => c.artistId !== lock.id && c.name?.toLowerCase() !== lock.name.toLowerCase(),
        ),
        { create: false },
      )
    ).filter((c) => c.artistId !== lock.id);
    credits = await resolveCreditInputs(
      [{ artistId: lock.id, role: "primary" }, ...others.map((o) => ({ ...o, joinPhrase: undefined }))],
      { create: false },
    );
  } else {
    credits = await resolveCreditInputs(trackInputs, { create: true });
  }
  if (credits.length === 0) throw new Error("No artist could be resolved for this track");
  const lead = credits.find((c) => c.role === "primary") ?? credits[0];

  const title =
    opts.stripTitleFeaturing && !opts.title
      ? splitTitleFeaturing(taggedTitle, { isKnown }).title
      : taggedTitle;

  const duplicate = await prisma.track.findFirst({
    where: { title, artistId: lead.artistId },
    select: { id: true },
  });
  if (duplicate) {
    return {
      status: "duplicate",
      trackId: duplicate.id,
      title,
      artist: { id: lead.artistId, name: lead.name },
      credits,
    };
  }

  // ---- Album
  let album: {
    id: string;
    title: string;
    coverImageUrl: string | null;
  } | null = null;
  let albumCredits: ResolvedCredit[] | undefined;
  if (opts.albumId) {
    album = await prisma.album.findFirst({
      where: {
        id: opts.albumId,
        ...(opts.lockArtistId ? { artistId: opts.lockArtistId } : {}),
      },
      select: { id: true, title: true, coverImageUrl: true },
    });
    if (!album) throw new Error(`Album ${opts.albumId} not found`);
  } else if (albumTitle) {
    if (opts.lockArtistId) {
      albumCredits = credits.filter((c) => c.artistId === opts.lockArtistId).slice(0, 1);
    } else {
      const albumInputs: CreditInput[] = opts.albumArtists?.length
        ? opts.albumArtists
        : opts.albumArtistName?.trim()
          ? fromSplit(splitArtistString(opts.albumArtistName, { isKnown }))
          : metadata.albumArtistTags.length > 0
            ? fromSplit(
                creditsFromTags(
                  {
                    artists: metadata.albumArtistTags,
                    artist: metadata.albumArtistTags[0],
                  },
                  { isKnown, titleFeaturing: false },
                ),
              )
            : metadata.compilation
              ? [{ name: "Various Artists" }]
              : // No album artist tag: the track's primary artists.
                credits
                  .filter((c) => c.role === "primary")
                  .map((c) => ({ artistId: c.artistId, role: "primary" }));
      albumCredits = await resolveCreditInputs(albumInputs, { create: true });
    }
    const albumLead =
      albumCredits.find((c) => c.role === "primary") ?? albumCredits[0] ?? lead;
    const found = await findOrCreateAlbum({
      title: albumTitle,
      artistId: albumLead.artistId,
      year,
      genre,
      isPublic,
      albumType: opts.albumType,
    });
    album = found.album;
    if (found.created && albumCredits.length > 0) {
      await setAlbumCredits(prisma, found.album.id, albumCredits);
    }
  }
  if (album) {
    try {
      await ensureAlbumCover(album, opts.cover ?? picture);
    } catch (e) {
      console.error("[track-import] cover upload failed:", e);
    }
  }

  const track = await prisma.track.create({
    data: {
      title,
      duration: metadata.duration,
      filePath: "temp-uploading",
      fileSize: BigInt(opts.buffer.length),
      bitRate: metadata.bitrate ?? null,
      sampleRate: metadata.sampleRate ?? null,
      format: metadata.format,
      trackNumber,
      year: year ? Number.parseInt(String(year), 10) || null : null,
      genre: genre || null,
      isPublic,
      artistId: lead.artistId,
      albumId: album?.id ?? null,
      renditionStatus: "pending",
    },
  });

  try {
    await setTrackCredits(prisma, track.id, credits);
    const key = generateAudioFileKey(
      lead.artistId,
      track.id,
      fileExtension(opts.filename) || "flac",
    );
    const url = opts.store
      ? await opts.store(key, mime)
      : await storeBuffer(key, opts.buffer, mime);
    await prisma.track.update({
      where: { id: track.id },
      data: { filePath: url },
    });
  } catch (e) {
    await prisma.track.delete({ where: { id: track.id } }).catch(() => {});
    throw e;
  }
  if (genre) await setTrackTags(prisma, track.id, genre);

  return {
    status: "created",
    trackId: track.id,
    title,
    artist: { id: lead.artistId, name: lead.name },
    credits,
    artistDisplay: creditDisplay(credits),
    album,
    albumCredits,
    trackNumber,
    duration: metadata.duration,
    format: metadata.format,
  };
}

/** Admin check shared by the album upload route and the MCP server. */
export async function isAdminUser(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });
  return user?.role === "ADMIN";
}
