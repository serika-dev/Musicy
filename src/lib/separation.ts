/**
 * The vocal-removal queue. The heavy work happens in `workers/vocals`, which
 * can run on any machine: it claims a job here, makes the instrumental and its
 * streaming tiers, uploads them with presigned URLs and reports back.
 *
 * A job is a TrackInstrumental row with source "separated". Claims are leased,
 * so a worker that disappears gives its job back when the lease runs out.
 */
import { timingSafeEqual } from "node:crypto";
import { HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { deleteObject } from "@/lib/mcp/shared";
import { B2_BUCKET, b2Client, getPublicUrl } from "@/lib/r2-client";
import { RENDITION_SPECS } from "@/lib/transcode";

const LEASE_MIN = 15;
const MAX_ATTEMPTS = 3;
/** Long enough for the slowest machine we'd want to use. */
const UPLOAD_TTL_SEC = 6 * 3600;
/** DJ mixes and full concerts aren't karaoke, and would block the queue. */
const MAX_DURATION_SEC = 30 * 60;

export const PRIORITY = { asked: 100, upload: 50, backlogMax: 40 } as const;

const MIME = { FLAC: "audio/flac", MP3: "audio/mpeg" } as const;

/** Nothing is queued automatically until a worker has been given a key. */
export const separationEnabled = () => !!process.env.SEPARATION_WORKER_KEY;

export function isWorker(authorization: string | null): boolean {
  const key = process.env.SEPARATION_WORKER_KEY;
  if (!key || !authorization?.startsWith("Bearer ")) return false;
  const a = Buffer.from(authorization.slice(7));
  const b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b);
}

// ─── Putting tracks in the queue ─────────────────────────────────────────────

const ELIGIBLE = {
  vocalType: { not: "instrumental" },
  singDisabled: false,
  filePath: { not: "temp-uploading" },
  duration: { lte: MAX_DURATION_SEC },
} satisfies Prisma.TrackWhereInput;

/**
 * Queue tracks that have no instrumental. Failed ones get a fresh start and
 * waiting ones move up if `priority` is higher. Returns how many changed.
 */
export async function queueSeparation(
  trackIds: string[],
  priority: number,
): Promise<number> {
  if (!trackIds.length) return 0;
  const tracks = await prisma.track.findMany({
    where: { id: { in: trackIds }, ...ELIGIBLE, instrumental: null },
    select: { id: true },
  });
  const [created, retried, raised] = await prisma.$transaction([
    prisma.trackInstrumental.createMany({
      data: tracks.map((t) => ({
        trackId: t.id,
        source: "separated",
        status: "pending",
        priority,
      })),
      skipDuplicates: true,
    }),
    prisma.trackInstrumental.updateMany({
      where: {
        trackId: { in: trackIds },
        source: "separated",
        status: "failed",
      },
      data: { status: "pending", attempts: 0, error: null, priority },
    }),
    prisma.trackInstrumental.updateMany({
      where: {
        trackId: { in: trackIds },
        source: "separated",
        status: "pending",
        priority: { lt: priority },
      },
      data: { priority },
    }),
  ]);
  return created.count + retried.count + raised.count;
}

const BACKLOG = {
  /** Played at least once, or ready to sing along to. */
  popular: {
    OR: [{ playCount: { gt: 0 } }, { syncedLyrics: { not: null } }],
  },
  all: {},
} satisfies Record<string, Prisma.TrackWhereInput>;
export type Backlog = keyof typeof BACKLOG;

const backlogWhere = (scope: Backlog): Prisma.TrackWhereInput => ({
  AND: [ELIGIBLE, { instrumental: null }, BACKLOG[scope]],
});

/** Queue existing songs, most played first. */
export async function queueBacklog(scope: Backlog): Promise<number> {
  const tracks = await prisma.track.findMany({
    where: backlogWhere(scope),
    select: { id: true, playCount: true },
  });
  const { count } = await prisma.trackInstrumental.createMany({
    data: tracks.map((t) => ({
      trackId: t.id,
      source: "separated",
      status: "pending",
      priority: Math.min(PRIORITY.backlogMax, t.playCount),
    })),
    skipDuplicates: true,
  });
  return count;
}

/** Take everything that hasn't started out of the queue. */
export async function clearQueue(): Promise<number> {
  const { count } = await prisma.trackInstrumental.deleteMany({
    where: { source: "separated", status: "pending" },
  });
  return count;
}

