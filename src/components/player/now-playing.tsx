"use client";

import * as VisuallyHidden from "@radix-ui/react-visually-hidden";
import Image from "next/image";
import { creditsText } from "@/components/shared/artist-credits";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { useIsDesktop } from "@/hooks/useIsDesktop";
import { DesktopNowPlaying } from "./desktop-now-playing";
import { PhoneNowPlaying } from "./phone-now-playing";
import { getTrackArtwork } from "./player-utils";
import { artworkUrl } from "@/lib/image-url";

interface NowPlayingProps {
  isOpen: boolean;
  onClose: () => void;
}

export function NowPlaying({ isOpen, onClose }: NowPlayingProps) {
  const { currentTrack, playbackContext, queue, currentIndex, playTrack } =
    useMusicPlayer();
  const desktop = useIsDesktop();

  if (!currentTrack || !isOpen) return null;

  const contextLabel =
    playbackContext?.type === "album"
      ? "album"
      : playbackContext?.type === "playlist"
        ? "playlist"
        : playbackContext?.type === "daily-mix"
          ? "mix"
          : playbackContext?.type === "podcast"
            ? "podcast"
            : null;
  const upNext = queue.slice(currentIndex + 1, currentIndex + 41);

  const queueList = (
    <div className="space-y-1">
      {upNext.length === 0 && (
        <p className="px-2 py-8 text-sm text-white/60">
          Nothing queued after this.
        </p>
      )}
      {upNext.map((t) => {
        const art = getTrackArtwork(t);
        return (
          <button
            key={`${t.id}-${queue.indexOf(t)}`}
            type="button"
            onClick={() =>
              playTrack(
                t,
                queue,
                playbackContext?.type
                  ? (playbackContext as Parameters<typeof playTrack>[2])
                  : undefined,
              )
            }
            className="flex w-full items-center gap-3 rounded-md p-2 text-left transition-colors hover:bg-white/10"
          >
            <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded bg-white/10">
              {art && (
                <Image
                  src={artworkUrl(art, 96) ?? art}
                  alt=""
                  fill
                  unoptimized
                  sizes="44px"
                  className="object-cover"
                />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.9375rem] text-white">
                {t.title}
              </span>
              <span className="block truncate text-[0.8125rem] text-white/60">
                {creditsText(t) || t.artist.name}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent
        className="h-full max-h-full w-full max-w-full rounded-none border-0 bg-transparent p-0 sm:rounded-none [&>button.absolute]:hidden"
        forceMount
      >
        <DialogTitle asChild>
          <VisuallyHidden.Root>
            {currentTrack.title} -{" "}
            {creditsText(currentTrack) || currentTrack.artist.name}
          </VisuallyHidden.Root>
        </DialogTitle>
        <DialogDescription asChild>
          <VisuallyHidden.Root>
            Full screen player with playback controls and lyrics.
          </VisuallyHidden.Root>
        </DialogDescription>

        {desktop ? (
          <DesktopNowPlaying
            onClose={onClose}
            contextLabel={contextLabel}
            queueList={queueList}
          />
        ) : (
          <PhoneNowPlaying
            onClose={onClose}
            contextLabel={contextLabel}
            queueList={queueList}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
