import { type ArtworkWidth, artPath } from "@/lib/art-path";

export type { ArtworkWidth };

/** The hosts in next.config's images.remotePatterns. */
const OTHER_BUCKETS =
  /^https:\/\/(f003\.backblazeb2\.com|s3\.eu-central-003\.backblazeb2\.com)\/.+\.(jpe?g|png|webp|avif)$/i;

/**
 * A cover at the size it is shown, from an address Cloudflare keeps close to
 * the listener. Backblaze serves the originals: up to several megabytes, with
 * no cache headers at all.
 *
 * Anything that isn't in our own storage is returned unchanged.
 */
export function artworkUrl(
  src: string | null | undefined,
  width: ArtworkWidth = 384,
): string | undefined {
  if (!src) return undefined;
  const stored = artPath(src, width);
  if (stored) return stored;
  // Someone else's bucket: Next's own resizer may still read it.
  return OTHER_BUCKETS.test(src)
    ? `/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=75`
    : src;
}
