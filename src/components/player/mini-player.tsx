"use client";

import { FastForward, Music2, Pause, Play } from "lucide-react";
import { creditsText } from "@/components/shared/artist-credits";
import { LikeButton } from "@/components/shared/like-button";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { artworkUrl } from "@/lib/image-url";
import type { Track } from "@/types/track";
import { getTrackArtwork } from "./player-utils";
import { DeckLayer, useTrackDeck } from "./track-deck";

/**
 * Phones and tablets: the floating now-playing capsule. It fills with colour as
 * the song plays. The song inside slides with a swipe; upwards opens the player.
 */
export function MiniPlayer({ onOpen }: { onOpen: () => void }) {
  const {
    currentTrack,
    isPlaying,
    togglePlayPause,
    nextTrack,
    currentTime,
    duration,
    queue,
    currentIndex,
  } = useMusicPlayer();
  const { cards, layer, gestures } = useTrackDeck({
    accepts: (upwards) => upwards,
    move: () => {},
    end: (pixels, speed) => {
      if (pixels < -40 || speed < -500) onOpen();
    },
  });
  if (!currentTrack) return null;

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  const hasNext = currentIndex < queue.length - 1;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[var(--chrome-bottom)] z-40 mx-auto max-w-[35rem] px-4 lg:hidden">
      <div
        className="glass-control pointer-events-auto flex h-[var(--player-bar-h)] touch-none items-center overflow-hidden rounded-full pr-2"
        {...gestures}
      >
        <span
          aria-hidden="true"
          className="absolute inset-0 origin-left bg-[var(--art-accent)] opacity-[0.14] transition-transform duration-300 ease-linear"
          style={{ transform: `scaleX(${progress})` }}
        />
        <button
          type="button"
          aria-label={`Open player: ${currentTrack.title}`}
          onClick={onOpen}
          className="relative h-full min-w-0 flex-1 overflow-hidden rounded-full text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
        >
          <DeckLayer
            deck={{ cards, layer }}
            look="fade"
            className="absolute inset-0"
          >
            {(card) => <Song track={card.track} />}
          </DeckLayer>
        </button>
        {!currentTrack.podcast && (
          // The narrowest phones keep the room for the title; liking is one tap
          // away in the full player.
          <LikeButton
            trackId={currentTrack.id}
            tone="onDark"
            size="md"
            className="relative hidden size-11 rounded-full min-[24rem]:inline-flex"
          />
        )}
        <button
          type="button"
          onClick={togglePlayPause}
          aria-label={isPlaying ? "Pause" : "Play"}
          className="springy relative flex size-11 shrink-0 items-center justify-center rounded-full text-[var(--art-accent)] outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          {isPlaying ? (
            <Pause className="size-7 fill-current" />
          ) : (
            <Play className="size-7 fill-current" />
          )}
        </button>
        <button
          type="button"
          onClick={nextTrack}
          disabled={!hasNext}
          aria-label="Next track"
          className="springy relative flex size-11 shrink-0 items-center justify-center rounded-full text-[var(--art-accent)] outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-35"
        >
          <FastForward className="size-7 fill-current" />
        </button>
      </div>
    </div>
  );
}

function Song({ track }: { track: Track }) {
  const artwork = getTrackArtwork(track);
  return (
    <span className="flex h-full items-center gap-3 pl-5">
      <span className="relative size-[2.875rem] shrink-0 overflow-hidden rounded-[0.5625rem] bg-black/25">
        {artwork ? (
          // biome-ignore lint/performance/noImgElement: already sized by the server
          <img
            src={artworkUrl(artwork, 128)}
            alt=""
            draggable={false}
            className="h-full w-full object-cover"
          />
        ) : (
          <Music2 className="m-auto h-full w-5 text-white/60" />
        )}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[0.9375rem] font-semibold leading-tight text-[var(--art-accent)]">
          {track.title}
        </span>
        <span className="mt-0.5 block truncate text-[0.8125rem] leading-tight text-white/75">
          {creditsText(track) || track.artist.name}
        </span>
      </span>
    </span>
  );
}
