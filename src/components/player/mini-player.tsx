"use client";

import { FastForward, Music2, Pause, Play } from "lucide-react";
import Image from "next/image";
import { type PointerEvent, useRef, useState } from "react";
import { creditsText } from "@/components/shared/artist-credits";
import { LikeButton } from "@/components/shared/like-button";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { getTrackArtwork } from "./player-utils";

/** How far a drag has to travel before it counts as a gesture. */
const SWIPE = 40;

/**
 * Phones and tablets: the floating now-playing capsule. It fills with colour as
 * the song plays. Sideways changes track, upwards opens the full player.
 */
export function MiniPlayer({ onOpen }: { onOpen: () => void }) {
  const {
    currentTrack,
    isPlaying,
    togglePlayPause,
    nextTrack,
    previousTrack,
    currentTime,
    duration,
    queue,
    currentIndex,
  } = useMusicPlayer();
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const [shift, setShift] = useState(0);
  if (!currentTrack) return null;

  const artwork = getTrackArtwork(currentTrack);
  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  const hasNext = currentIndex < queue.length - 1;

  const onPointerMove = (e: PointerEvent) => {
    // A third of the distance: enough to show the gesture landed.
    if (start.current) setShift((e.clientX - start.current.x) / 3);
  };
  const onPointerEnd = (e: PointerEvent) => {
    if (!start.current) return;
    const dx = e.clientX - start.current.x;
    const dy = e.clientY - start.current.y;
    start.current = null;
    setShift(0);
    swiped.current = Math.max(Math.abs(dx), Math.abs(dy)) > 10;
    if (e.type === "pointercancel") return;
    if (Math.abs(dy) > Math.abs(dx)) {
      if (dy < -SWIPE) onOpen();
    } else if (dx < -SWIPE) nextTrack();
    else if (dx > SWIPE) previousTrack();
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[var(--chrome-bottom)] z-40 mx-auto max-w-[35rem] px-4 lg:hidden">
      <div
        className="glass-control pointer-events-auto flex h-[var(--player-bar-h)] items-center overflow-hidden rounded-full pl-5 pr-2"
        style={{
          transform: shift ? `translateX(${shift}px)` : undefined,
          transition: shift
            ? "none"
            : "transform 0.35s cubic-bezier(0.34, 1.4, 0.64, 1)",
        }}
      >
        <span
          aria-hidden="true"
          className="absolute inset-0 origin-left bg-[var(--art-accent)] opacity-[0.14] transition-transform duration-300 ease-linear"
          style={{ transform: `scaleX(${progress})` }}
        />
        <button
          type="button"
          aria-label={`Open player: ${currentTrack.title}`}
          onClick={() => {
            if (!swiped.current) onOpen();
            swiped.current = false;
          }}
          onPointerDown={(e) => {
            swiped.current = false;
            start.current = { x: e.clientX, y: e.clientY };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          className="relative flex h-full min-w-0 flex-1 touch-none items-center gap-3 rounded-full text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white"
        >
          <span className="relative size-[2.875rem] shrink-0 overflow-hidden rounded-[0.5625rem] bg-black/25">
            {artwork ? (
              <Image
                src={artwork}
                alt=""
                fill
                sizes="46px"
                className="object-cover"
              />
            ) : (
              <Music2 className="m-auto h-full w-5 text-white/60" />
            )}
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[0.9375rem] font-semibold leading-tight text-[var(--art-accent)]">
              {currentTrack.title}
            </span>
            <span className="mt-0.5 block truncate text-[0.8125rem] leading-tight text-white/75">
              {creditsText(currentTrack) || currentTrack.artist.name}
            </span>
          </span>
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
