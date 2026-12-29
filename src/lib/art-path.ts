/**
 * Addresses of resized covers: /art/<width>/<bucket>/<key>.webp
 *
 * They end in ".webp" on purpose. Cloudflare only keeps files whose address
 * looks like a file, and /_next/image doesn't, so every cover used to travel
 * all the way to our server, and was resized again after each deploy.
 *
 * Stored artwork never changes in place (a new upload gets a new key), so what
 * is behind an address is the same forever.
 */
export const ART_WIDTHS = [
  64, 96, 128, 256, 384, 640, 828, 1080, 1200,
] as const;
export type ArtworkWidth = (typeof ART_WIDTHS)[number];

/** Public buckets, as their host and what comes before "<bucket>/<key>". */
const STORES = [
  "https://f003.backblazeb2.com/file/",
  "https://s3.eu-central-003.backblazeb2.com/",
];
const BUCKETS = new Set(["SerikaMusic"]);
const PICTURE = /\.(jpe?g|png|webp|avif)$/i;

function isStoredPicture(tail: string): boolean {
  const [bucket, ...key] = tail.split("/");
  return (
    BUCKETS.has(bucket) &&
    key.length > 0 &&
    PICTURE.test(tail) &&
    // Also when written as %2e, which a URL parser would act on.
    !key.some((part) => /^(\.|%2e){0,2}$/i.test(part)) &&
    !/[?#\\]|%2f|%5c/i.test(tail)
  );
}

/** The resized cover for a picture in our storage, or null for any other address. */
export function artPath(src: string, width: ArtworkWidth): string | null {
  const store = STORES.find((s) => src.startsWith(s));
  if (!store) return null;
  let tail: string;
  try {
    // Normalised, so a key with spaces or kanji gives one address everywhere.
    tail = new URL(src).href.slice(store.length);
  } catch {
    return null;
  }
  return isStoredPicture(tail) ? `/art/${width}/${tail}.webp` : null;
}

/** The reverse, for the server. Null for anything artPath would not have made. */
export function parseArtPath(
  pathname: string,
): { width: ArtworkWidth; source: string } | null {
  const match = /^\/art\/(\d+)\/(.+)\.webp$/.exec(pathname);
  if (!match) return null;
  const width = ART_WIDTHS.find((w) => String(w) === match[1]);
  return width && isStoredPicture(match[2])
    ? { width, source: STORES[0] + match[2] }
    : null;
}
