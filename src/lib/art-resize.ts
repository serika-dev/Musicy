import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import type { ArtworkWidth } from "@/lib/art-path";

const DIR = path.join(tmpdir(), "musicy-art");
/** Large enough to make every other width from. */
const MASTER = 1200;
const MAX_BYTES = 40 * 1024 * 1024;
/** Resizing is heavy: a page full of new covers must not smother the server. */
const AT_ONCE = 6;

export class ArtMissing extends Error {}

let busy = 0;
const waiting: (() => void)[] = [];
async function inTurn<T>(work: () => Promise<T>): Promise<T> {
  if (busy >= AT_ONCE) await new Promise<void>((go) => waiting.push(go));
  else busy++;
  try {
    return await work();
  } finally {
    // Hands its place straight to the next one in line.
    const next = waiting.shift();
    if (next) next();
    else busy--;
  }
}

/** One piece of work per picture, however many people ask for it at once. */
const running = new Map<string, Promise<Buffer>>();

function stored(name: string, make: () => Promise<Buffer>): Promise<Buffer> {
  const already = running.get(name);
  if (already) return already;
  const file = path.join(DIR, name);
  const work = (async () => {
    const saved = await readFile(file).catch(() => null);
    if (saved) return saved;
    const made = await make();
    try {
      await mkdir(DIR, { recursive: true });
      // Moved into place whole, so nobody ever reads half a picture.
      const draft = `${file}.${randomUUID()}`;
      await writeFile(draft, made);
      await rename(draft, file);
    } catch (error) {
      console.error("Could not keep a resized cover:", error);
    }
    return made;
  })().finally(() => running.delete(name));
  running.set(name, work);
  return work;
}

async function original(source: string): Promise<Buffer> {
  const res = await fetch(source, {
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  if (res.status === 404) throw new ArtMissing(source);
  if (!res.ok) throw new Error(`Storage answered ${res.status}`);
  if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES)
    throw new Error("Cover is too large");
  return Buffer.from(await res.arrayBuffer());
}

/** A cover from storage as WebP, no wider than `width`. */
export async function resizedArt(
  source: string,
  width: ArtworkWidth,
): Promise<Buffer> {
  const id = createHash("sha256").update(source).digest("hex").slice(0, 40);
  const master = () =>
    stored(`${id}-master`, async () => {
      const data = await original(source);
      return inTurn(() =>
        sharp(data)
          .rotate()
          .resize({ width: MASTER, withoutEnlargement: true })
          .webp({ quality: 88, effort: 2 })
          .toBuffer(),
      );
    });
  return stored(`${id}-${width}`, async () => {
    const data = await master();
    return inTurn(() =>
      sharp(data)
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: 76, effort: 3 })
        .toBuffer(),
    );
  });
}
