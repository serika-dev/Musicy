/**
 * Artist credits in the database. `credits` is the source of truth for who
 * is on a track or album; every write goes through setTrackCredits /
 * setAlbumCredits, which also keep the old fields in sync for existing
 * consumers: `artistId` = the lead (first primary) credit, `featuredArtists`
 * = every other credited artist, `artistDisplay` = "A, B & C".
 */
import type { Prisma, PrismaClient } from "@prisma/client";
import {
  type ArtistCredit,
  creditDisplay,
  creditsFromLegacy,
  isCreditRole,
  leadCredit,
  looksCombined,
  splitArtistString,
  withJoinPhrases,
} from "@/lib/artist-credits";
import { ConflictError } from "@/lib/credits-pure";
import { prisma } from "@/lib/db";

type Db = PrismaClient | Prisma.TransactionClient;

/** Include this on track/album queries to get ordered credits. */
export const CREDITS_SELECT = {
  orderBy: { position: "asc" as const },
  select: {
    position: true,
    role: true,
    joinPhrase: true,
    artist: { select: { id: true, name: true, imageUrl: true, verified: true } },
  },
};

export interface CreditWrite {
  artistId: string;
  role?: string;
  /** Text after this artist; omitted = the default (", ", " & ", " feat. "). */
  joinPhrase?: string | null;
}

