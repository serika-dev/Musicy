"use client";

import {
  FastForward,
  type LucideIcon,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Rewind,
  Shuffle,
} from "lucide-react";
import { GlassButton } from "@/components/glass-button";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { cn } from "@/lib/utils";

export function SkipButton({
  direction,
  small = false,
}: {
  direction: "previous" | "next";
  small?: boolean;
}) {
  const { previousTrack, nextTrack } = useMusicPlayer();
  const Icon = direction === "next" ? FastForward : Rewind;
  return (
    <button
      type="button"
      onClick={direction === "next" ? nextTrack : previousTrack}
      aria-label={direction === "next" ? "Next track" : "Previous track"}
      className={cn(
        "springy flex shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white",
        small ? "size-11 [&_svg]:size-6" : "size-14 [&_svg]:size-9",
      )}
    >
      <Icon className="fill-current" />
    </button>
  );
}

/** Shuffle, previous, play, next and repeat in the full player. */
export function Transport() {
  const {
    isPlaying,
    togglePlayPause,
    toggleShuffle,
    toggleRepeat,
    isShuffle,
    isRepeat,
    repeatMode,
  } = useMusicPlayer();
  return (
    <div className="flex shrink-0 items-center justify-between pb-4 pt-1 [@media(max-height:640px)]:pb-2">
      <ModeButton
        label="Shuffle"
        icon={Shuffle}
        active={isShuffle}
        onClick={toggleShuffle}
      />
      <SkipButton direction="previous" />
      <GlassButton
        filled
        onClick={togglePlayPause}
        aria-label={isPlaying ? "Pause" : "Play"}
        className="size-[4.75rem] [&_svg]:size-10 [@media(max-height:640px)]:size-16"
      >
        {isPlaying ? (
          <Pause className="fill-current" />
        ) : (
          <Play className="ml-1 fill-current" />
        )}
      </GlassButton>
      <SkipButton direction="next" />
      <ModeButton
        label={
          !isRepeat
            ? "Repeat"
            : repeatMode === "track"
              ? "Repeating this song"
              : "Repeating the queue"
        }
        icon={repeatMode === "track" ? Repeat1 : Repeat}
        active={isRepeat}
        onClick={toggleRepeat}
      />
    </div>
  );
}

/** Shuffle and repeat: a dot under the icon says "on" without relying on colour. */
function ModeButton({
  label,
  icon: Icon,
  active,
  onClick,
}: {
  label: string;
  icon: LucideIcon;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      className={cn(
        "springy relative flex size-11 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white",
        active ? "text-[var(--art-accent)]" : "text-white/70",
      )}
    >
      <Icon className="size-[1.375rem]" />
      {active && (
        <span className="absolute bottom-0.5 size-1 rounded-full bg-current" />
      )}
    </button>
  );
}
