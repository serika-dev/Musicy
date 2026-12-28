"use client";

import Link from "next/link";
import { useArtPalette } from "@/hooks/useArtPalette";
import { type Genre, genreHref } from "@/hooks/useGenres";
import { paletteVars } from "@/lib/art-palette";
import { type ArtworkWidth, artworkUrl } from "@/lib/image-url";
import { cn } from "@/lib/utils";

/**
 * A category: one of its covers, melting into that cover's own colour under the
 * name. Fills whatever cell it is put in; `large` is for a leading tile.
 */
export function GenreTile({
  genre,
  large = false,
  className,
}: {
  genre: Genre;
  large?: boolean;
  className?: string;
}) {
  const cover = genre.covers?.[0];
  const palette = useArtPalette(cover);
  const width: ArtworkWidth = large ? 828 : 384;
  return (
    <Link
      href={genreHref(genre.name)}
      style={palette ? paletteVars(palette) : undefined}
      className={cn(
        "springy group relative isolate flex flex-col justify-end overflow-hidden rounded-[1.375rem] bg-[var(--art-bg,var(--muted))] text-white outline-none focus-visible:ring-2 focus-visible:ring-white",
        large ? "aspect-[2/1] p-5 sm:aspect-auto" : "aspect-[4/3] p-3.5 sm:p-4",
        className,
      )}
    >
      {cover && (
        // biome-ignore lint/performance/noImgElement: already the optimizer's URL
        <img
          src={artworkUrl(cover, width)}
          alt=""
          loading={large ? "eager" : "lazy"}
          decoding="async"
          className="absolute inset-0 -z-10 h-full w-full object-cover object-[50%_30%] transition-transform duration-500 ease-out group-hover:scale-105 motion-reduce:transition-none"
        />
      )}
      <span
        aria-hidden="true"
        className="absolute inset-0 -z-10 [--shade:color-mix(in_srgb,var(--art-bg,#17131f)_70%,#000)] bg-[linear-gradient(180deg,transparent_12%,color-mix(in_srgb,var(--shade)_82%,transparent)_58%,var(--shade))]"
      />
      <span
        className={cn(
          "line-clamp-2 break-words font-extrabold leading-[1.1] tracking-tight",
          large ? "text-3xl lg:text-4xl" : "text-lg sm:text-xl",
        )}
      >
        {genre.name}
      </span>
      <span className="mt-0.5 text-xs font-medium text-white/75 sm:text-[0.8125rem]">
        {genre.count.toLocaleString()} {genre.count === 1 ? "song" : "songs"}
      </span>
    </Link>
  );
}