export class CreditError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function cleanWrites(credits: CreditWrite[]): (CreditWrite & { role: string; joinPhrase: string })[] {
  if (credits.length === 0) throw new CreditError("At least one artist is required");
  if (credits.length > 50) throw new CreditError("At most 50 artists per credit list");
  const seen = new Set<string>();
  const list = credits.filter((c) => {
    if (!c.artistId) throw new CreditError("Every credit needs an artist");
    const role = c.role || "primary";
    if (!isCreditRole(role)) throw new CreditError(`Unknown role "${role}"`);
    const key = `${c.artistId}:${role}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return withJoinPhrases(list).map((c) => ({
    ...c,
    joinPhrase: c.joinPhrase.slice(0, 40),
  }));
}

async function namesFor(db: Db, ids: string[]) {
  const artists = await db.artist.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true },
  });
  const byId = new Map(artists.map((a) => [a.id, a.name]));
  const missing = ids.filter((id) => !byId.has(id));
  if (missing.length > 0) throw new CreditError(`Artist not found: ${missing.join(", ")}`, 404);
  return byId;
}

/** Replace a track's credits (order kept exactly as given). */
export async function setTrackCredits(db: Db, trackId: string, credits: CreditWrite[]) {
  const list = cleanWrites(credits);
  const names = await namesFor(db, [...new Set(list.map((c) => c.artistId))]);
  const lead = leadCredit(list) as CreditWrite;
  const others = [...new Set(list.map((c) => c.artistId))].filter((id) => id !== lead.artistId);
  await db.trackCredit.deleteMany({ where: { trackId } });
  await db.trackCredit.createMany({
    data: list.map((c, position) => ({
      trackId,
      artistId: c.artistId,
      position,
      role: c.role,
      joinPhrase: c.joinPhrase,
    })),
  });
  await db.track.update({
    where: { id: trackId },
    data: {
      artistId: lead.artistId,
      artistDisplay: creditDisplay(
        list.map((c) => ({ name: names.get(c.artistId) ?? "", joinPhrase: c.joinPhrase })),
      ),
      featuredArtists: { set: others.map((id) => ({ id })) },
    },
  });
}

/** Replace an album's credits (order kept exactly as given). */
export async function setAlbumCredits(db: Db, albumId: string, credits: CreditWrite[]) {
  const list = cleanWrites(credits);
  const names = await namesFor(db, [...new Set(list.map((c) => c.artistId))]);
  const lead = leadCredit(list) as CreditWrite;
  const others = [...new Set(list.map((c) => c.artistId))].filter((id) => id !== lead.artistId);
  await db.albumCredit.deleteMany({ where: { albumId } });
  await db.albumCredit.createMany({
    data: list.map((c, position) => ({
      albumId,
      artistId: c.artistId,
      position,
      role: c.role,
      joinPhrase: c.joinPhrase,
    })),
  });
  await db.album.update({
    where: { id: albumId },
    data: {
      artistId: lead.artistId,
      artistDisplay: creditDisplay(
        list.map((c) => ({ name: names.get(c.artistId) ?? "", joinPhrase: c.joinPhrase })),
      ),
      featuredArtists: { set: others.map((id) => ({ id })) },
    },
  });
}

const ARTIST_MINI = { select: { id: true, name: true, imageUrl: true, verified: true } };

/** A track's credits, falling back to artist + featuredArtists if none are stored. */
export async function getTrackCredits(db: Db, trackId: string): Promise<ArtistCredit[]> {
  const t = await db.track.findUnique({
    where: { id: trackId },
    select: { credits: CREDITS_SELECT, artist: ARTIST_MINI, featuredArtists: ARTIST_MINI },
  });
  if (!t) throw new CreditError("Track not found", 404);
  return t.credits.length > 0 ? t.credits : creditsFromLegacy(t.artist, t.featuredArtists);
}

export async function getAlbumCredits(db: Db, albumId: string): Promise<ArtistCredit[]> {
  const a = await db.album.findUnique({
    where: { id: albumId },
    select: { credits: CREDITS_SELECT, artist: ARTIST_MINI, featuredArtists: ARTIST_MINI },
  });
  if (!a) throw new CreditError("Album not found", 404);
  return a.credits.length > 0 ? a.credits : creditsFromLegacy(a.artist, a.featuredArtists);
}

export const toWrites = (credits: ArtistCredit[]): CreditWrite[] =>
  credits.map((c) => ({ artistId: c.artist.id, role: c.role, joinPhrase: c.joinPhrase }));

// ---------------------------------------------------------------- conflicts

export { ConflictError, isStale } from "@/lib/credits-pure";

/**
 * Optimistic lock for a save based on the row as of `expected`: atomically
 * bumps updatedAt only if it still equals `expected`, else ConflictError.
 * Call first inside the save's transaction. No `expected` = no check.
 */
export async function claimVersion(
  db: Db,
  kind: "track" | "album",
  id: string,
  expected: string | number | Date | null | undefined,
) {
  if (expected == null || expected === "") return;
  const at = new Date(expected);
  const where = { id, updatedAt: at };
  const data = { updatedAt: new Date() };
  const r = Number.isFinite(at.getTime())
    ? kind === "track"
      ? await db.track.updateMany({ where, data })
      : await db.album.updateMany({ where, data })
    : { count: 0 };
  if (r.count > 0) return;
  const row =
    kind === "track"
      ? await db.track.findUnique({ where: { id }, select: { updatedAt: true } })
      : await db.album.findUnique({ where: { id }, select: { updatedAt: true } });
  if (!row) throw new CreditError(`${kind === "track" ? "Track" : "Album"} not found`, 404);
  throw new ConflictError(kind, row.updatedAt);
}

// ---------------------------------------------------------------- name lookup

/**
 * Names that count as one artist when splitting tags: every artist's name and
 * alias, except combined ones. An artist name or alias that looks like a collab
 * ("Powfu & beabadoobee") counts only if its pieces aren't all artists already
 * (so a real band like "Mumford & Sons" stays whole). Aliases that look like
 * collabs never count: "Ado & 初音ミク" must split.
 */
let knownCache: { at: number; names: Set<string> } | null = null;

export async function knownArtistNames(db: Db = prisma): Promise<Set<string>> {
  if (knownCache && Date.now() - knownCache.at < 60_000) return knownCache.names;
  const rows = await db.artist.findMany({
    select: { name: true, altNames: true, isCollab: true },
  });
  const plain = new Set<string>();
  for (const r of rows) {
    if (!looksCombined(r.name)) plain.add(r.name.toLowerCase());
    for (const a of r.altNames) if (!looksCombined(a)) plain.add(a.toLowerCase());
  }
  const names = new Set(plain);
  for (const r of rows) {
    if (!looksCombined(r.name) || r.isCollab === true) continue;
    if (r.isCollab === false) {
      names.add(r.name.toLowerCase());
      continue;
    }
    const pieces = splitArtistString(r.name);
    const allExist = pieces.length > 1 && pieces.every((p) => plain.has(p.name.toLowerCase()));
    if (!allExist) names.add(r.name.toLowerCase());
  }
  knownCache = { at: Date.now(), names };
  return names;
}

export function forgetKnownArtistNames() {
  knownCache = null;
}

// ---------------------------------------------------------------- upkeep

/**
 * Rebuild credits from the legacy fields (artistId first, then
 * featuredArtists) for rows written by code that doesn't know credits yet,
 * and for the one-off backfill. Rows that already have credits are skipped
 * unless `force`.
 */
export async function rebuildCreditsFromLegacy(
  db: Db,
  kind: "track" | "album",
  ids: string[],
  opts: { force?: boolean } = {},
) {
  let done = 0;
  for (const id of ids) {
    const row =
      kind === "track"
        ? await db.track.findUnique({
            where: { id },
            select: {
              artist: ARTIST_MINI,
              featuredArtists: { ...ARTIST_MINI, orderBy: { name: "asc" as const } },
              _count: { select: { credits: true } },
            },
          })
        : await db.album.findUnique({
            where: { id },
            select: {
              artist: ARTIST_MINI,
              featuredArtists: { ...ARTIST_MINI, orderBy: { name: "asc" as const } },
              _count: { select: { credits: true } },
            },
          });
    if (!row || (row._count.credits > 0 && !opts.force)) continue;
    const writes = toWrites(creditsFromLegacy(row.artist, row.featuredArtists));
    if (kind === "track") await setTrackCredits(db, id, writes);
    else await setAlbumCredits(db, id, writes);
    done++;
  }
  return done;
}

/**
 * Before artist `fromId` is merged into `toId` (or deleted), point every
 * credit at `toId`, keeping each list's order and dropping duplicates.
 */
export async function remapArtistCredits(db: Db, fromId: string, toId: string) {
  const [trackRows, albumRows] = await Promise.all([
    db.trackCredit.findMany({ where: { artistId: fromId }, select: { trackId: true } }),
    db.albumCredit.findMany({ where: { artistId: fromId }, select: { albumId: true } }),
  ]);
  for (const trackId of new Set(trackRows.map((r) => r.trackId))) {
    const list = (await getTrackCredits(db, trackId)).map((c) =>
      c.artist.id === fromId ? { ...c, artist: { ...c.artist, id: toId } } : c,
    );
    await setTrackCredits(db, trackId, toWrites(list));
  }
  for (const albumId of new Set(albumRows.map((r) => r.albumId))) {
    const list = (await getAlbumCredits(db, albumId)).map((c) =>
      c.artist.id === fromId ? { ...c, artist: { ...c.artist, id: toId } } : c,
    );
    await setAlbumCredits(db, albumId, toWrites(list));
  }
  return { tracks: new Set(trackRows.map((r) => r.trackId)).size, albums: new Set(albumRows.map((r) => r.albumId)).size };
}

/**
 * Before deleting an artist: take it out of other rows' credit lists so their
 * display text and order stay right. Rows it leads are left alone (deleting
 * the artist deletes those).
 */
export async function dropArtistFromCredits(db: Db, artistId: string) {
  const [trackRows, albumRows] = await Promise.all([
    db.trackCredit.findMany({
      where: { artistId, track: { artistId: { not: artistId } } },
      select: { trackId: true },
    }),
    db.albumCredit.findMany({
      where: { artistId, album: { artistId: { not: artistId } } },
      select: { albumId: true },
    }),
  ]);
  for (const trackId of new Set(trackRows.map((r) => r.trackId))) {
    const rest = (await getTrackCredits(db, trackId)).filter((c) => c.artist.id !== artistId);
    if (rest.length > 0) await setTrackCredits(db, trackId, toWrites(rest));
  }
  for (const albumId of new Set(albumRows.map((r) => r.albumId))) {
    const rest = (await getAlbumCredits(db, albumId)).filter((c) => c.artist.id !== artistId);
    if (rest.length > 0) await setAlbumCredits(db, albumId, toWrites(rest));
  }
}

/**
 * The admin edit forms: `artists` (ordered [{artistId, role, joinPhrase?}])
 * replaces the credits; a bare legacy `artistId` changes only the lead.
 * Returns null when the credits don't change.
 */
export async function creditsFromAdminBody(
  current: ArtistCredit[],
  body: { artists?: unknown; artistId?: unknown },
): Promise<CreditWrite[] | null> {
  const before = toWrites(current);
  let next: CreditWrite[] | null = null;
  if (Array.isArray(body.artists)) {
    next = body.artists.map((raw) => {
      const r = (raw ?? {}) as Record<string, unknown>;
      if (typeof r.artistId !== "string" || !r.artistId)
        throw new CreditError("Every artist needs an artistId");
      return {
        artistId: r.artistId,
        role: typeof r.role === "string" ? r.role : "primary",
        joinPhrase: typeof r.joinPhrase === "string" ? r.joinPhrase : undefined,
      };
    });
  } else if (typeof body.artistId === "string" && body.artistId) {
    const leadAt = before.findIndex((c) => (c.role ?? "primary") === "primary");
    if (leadAt >= 0 && before[leadAt].artistId === body.artistId) return null;
    next = before.filter((c, i) => i === leadAt || c.artistId !== body.artistId);
    if (leadAt >= 0) next[leadAt] = { ...next[leadAt], artistId: body.artistId };
    else next.unshift({ artistId: body.artistId, role: "primary" });
  }
  if (!next) return null;
  const a = withJoinPhrases(next.map((c) => ({ ...c, joinPhrase: c.joinPhrase ?? null })));
  const b = before;
  const same =
    a.length === b.length &&
    a.every(
      (c, i) => c.artistId === b[i].artistId && c.role === (b[i].role ?? "primary") && c.joinPhrase === (b[i].joinPhrase ?? ""),
    );
  return same ? null : next;
}

/**
 * Merging duplicates: the kept row's credits, then any artist only the
 * other row credited (appended in its order and role).
 */
export async function mergeCreditsInto(
  db: Db,
  kind: "track" | "album",
  targetId: string,
  sourceId: string,
) {
  const get = kind === "track" ? getTrackCredits : getAlbumCredits;
  const [target, source] = await Promise.all([get(db, targetId), get(db, sourceId)]);
  const have = new Set(target.map((c) => `${c.artist.id}:${c.role}`));
  const extra = source.filter((c) => !have.has(`${c.artist.id}:${c.role}`));
  if (extra.length === 0) return;
  const writes = [
    ...toWrites(target).map((c, i) => (i === target.length - 1 ? { ...c, joinPhrase: undefined } : c)),
    ...toWrites(extra).map((c) => ({ ...c, joinPhrase: undefined })),
  ];
  if (kind === "track") await setTrackCredits(db, targetId, writes);
  else await setAlbumCredits(db, targetId, writes);
}
