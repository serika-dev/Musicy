"use client";

import { MoreHorizontal, Pause, Play } from "lucide-react";
import { useContextMenu } from "@/components/context-menu/context-menu-provider";
import { ArtistCredits } from "@/components/shared/artist-credits";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { type PlayContext, useCollection } from "@/hooks/useCollection";
import { artworkUrl } from "@/lib/image-url";
import { songDrag } from "@/lib/song-drag";
import { cn } from "@/lib/utils";
import type { Track } from "@/types/track";

/**
 * Songs in columns of three that page sideways: one and a bit across on a
 * phone, two on a tablet, three on a desktop.
 */
export function SongShelf({
  tracks,
  context,
  ranked = false,
}: {
  tracks: Track[];
  context: PlayContext;
  /** Number the songs; only for lists that really are in order. */
  ranked?: boolean;
}) {
  const { currentTrack, isPlaying, togglePlayPause } = useMusicPlayer();
  const { playFrom } = useCollection(tracks, context);
  const { openMenu } = useContextMenu();
  // Whole columns only, when there are enough to fill some.
  const shown =
    tracks.length < 6 ? tracks.length : tracks.length - (tracks.length % 3);

  return (
    <ol
      className={cn(
        "no-scrollbar -mx-4 grid snap-x snap-mandatory scroll-px-4 grid-flow-col gap-x-5 gap-y-0.5 overflow-x-auto px-4 md:-mx-6 md:scroll-px-6 md:px-6 lg:-mx-8 lg:scroll-px-8 lg:px-8",
        "auto-cols-[86%] sm:auto-cols-[calc((100%-1.25rem)/2)] lg:auto-cols-[calc((100%-2.5rem)/3)]",
      )}
      style={{
        gridTemplateRows: `repeat(${Math.min(3, tracks.length)}, auto)`,
      }}
    >
      {tracks.slice(0, shown).map((track, i) => {
        const current = currentTrack?.id === track.id;
        const playing = current && isPlaying;
        const target = { kind: "track", id: track.id, track } as const;
        return (
          <li
            key={track.id}
            {...songDrag(track)}
            onContextMenu={(e) => openMenu(e, target)}
            className="group relative flex h-16 min-w-0 snap-start items-center gap-3 rounded-xl px-2 transition-colors hover:bg-foreground/[0.07]"
          >
            {ranked && (
              <span
                aria-hidden="true"
                className="w-6 shrink-0 text-center text-xl font-black tabular-nums text-primary"
              >
                {i + 1}
              </span>
            )}
            <span className="relative size-12 shrink-0 overflow-hidden rounded-lg bg-foreground/10">
              {/* biome-ignore lint/performance/noImgElement: already the optimizer's URL */}
              <img
                src={artworkUrl(
                  track.coverImageUrl ?? track.album?.coverImageUrl,
                  128,
                )}
                alt=""
                loading="lazy"
                className="h-full w-full object-cover"
              />
              <span
                className={cn(
                  "absolute inset-0 flex items-center justify-center bg-black/50 text-white transition-opacity [&_svg]:size-5 [&_svg]:fill-current",
                  current
                    ? "opacity-100"
                    : "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100",
                )}
              >
                {playing ? <Pause /> : <Play className="ml-0.5" />}
              </span>
            </span>
            {/* Covers the row, so anywhere but the names plays it. */}
            <button
              type="button"
              onClick={() => (current ? togglePlayPause() : playFrom(track))}
              aria-label={`${playing ? "Pause" : "Play"} ${track.title}`}
              className="absolute inset-0 cursor-pointer rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-foreground/70"
            />
            <span className="pointer-events-none relative min-w-0 flex-1">
              <span
                className={cn(
                  "block truncate text-[0.9375rem] font-semibold leading-snug",
                  current && "text-primary",
                )}
              >
                {track.title}
              </span>
              <span className="block truncate text-[0.8125rem] text-muted-foreground [&_a]:pointer-events-auto">
                <ArtistCredits source={track} />
              </span>
            </span>
            <button
              type="button"
              aria-label={`More options for ${track.title}`}
              aria-haspopup="menu"
              onClick={(e) => {
                const box = e.currentTarget.getBoundingClientRect();
                openMenu(
                  {
                    clientX: box.right,
                    clientY: box.bottom,
                    preventDefault: () => e.preventDefault(),
                    stopPropagation: () => e.stopPropagation(),
                  },
                  target,
                );
              }}
              className="relative -mr-1 flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-foreground/70"
            >
              <MoreHorizontal className="size-5" />
            </button>
          </li>
        );
      })}
    </ol>
  );
}
