"use client";

import { useEffect, useState } from "react";
import { type ArtPalette, paletteFromPixels } from "@/lib/art-palette";
import { artworkUrl } from "@/lib/image-url";

const SIZE = 64;
const cache = new Map<string, ArtPalette | null>();

async function read(url: string): Promise<ArtPalette | null> {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.decoding = "async";
  // Through our own image route: tiny, cached, and same-origin, so the pixels
  // can be read back whatever the storage host's CORS rules are.
  img.src = artworkUrl(url, 128) ?? url;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, SIZE, SIZE);
  return paletteFromPixels(ctx.getImageData(0, 0, SIZE, SIZE).data, SIZE, SIZE);
}

/**
 * The palette of a cover, or null while it loads and when it can't be read.
 * Callers then keep the normal theme; no colour is ever made up.
 */
export function useArtPalette(
  url: string | null | undefined,
): ArtPalette | null {
  const [state, setState] = useState<{
    url: string;
    palette: ArtPalette | null;
  } | null>(null);

  useEffect(() => {
    if (!url || cache.has(url)) return;
    let cancelled = false;
    read(url)
      .catch(() => null)
      .then((palette) => {
        cache.set(url, palette);
        if (!cancelled) setState({ url, palette });
      });
    return () => {
      cancelled = true;
    };
  }, [url]);

  if (!url) return null;
  return cache.get(url) ?? (state?.url === url ? state.palette : null);
}
