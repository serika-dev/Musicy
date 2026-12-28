"use client";

import { Pause, Play } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { MeltingArtwork, WideArtwork } from "@/components/art-page";
import { GlassButton } from "@/components/glass-button";
import { ArtistCredits } from "@/components/shared/artist-credits";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { usePlayAlbum, usePrefetchAlbum } from "@/hooks/usePlayAlbum";
import { albumLabel } from "@/lib/album-label";
import type { Feature } from "@/lib/home-features";
import { artworkUrl } from "@/lib/image-url";
import { cn } from "@/lib/utils";

const BLEED = "-mx-4 -mt-4 md:-mx-6 md:-mt-6 lg:-mx-8";
/** Shorter than an album page's cover, so the tiles below stay in sight. */
const COVER = "h-[min(100vw,42dvh)]";
const SPACE = "pt-[calc(min(100vw,42dvh)-5rem)]";
const WIDE = "lg:min-h-[clamp(20rem,44dvh,28rem)]";

/** One record at the top of home. The whole page wears its colours. */
export function HomeHero({
  features,
  index,
  onSelect,
}: {
  features: Feature[];
  index: number;
  onSelect: (index: number) => void;
}) {
  const { currentTrack, isPlaying } = useMusicPlayer();
  const playAlbum = usePlayAlbum();
  const prefetch = usePrefetchAlbum();
  const { album, reason } = features[index];

  useEffect(() => {
    prefetch(album.id);
  }, [prefetch, album.id]);

  const playing =
    isPlaying && !currentTrack?.podcast && currentTrack?.album?.id === album.id;
  const long = album.title.length > 22;

  return (
    <section aria-label="Featured" className={cn("relative", BLEED)}>
      <MeltingArtwork
        key={`phone-${album.id}`}
        src={album.coverImageUrl}
        parallax
        className={cn(
          "absolute inset-x-0 top-0 animate-fade-in lg:hidden",
          COVER,
        )}
      />
      <div key={album.id} className="absolute inset-0 animate-fade-in">
        <WideArtwork src={album.coverImageUrl} />
      </div>

      <div
        className={cn(
          "relative px-4 md:px-6 lg:flex lg:flex-col lg:justify-end lg:px-8 lg:pb-2 lg:pt-16",
          SPACE,
          WIDE,
        )}
      >
        {/* Room for two lines, so switching records never moves the page. */}
        <div className="flex h-[5.9rem] flex-col justify-end lg:h-[clamp(6.5rem,9.8vw,11rem)] lg:max-w-[min(62%,54rem)]">
          <p className="text-[0.8125rem] font-semibold text-[var(--art-soft)] lg:text-sm">
            {reason}
          </p>
          <h2
            className={cn(
              "text-art line-clamp-2 w-fit max-w-full shrink-0 break-words pb-1 font-black leading-[1.08] tracking-tight",
              long
                ? "text-[1.75rem] lg:text-[clamp(2.25rem,3.6vw,4rem)]"
                : "text-[2.125rem] lg:text-[clamp(2.75rem,5vw,5.5rem)]",
            )}
          >
            {album.title}
          </h2>
        </div>
        <p className="truncate text-[0.9375rem] text-white/85 lg:max-w-[60%] lg:text-base">
          <ArtistCredits
            source={album}
            className="font-semibold text-[var(--art-accent)]"
          />
          <span>
            {" · "}
            {albumLabel(album.albumType)}
            {album._count.tracks > 1 && `, ${album._count.tracks} songs`}
          </span>
        </p>

        <div className="mt-3.5 flex items-center gap-2.5 lg:mt-5 lg:gap-3">
          <GlassButton
            filled
            onClick={() => playAlbum(album.id)}
            aria-label={playing ? "Pause" : `Play ${album.title}`}
            className="w-auto gap-2 px-6 text-[0.9375rem] font-bold [&_svg]:size-5"
          >
            {playing ? (
              <Pause className="fill-current" />
            ) : (
              <Play className="fill-current" />
            )}
            {playing ? "Pause" : "Play"}
          </GlassButton>
          <Link
            href={`/albums/${album.id}`}
            aria-label={`Open ${album.title}`}
            className="glass-control springy flex h-12 items-center rounded-full px-6 text-[0.9375rem] font-bold text-[var(--art-accent)] outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            Open
          </Link>

          {features.length > 1 && (
            // biome-ignore lint/a11y/useSemanticElements: a fieldset brings its own layout quirks
            <div
              role="group"
              aria-label="Choose a featured record"
              className="ml-auto flex items-center lg:gap-2.5"
            >
              {features.map(({ album: a }, i) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => onSelect(i)}
                  aria-label={`Show ${a.title}`}
                  aria-current={i === index}
                  title={a.title}
                  className={cn(
                    "group/pick flex h-11 w-6 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white",
                    "lg:size-14 lg:overflow-hidden lg:rounded-xl lg:transition-[opacity,transform] lg:duration-300",
                    i === index
                      ? "lg:ring-2 lg:ring-[var(--art-accent)]"
                      : "lg:opacity-55 lg:hover:opacity-100",
                  )}
                >
                  <span
                    className={cn(
                      "h-2 rounded-full transition-all duration-300 lg:hidden",
                      i === index
                        ? "w-4 bg-[var(--art-accent)]"
                        : "w-2 bg-white/40",
                    )}
                  />
                  {/* biome-ignore lint/performance/noImgElement: already the optimizer's URL */}
                  <img
                    src={artworkUrl(a.coverImageUrl, 128)}
                    alt=""
                    loading="lazy"
                    className="hidden h-full w-full object-cover lg:block"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/** Exactly the space the hero takes, while the feed is on its way. */
export function HomeHeroSkeleton() {
  return (
    <div className={cn("relative animate-pulse", BLEED)}>
      <div
        className={cn(
          "melt absolute inset-x-0 top-0 bg-foreground/[0.07] lg:h-full",
          COVER,
        )}
      />
      <div
        className={cn(
          "relative px-4 md:px-6 lg:flex lg:flex-col lg:justify-end lg:px-8 lg:pb-2 lg:pt-16",
          SPACE,
          WIDE,
        )}
      >
        <div className="flex h-[5.9rem] items-end lg:h-[clamp(6.5rem,9.8vw,11rem)]">
          <div className="mb-2 h-9 w-2/3 rounded-xl bg-foreground/10 lg:h-14 lg:w-1/3" />
        </div>
        <div className="h-[1.4rem] w-1/2 rounded bg-foreground/[0.07] lg:h-6 lg:w-1/5" />
        <div className="mt-3.5 flex gap-2.5 lg:mt-5">
          <div className="h-12 w-[6.6rem] rounded-full bg-foreground/10" />
          <div className="h-12 w-[5.6rem] rounded-full bg-foreground/[0.07]" />
        </div>
      </div>
    </div>
  );
}