// One web instance, and a worker checks in every few seconds, so memory is
// enough to answer "is a worker running?".
const seen = globalThis as unknown as {
  separationWorkers?: Map<string, number>;
};
seen.separationWorkers ??= new Map();
const workers = seen.separationWorkers;

export async function queueStatus() {
  const [groups, popular, all, running] = await Promise.all([
    prisma.trackInstrumental.groupBy({
      by: ["status"],
      where: { source: "separated" },
      _count: true,
    }),
    prisma.track.count({ where: backlogWhere("popular") }),
    prisma.track.count({ where: backlogWhere("all") }),
    prisma.trackInstrumental.findMany({
      where: { source: "separated", status: "processing" },
      select: { track: { select: { id: true, title: true } } },
      take: 5,
    }),
  ]);
  const n = (s: string) => groups.find((g) => g.status === s)?._count ?? 0;
  const online = [...workers].filter(([, at]) => Date.now() - at < 120_000);
  return {
    enabled: separationEnabled(),
    workers: online.map(([name]) => name),
    waiting: n("pending"),
    running: running.map((r) => r.track),
    ready: n("ready"),
    failed: n("failed"),
    backlog: { popular, all },
  };
}

// ─── What the worker calls ───────────────────────────────────────────────────

const objectKey = (artistId: string, trackId: string, id: string, q: string) =>
  `tracks/${artistId}/${trackId}/no_vocals_${id}/${q}.${
    RENDITION_SPECS.find((s) => s.quality === q)?.format.toLowerCase() ?? "bin"
  }`;

/** Hand the most urgent job to `worker`, or null when there's nothing to do. */
export async function claimJob(worker: string, busy = false) {
  workers.set(worker, Date.now());
  if (busy) return null;
  // Its worker vanished on every try, so it's probably what kills them.
  await prisma.$executeRaw`
    UPDATE track_instrumentals
    SET status = 'failed', worker = NULL, "leaseUntil" = NULL,
        error = 'The worker stopped responding', "updatedAt" = now() AT TIME ZONE 'utc'
    WHERE source = 'separated' AND status = 'processing'
      AND "leaseUntil" < now() AT TIME ZONE 'utc' AND attempts >= ${MAX_ATTEMPTS}`;
  const [row] = await prisma.$queryRaw<{ id: string }[]>`
    UPDATE track_instrumentals
    SET status = 'processing', worker = ${worker}, attempts = attempts + 1,
        "leaseUntil" = now() AT TIME ZONE 'utc' + make_interval(mins => ${LEASE_MIN}::int),
        "updatedAt" = now() AT TIME ZONE 'utc'
    WHERE id = (
      SELECT i.id FROM track_instrumentals i
      JOIN tracks t ON t.id = i."trackId"
      WHERE i.source = 'separated' AND NOT t."singDisabled"
        AND (i.status = 'pending' OR
             (i.status = 'processing' AND i."leaseUntil" < now() AT TIME ZONE 'utc'))
      ORDER BY i.priority DESC, i."createdAt" ASC
      LIMIT 1
      FOR UPDATE OF i SKIP LOCKED
    )
    RETURNING id`;
  if (!row) return null;

  const { track } = await prisma.trackInstrumental.findUniqueOrThrow({
    where: { id: row.id },
    select: {
      track: {
        select: {
          id: true,
          artistId: true,
          title: true,
          duration: true,
          filePath: true,
          vocalType: true,
          vocalTypeSource: true,
        },
      },
    },
  });
  await prisma.trackInstrumental.update({
    where: { id: row.id },
    data: { sourceFile: track.filePath },
  });
  return {
    id: row.id,
    trackId: track.id,
    title: track.title,
    duration: track.duration,
    source: track.filePath,
    // A person said it has singing, so don't second-guess them.
    keepIfNoVocals:
      track.vocalType === "vocal" && track.vocalTypeSource === "manual",
    leaseMinutes: LEASE_MIN,
    outputs: await Promise.all(
      RENDITION_SPECS.map(async ({ quality, format, bitRateKbps }) => ({
        quality,
        format,
        bitRateKbps,
        contentType: MIME[format],
        uploadUrl: await getSignedUrl(
          b2Client,
          new PutObjectCommand({
            Bucket: B2_BUCKET,
            Key: objectKey(track.artistId, track.id, row.id, quality),
            ContentType: MIME[format],
          }),
          { expiresIn: UPLOAD_TTL_SEC },
        ),
      })),
    ),
  };
}

