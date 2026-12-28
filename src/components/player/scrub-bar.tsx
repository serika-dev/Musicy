"use client";

import { type KeyboardEvent, type PointerEvent, useState } from "react";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { cn, formatDuration } from "@/lib/utils";

/**
 * The scrubber of the full player: a slim bar without a thumb that swells under the
 * finger, in a touch area a full 44px tall. It seeks on release, so dragging
 * never makes the music stutter.
 */
export function ScrubBar({ className }: { className?: string }) {
  const { currentTime, duration, seekTo } = useMusicPlayer();
  const [held, setHeld] = useState<number | null>(null);

  const fraction =
    held ?? (duration > 0 ? Math.min(1, currentTime / duration) : 0);
  const elapsed = duration > 0 ? fraction * duration : 0;

  const at = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const target = {
      ArrowLeft: currentTime - 5,
      ArrowDown: currentTime - 5,
      ArrowRight: currentTime + 5,
      ArrowUp: currentTime + 5,
      PageDown: currentTime - 30,
      PageUp: currentTime + 30,
      Home: 0,
      End: duration,
    }[e.key];
    if (target === undefined || duration <= 0) return;
    e.preventDefault();
    seekTo(Math.min(duration, Math.max(0, target)));
  };

  return (
    <div className={className}>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Position in song"
        aria-valuemin={0}
        aria-valuemax={Math.floor(duration) || 0}
        aria-valuenow={Math.floor(elapsed)}
        aria-valuetext={`${formatDuration(elapsed)} of ${formatDuration(duration || 0)}`}
        onKeyDown={onKeyDown}
        onPointerDown={(e) => {
          if (duration <= 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          setHeld(at(e));
        }}
        onPointerMove={(e) => held !== null && setHeld(at(e))}
        onPointerUp={() => {
          if (held !== null) seekTo(held * duration);
          setHeld(null);
        }}
        onPointerCancel={() => setHeld(null)}
        className="group flex h-11 cursor-pointer touch-none items-center outline-none"
      >
        <div
          className={cn(
            "h-[7px] w-full overflow-hidden rounded-full bg-white/20 transition-[height] duration-200 group-focus-visible:ring-2 group-focus-visible:ring-white",
            held !== null && "h-3.5",
          )}
        >
          <div
            className={cn(
              "h-full origin-left bg-[var(--art-accent)]",
              held === null && "transition-transform duration-300 ease-linear",
            )}
            style={{ transform: `scaleX(${fraction})` }}
          />
        </div>
      </div>
      <div
        className="-mt-2 flex justify-between text-xs font-medium tabular-nums text-white/70"
        aria-hidden="true"
      >
        <span>{formatDuration(elapsed)}</span>
        <span>-{formatDuration(Math.max(0, duration - elapsed) || 0)}</span>
      </div>
    </div>
  );
}
