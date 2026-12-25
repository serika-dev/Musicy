/**
 * Which instrumental a track plays in Sing mode, and how it got there.
 *
 * Order: the track is itself an instrumental (nothing to do) > one a person
 * chose (linked track or uploaded file) > a library track that provably lines
 * up with it > our own vocal removal. Automatic steps never touch a manual
 * choice.
 */
import type { Prisma } from "@prisma/client";
import { type Alignment, alignFiles } from "@/lib/audio-align";
import { prisma } from "@/lib/db";
import { parseInstrumentalTitle, songKey } from "@/lib/instrumental-title";
import { deleteStoredUrl } from "@/lib/mcp/shared";
import { buildTiers } from "@/lib/rendition-service";
import { PRIORITY, queueSeparation, separationEnabled } from "@/lib/separation";
import {
  audioMimeFor,
  extractAudioMetadata,
  fileExtension,
  storeBuffer,
} from "@/lib/track-import";

export type VocalType = "unknown" | "vocal" | "instrumental";

export class InstrumentalError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const MATCH_SELECT = {
  id: true,
  title: true,
  duration: true,
  artistId: true,
  filePath: true,
  vocalType: true,
  vocalTypeSource: true,
  artist: { select: { name: true } },
  credits: { select: { artistId: true, artist: { select: { name: true } } } },
  // The smallest tier is plenty for comparing timing. Both sides use the
  // same encoder, so its padding cancels out.
  renditions: { where: { quality: "low" }, select: { filePath: true } },
  instrumental: {
    select: { id: true, manual: true, source: true, status: true },
  },
} satisfies Prisma.TrackSelect;

export type MatchTrack = Prisma.TrackGetPayload<{
  select: typeof MATCH_SELECT;
}>;

const artistIds = (t: MatchTrack) =>
  new Set([t.artistId, ...t.credits.map((c) => c.artistId)]);
const artistNames = (t: MatchTrack) => [
  t.artist.name,
  ...t.credits.map((c) => c.artist.name),
];

/** Title says instrumental, unless a person has said otherwise. */
export function instrumentalBase(t: MatchTrack): string | null {
  if (t.vocalType === "vocal" && t.vocalTypeSource === "manual") return null;
  return parseInstrumentalTitle(t.title, artistNames(t))?.base ?? null;
}

async function compare(song: MatchTrack, inst: MatchTrack): Promise<Alignment> {
  const a = song.renditions[0]?.filePath;
  const b = inst.renditions[0]?.filePath;
  // Never mix a tier with an original: their encoder padding differs.
  return a && b ? alignFiles(a, b) : alignFiles(song.filePath, inst.filePath);
}

export type Verdict = "match" | "unsure" | "different";

/**
 * Real pairs in the library score 0.2-0.9 with every window agreeing;
 * unrelated tracks stay under 0.06 and agree on nothing.
 */
export function judge(
  a: Alignment,
  songSec: number,
  instrumentalSec: number,
): Verdict {
  // The instrumental has to last until (nearly) the end of the song.
  const covers = instrumentalSec - a.offsetMs / 1000 >= songSec - 10;
  const agree = a.windows >= 3 && a.agreeing >= a.windows - 1;
  if (agree && a.score >= 0.15 && covers) return "match";
  if (a.score >= 0.1 && a.agreeing >= 2) return "unsure";
  return Math.abs(songSec - instrumentalSec) <= 3 ? "unsure" : "different";
}

export interface MatchResult {
  songId: string;
  song: string;
  instrumentalId: string;
  instrumental: string;
  verdict: Verdict;
  alignment: Alignment;
}

/**
 * Compare a song with its candidate instrumentals and keep the best. Links it
 * when it's certain, leaves a suggestion for review when it isn't.
 */
export async function matchSong(
  song: MatchTrack,
  candidates: MatchTrack[],
  opts: { dryRun?: boolean } = {},
): Promise<MatchResult[]> {
  if (song.instrumental?.manual) return [];
  const known = opts.dryRun
    ? []
    : await prisma.instrumentalSuggestion.findMany({
        where: { trackId: song.id, status: "rejected" },
        select: { instrumentalId: true },
      });
  const rejected = new Set(known.map((k) => k.instrumentalId));

  const results: MatchResult[] = [];
  for (const inst of candidates) {
    if (rejected.has(inst.id)) continue;
    const alignment = await compare(song, inst);
    results.push({
      songId: song.id,
      song: song.title,
      instrumentalId: inst.id,
      instrumental: inst.title,
      verdict: judge(alignment, song.duration, inst.duration),
      alignment,
    });
  }
  results.sort((a, b) => b.alignment.score - a.alignment.score);
  if (opts.dryRun) return results;

  const best = results.find((r) => r.verdict === "match");
  if (best) {
    await setLinked(song.id, best.instrumentalId, {
      manual: false,
      offsetMs: best.alignment.offsetMs,
      score: best.alignment.score,
    });
    return results;
  }
  for (const r of results.filter((x) => x.verdict === "unsure")) {
    const data = {
      score: r.alignment.score,
      agreeing: r.alignment.agreeing,
      windows: r.alignment.windows,
      offsetMs: r.alignment.offsetMs,
    };
    await prisma.instrumentalSuggestion.upsert({
      where: {
        trackId_instrumentalId: {
          trackId: song.id,
          instrumentalId: r.instrumentalId,
        },
      },
      create: { trackId: song.id, instrumentalId: r.instrumentalId, ...data },
      update: data,
    });
  }
  return results;
}

