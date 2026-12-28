"use client";

import { Pause, Play } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";
import { GlassButton } from "@/components/glass-button";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { useArtPalette } from "@/hooks/useArtPalette";
import { useCollection } from "@/hooks/useCollection";
import type { DailyMix } from "@/hooks/useDailyMixes";
import { paletteVars } from "@/lib/art-palette";
import { artworkUrl } from "@/lib/image-url";

/** A daily mix: a big cover in its own colours, playable without opening it. */
export function MixCard({ mix }: { mix: DailyMix }) {
  const palette = useArtPalette(mix.coverImageUrl);
  const { playbackContext, playTrack } = useMusicPlayer();
  const context = {
    type: "daily-mix",
    id: mix.id,
    name: mix.name,
  } as const;
  const { playing, play } = useCollection(mix.tracks, context);
  // Mixes share songs, so being on one of them isn't enough to say "playing".
  const here =
    playbackContext?.type === "daily-mix" && playbackContext.name === mix.name;
  const start = () => {
    if (here) play();
    else if (mix.tracks[0]) playTrack(mix.tracks[0], mix.tracks, context);
  };

  return (
    <div
      style={palette ? (paletteVars(palette) as CSSProperties) : undefined}
      className="group relative isolate aspect-[4/5] overflow-hidden rounded-[1.75rem] bg-[var(--art-bg)]"
    >
      {mix.coverImageUrl && (
        // biome-ignore lint/performance/noImgElement: already the optimizer's URL
        <img
          src={artworkUrl(mix.coverImageUrl, 640)}
          alt=""
          loading="lazy"
          decoding="async"
          className="absolute inset-x-0 top-0 -z-10 aspect-square w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
        />
      )}
      <span
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,transparent_38%,color-mix(in_srgb,var(--art-bg)_80%,transparent)_64%,var(--art-bg)_80%)]"
      />
      <Link
        href={`/daily-mixes/${mix.id}`}
        aria-label={`Open ${mix.name}`}
        className="absolute inset-0 rounded-[1.75rem] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end gap-3 p-4 lg:p-5">
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 text-2xl font-black leading-[1.05] tracking-tight text-white">
            {mix.name}
          </h3>
          <p className="mt-1 line-clamp-2 text-[0.8125rem] leading-snug text-white/80">
            {mix.description}
          </p>
        </div>
        {mix.tracks.length > 0 && (
          <GlassButton
            filled
            onClick={start}
            aria-label={here && playing ? "Pause" : `Play ${mix.name}`}
            className="pointer-events-auto"
          >
            {here && playing ? (
              <Pause className="fill-current" />
            ) : (
              <Play className="ml-0.5 fill-current" />
            )}
          </GlassButton>
        )}
      </div>
    </div>
  );
}