const mine = (id: string, worker: string) => ({
  id,
  worker,
  source: "separated",
  status: "processing",
});

/** False when the job is no longer this worker's, so it can stop. */
export async function extendLease(id: string, worker: string) {
  workers.set(worker, Date.now());
  const { count } = await prisma.trackInstrumental.updateMany({
    where: mine(id, worker),
    data: { leaseUntil: new Date(Date.now() + LEASE_MIN * 60_000) },
  });
  return count > 0;
}

/** Back in line without counting as a try: the machine was busy or stopping. */
export async function releaseJob(id: string, worker: string) {
  const { count } = await prisma.trackInstrumental.updateMany({
    where: mine(id, worker),
    data: {
      status: "pending",
      worker: null,
      leaseUntil: null,
      attempts: { decrement: 1 },
    },
  });
  return count > 0;
}

export async function failJob(id: string, worker: string, error: string) {
  const row = await prisma.trackInstrumental.findFirst({
    where: mine(id, worker),
    select: { attempts: true },
  });
  if (!row) return false;
  const last = row.attempts >= MAX_ATTEMPTS;
  const { count } = await prisma.trackInstrumental.updateMany({
    where: mine(id, worker),
    data: {
      status: last ? "failed" : "pending",
      worker: null,
      leaseUntil: null,
      error: error.slice(0, 500),
    },
  });
  return count > 0;
}

export interface JobResult {
  model: string;
  duration: number;
  sampleRate: number;
  /** The song turned out to have no singing in it. */
  noVocals?: boolean;
}

export async function completeJob(
  id: string,
  worker: string,
  result: JobResult,
): Promise<boolean> {
  const row = await prisma.trackInstrumental.findFirst({
    where: mine(id, worker),
    select: {
      sourceFile: true,
      track: {
        select: {
          id: true,
          artistId: true,
          filePath: true,
          vocalTypeSource: true,
        },
      },
    },
  });
  if (!row) return false;
  const { track } = row;

  // The song's audio was replaced while we worked, so do it again.
  if (row.sourceFile !== track.filePath) return releaseJob(id, worker);

  if (result.noVocals) {
    await prisma.$transaction([
      prisma.trackInstrumental.deleteMany({ where: mine(id, worker) }),
      prisma.track.updateMany({
        where: {
          id: track.id,
          OR: [
            { vocalTypeSource: null },
            { vocalTypeSource: { not: "manual" } },
          ],
        },
        data: { vocalType: "instrumental", vocalTypeSource: "audio" },
      }),
    ]);
    return true;
  }

  const files = await Promise.all(
    RENDITION_SPECS.map(async (spec) => {
      const key = objectKey(track.artistId, track.id, id, spec.quality);
      const head = await b2Client
        .send(new HeadObjectCommand({ Bucket: B2_BUCKET, Key: key }))
        .catch(() => null);
      if (!head?.ContentLength)
        throw new Error(`${spec.quality} was never uploaded`);
      return { spec, key, size: BigInt(head.ContentLength) };
    }),
  );
  const master = files.find((f) => f.spec.quality === "lossless") ?? files[0];
  const done = await prisma.$transaction(async (tx) => {
    const { count } = await tx.trackInstrumental.updateMany({
      where: mine(id, worker),
      data: {
        status: "ready",
        leaseUntil: null,
        error: null,
        model: result.model.slice(0, 100),
        filePath: getPublicUrl(master.key),
        fileSize: master.size,
        format: master.spec.format,
        duration: Math.round(result.duration),
      },
    });
    if (!count) return false;
    await tx.instrumentalRendition.deleteMany({
      where: { instrumentalId: id },
    });
    await tx.instrumentalRendition.createMany({
      data: files.map((f) => ({
        instrumentalId: id,
        quality: f.spec.quality,
        format: f.spec.format,
        filePath: getPublicUrl(f.key),
        fileSize: f.size,
        bitRate: f.spec.bitRateKbps,
        sampleRate: Math.round(result.sampleRate),
      })),
    });
    await tx.track.updateMany({
      where: { id: track.id, vocalType: "unknown" },
      data: { vocalType: "vocal", vocalTypeSource: "audio" },
    });
    return true;
  });
  // Someone picked another instrumental at the last moment.
  if (!done) for (const f of files) await deleteObject(f.key);
  return done;
}