/** Songs and their candidate instrumentals among `tracks`. */
export function pairUp(tracks: MatchTrack[]) {
  const instrumentals = tracks
    .map((t) => ({ t, base: instrumentalBase(t) }))
    .filter((x): x is { t: MatchTrack; base: string } => !!x.base);
  const isInst = new Set(instrumentals.map((x) => x.t.id));
  const byKey = new Map<string, MatchTrack[]>();
  for (const t of tracks) {
    if (isInst.has(t.id) || t.vocalType === "instrumental") continue;
    const k = songKey(t.title);
    byKey.set(k, [...(byKey.get(k) ?? []), t]);
  }
  const pairs = new Map<
    string,
    { song: MatchTrack; candidates: MatchTrack[] }
  >();
  for (const { t, base } of instrumentals) {
    const mine = artistIds(t);
    for (const song of byKey.get(songKey(base)) ?? []) {
      if (![...artistIds(song)].some((a) => mine.has(a))) continue;
      const p = pairs.get(song.id) ?? { song, candidates: [] };
      p.candidates.push(t);
      pairs.set(song.id, p);
    }
  }
  return {
    instrumentals: instrumentals.map((x) => x.t),
    pairs: [...pairs.values()],
  };
}

export function loadMatchTracks(where: Prisma.TrackWhereInput = {}) {
  return prisma.track.findMany({
    where: { AND: [where, { filePath: { not: "temp-uploading" } }] },
    select: MATCH_SELECT,
  });
}

/** Record what titles say. Manual types stay as they are. */
export async function markInstrumentals(ids: string[]) {
  const { count } = await prisma.track.updateMany({
    where: {
      id: { in: ids },
      vocalType: { not: "instrumental" },
      OR: [{ vocalTypeSource: null }, { vocalTypeSource: { not: "manual" } }],
    },
    data: { vocalType: "instrumental", vocalTypeSource: "title" },
  });
  return count;
}

/** After a track arrives or changes: classify it and look for its other half. */
export async function matchTrack(trackId: string): Promise<MatchResult[]> {
  const me = await prisma.track.findUnique({
    where: { id: trackId },
    select: MATCH_SELECT,
  });
  if (!me) return [];
  const ids = [...artistIds(me)];
  const { instrumentals, pairs } = pairUp(
    await loadMatchTracks({
      OR: [
        { artistId: { in: ids } },
        { credits: { some: { artistId: { in: ids } } } },
      ],
    }),
  );
  if (instrumentals.some((t) => t.id === trackId))
    await markInstrumentals([trackId]);
  const out: MatchResult[] = [];
  for (const p of pairs) {
    const candidates =
      p.song.id === trackId
        ? p.candidates
        : p.candidates.filter((c) => c.id === trackId);
    // A song that already has a real instrumental doesn't need another.
    const has = p.song.instrumental;
    if (!candidates.length || (has && has.source !== "separated")) continue;
    out.push(...(await matchSong(p.song, candidates)));
  }
  return out;
}

/** Match it, and when that finds nothing, queue the vocals for removal. */
export async function autoInstrumental(
  trackId: string,
  priority: number = PRIORITY.asked,
) {
  await matchTrack(trackId);
  if (separationEnabled()) await queueSeparation([trackId], priority);
}

// ─── Changing it ─────────────────────────────────────────────────────────────

/** Remove a track's instrumental, with the files only it used. */
export async function clearInstrumental(trackId: string) {
  const row = await prisma.trackInstrumental.findUnique({
    where: { trackId },
    include: { renditions: { select: { filePath: true } } },
  });
  if (!row) return;
  await prisma.trackInstrumental.delete({ where: { id: row.id } });
  for (const url of [row.filePath, ...row.renditions.map((r) => r.filePath)])
    await deleteStoredUrl(url);
}

