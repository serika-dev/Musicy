/**
 * Artwork through Next's image optimizer: resized to the size it's shown at,
 * served as WebP, and cached for a month by the browser and Cloudflare.
 * Backblaze serves the originals (often 1400px+, hundreds of KB) with no
 * cache headers at all, so every card used to re-download the full file.
 *
 * Only our own storage hosts go through it (next.config images.remotePatterns);
 * anything else is returned unchanged.
 */
const OPTIMIZED_HOSTS = new Set(["f003.backblazeb2.com", "s3.eu-central-003.backblazeb2.com"]);

/** Widths Next allows by default (imageSizes + the smaller deviceSizes). */
export type ArtworkWidth = 64 | 96 | 128 | 256 | 384 | 640 | 828 | 1080;

export function artworkUrl(
  src: string | null | undefined,
  width: ArtworkWidth = 384,
  quality = 75,
): string | undefined {
  if (!src) return undefined;
  if (src.startsWith("/_next/image")) return src;
  try {
    if (!OPTIMIZED_HOSTS.has(new URL(src).hostname)) return src;
  } catch {
    return src;
  }
  return `/_next/image?url=${encodeURIComponent(src)}&w=${width}&q=${quality}`;
}