async function setLinked(
  trackId: string,
  linkedTrackId: string,
  o: { manual: boolean; offsetMs: number; score: number | null },
) {
  await clearInstrumental(trackId);
  await prisma.$transaction([
    prisma.trackInstrumental.create({
      data: {
        trackId,
        linkedTrackId,
        source: "linked",
        status: "ready",
        manual: o.manual,
        offsetMs: o.offsetMs,
        matchScore: o.score,
      },
    }),
    // It has an instrumental, so it has vocals.
    prisma.track.updateMany({
      where: { id: trackId, vocalType: "unknown" },
      data: { vocalType: "vocal", vocalTypeSource: "title" },
    }),
    prisma.instrumentalSuggestion.updateMany({
      where: { trackId, instrumentalId: linkedTrackId },
      data: { status: "accepted" },
    }),
    prisma.instrumentalSuggestion.deleteMany({
      where: {
        trackId,
        status: "pending",
        instrumentalId: { not: linkedTrackId },
      },
    }),
  ]);
}

/** A person picks a library track. Timing is measured unless they give it. */
export async function linkInstrumental(
  trackId: string,
  linkedTrackId: string,
  offsetMs?: number,
): Promise<{ aligned: boolean }> {
  if (trackId === linkedTrackId)
    throw new InstrumentalError("A track can't be its own instrumental");
  const [song, inst] = await Promise.all([
    prisma.track.findUnique({ where: { id: trackId }, select: MATCH_SELECT }),
    prisma.track.findUnique({
      where: { id: linkedTrackId },
      select: MATCH_SELECT,
    }),
  ]);
  if (!song || !inst) throw new InstrumentalError("Track not found", 404);
  if (song.vocalType === "instrumental")
    throw new InstrumentalError(
      "This track is marked as an instrumental itself",
    );
  const a = await compare(song, inst).catch(() => null);
  const aligned = !!a && judge(a, song.duration, inst.duration) === "match";
  await setLinked(trackId, linkedTrackId, {
    manual: true,
    offsetMs: offsetMs ?? (aligned ? a.offsetMs : 0),
    score: a?.score ?? null,
  });
  await prisma.track.updateMany({
    where: { id: linkedTrackId, vocalType: { not: "instrumental" } },
    data: { vocalType: "instrumental", vocalTypeSource: "manual" },
  });
  return { aligned };
}

/** A person uploads a file that belongs to this track only. */
export async function uploadInstrumental(
  trackId: string,
  buffer: Buffer,
  filename: string,
): Promise<{ instrumentalId: string; aligned: boolean }> {
  const mime = audioMimeFor(filename);
  if (!mime) throw new InstrumentalError(`Unsupported audio file: ${filename}`);
  const track = await prisma.track.findUnique({
    where: { id: trackId },
    select: {
      id: true,
      artistId: true,
      filePath: true,
      duration: true,
      vocalType: true,
    },
  });
  if (!track) throw new InstrumentalError("Track not found", 404);
  if (track.vocalType === "instrumental")
    throw new InstrumentalError(
      "This track is marked as an instrumental itself",
    );
  const { metadata } = await extractAudioMetadata(buffer, filename, mime);
  // Fresh key so nothing serves a cached copy of an earlier upload.
  const url = await storeBuffer(
    `tracks/${track.artistId}/${track.id}/instrumental_${Date.now()}.${fileExtension(filename)}`,
    buffer,
    mime,
  );
  const a = await alignFiles(track.filePath, url).catch(() => null);
  const aligned =
    !!a && judge(a, track.duration, metadata.duration) === "match";
  await clearInstrumental(trackId);
  const row = await prisma.trackInstrumental.create({
    data: {
      trackId,
      source: "uploaded",
      status: "processing",
      manual: true,
      offsetMs: aligned ? a.offsetMs : 0,
      matchScore: a?.score ?? null,
      filePath: url,
      fileSize: BigInt(buffer.length),
      format: metadata.format,
      duration: metadata.duration,
      sourceFile: track.filePath,
    },
  });
  await prisma.track.updateMany({
    where: { id: trackId, vocalType: "unknown" },
    data: { vocalType: "vocal", vocalTypeSource: "manual" },
  });
  return { instrumentalId: row.id, aligned };
}

/** Streaming qualities for an uploaded or separated instrumental. */
export async function ensureInstrumentalRenditions(instrumentalId: string) {
  const row = await prisma.trackInstrumental.findUnique({
    where: { id: instrumentalId },
    select: {
      id: true,
      trackId: true,
      filePath: true,
      format: true,
      track: { select: { artistId: true } },
    },
  });
  if (!row?.filePath) return;
  const folder = `tracks/${row.track.artistId}/${row.trackId}/instrumental_${Date.now()}`;
  try {
    await buildTiers(
      row.filePath,
      row.format,
      (spec) => `${folder}/${spec.quality}.${spec.format.toLowerCase()}`,
      ({ quality, ...data }) =>
        prisma.instrumentalRendition.upsert({
          where: {
            instrumentalId_quality: { instrumentalId: row.id, quality },
          },
          create: { instrumentalId: row.id, quality, ...data },
          update: data,
        }),
    );
    await prisma.trackInstrumental.updateMany({
      where: { id: row.id },
      data: { status: "ready", error: null },
    });
  } catch (e) {
    await prisma.trackInstrumental.updateMany({
      where: { id: row.id },
      data: {
        status: "failed",
        error: String(e instanceof Error ? e.message : e).slice(0, 500),
      },
    });
    throw e;
  }
}

/** "auto" forgets the manual answer and goes back to what the title says. */
export async function setVocalType(
  trackId: string,
  type: "vocal" | "instrumental" | "auto",
) {
  if (type === "auto") {
    await prisma.track.update({
      where: { id: trackId },
      data: { vocalType: "unknown", vocalTypeSource: null },
    });
    await autoInstrumental(trackId);
    return;
  }
  if (type === "instrumental") {
    await clearInstrumental(trackId);
    await prisma.instrumentalSuggestion.deleteMany({
      where: { trackId, status: "pending" },
    });
  } else {
    // It has a singer after all, so nothing should use it as an instrumental.
    await prisma.trackInstrumental.deleteMany({
      where: { linkedTrackId: trackId },
    });
  }
  await prisma.track.update({
    where: { id: trackId },
    data: { vocalType: type, vocalTypeSource: "manual" },
  });
}

export async function resolveSuggestion(
  trackId: string,
  suggestionId: string,
  accept: boolean,
) {
  const s = await prisma.instrumentalSuggestion.findFirst({
    where: { id: suggestionId, trackId },
  });
  if (!s) throw new InstrumentalError("Suggestion not found", 404);
  if (accept) {
    await linkInstrumental(trackId, s.instrumentalId);
    return;
  }
  await prisma.instrumentalSuggestion.update({
    where: { id: s.id },
    data: { status: "rejected" },
  });
}

/** The song's audio was swapped: whatever was measured or made from it is stale. */
export async function refreshAfterAudioChange(trackId: string) {
  const row = await prisma.trackInstrumental.findUnique({ where: { trackId } });
  if (row && !row.manual) {
    await clearInstrumental(trackId);
    if (row.source === "separated")
      await queueSeparation([trackId], PRIORITY.upload);
  }
  if (row?.manual && row.linkedTrackId)
    await linkInstrumental(trackId, row.linkedTrackId);
  // Songs that play this track in Sing mode need their offset measured again.
  const users = await prisma.trackInstrumental.findMany({
    where: { linkedTrackId: trackId },
    select: { trackId: true, manual: true },
  });
  for (const u of users) {
    if (u.manual) await linkInstrumental(u.trackId, trackId);
    else {
      await clearInstrumental(u.trackId);
      await autoInstrumental(u.trackId, PRIORITY.upload);
    }
  }
}

const TRACK_BRIEF = {
  id: true,
  title: true,
  duration: true,
  artistDisplay: true,
  artist: { select: { id: true, name: true } },
  album: { select: { id: true, title: true, coverImageUrl: true } },
} satisfies Prisma.TrackSelect;

/** Everything the editors show about one track. */
export async function describeInstrumental(trackId: string) {
  const t = await prisma.track.findUnique({
    where: { id: trackId },
    select: {
      ...TRACK_BRIEF,
      vocalType: true,
      vocalTypeSource: true,
      singDisabled: true,
      instrumental: {
        select: {
          source: true,
          status: true,
          manual: true,
          offsetMs: true,
          matchScore: true,
          format: true,
          duration: true,
          error: true,
          linkedTrack: { select: TRACK_BRIEF },
        },
      },
      instrumentalSuggestions: {
        where: { status: "pending" },
        orderBy: { score: "desc" },
        select: {
          id: true,
          score: true,
          offsetMs: true,
          instrumental: { select: TRACK_BRIEF },
        },
      },
      instrumentalOf: { select: { track: { select: TRACK_BRIEF } } },
    },
  });
  if (!t) throw new InstrumentalError("Track not found", 404);
  const { instrumentalSuggestions, instrumentalOf, ...rest } = t;
  return {
    ...rest,
    suggestions: instrumentalSuggestions,
    instrumentalOf: instrumentalOf.map((x) => x.track),
  };
}
