"use client";

import { Maximize2, Music2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { type CSSProperties, useState } from "react";
import { useContextMenu } from "@/components/context-menu/context-menu-provider";
import { DownloadButton } from "@/components/download-button";
import { ArtistCredits } from "@/components/shared/artist-credits";
import { LikeButton } from "@/components/shared/like-button";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { useArtPalette } from "@/hooks/useArtPalette";
import { DEFAULT_PALETTE, paletteVars } from "@/lib/art-palette";
import { artworkUrl } from "@/lib/image-url";
import { AdPlayerBar } from "./ad-player-bar";
import { DeviceSwitcher } from "./device-switcher";
import { MiniPlayer } from "./mini-player";
import { NowPlaying } from "./now-playing";
import { PlayerControls } from "./player-controls";
import { getTrackArtwork } from "./player-utils";
import { QualityBadge } from "./quality-badge";
import { SeekBar } from "./seek-bar";
import { SingMic } from "./sing-control";
import { VolumeControl } from "./volume-control";

export function PlayerBar() {
  const { currentTrack, isPlaying, togglePlayPause, adBreak, openAd } =
    useMusicPlayer();
  const [fullscreen, setFullscreen] = useState(false);
  const { openMenu } = useContextMenu();
  const artwork = getTrackArtwork(currentTrack);
  // The bar belongs to the song, also on a page dressed in another cover.
  const palette = useArtPalette(artwork) ?? DEFAULT_PALETTE;

  // A free-tier ad between songs takes over the player until it ends.
  if (adBreak)
    return (
      <AdPlayerBar
        ad={adBreak}
        isPlaying={isPlaying}
        onToggle={togglePlayPause}
        onOpen={openAd}
      />
    );

  if (!currentTrack) return null;

  const cover = (sizes: string) =>
    artwork ? (
      <Image
        src={artworkUrl(artwork, 128) ?? artwork}
        alt=""
        fill
        unoptimized
        sizes={sizes}
        className="object-cover"
      />
    ) : (
      <span className="flex h-full w-full items-center justify-center bg-secondary">
        <Music2 className="h-4 w-4 text-muted-foreground" />
      </span>
    );

  return (
    <>
      <MiniPlayer onOpen={() => setFullscreen(true)} />

      {/* ---------------- Desktop: docked player ---------------- */}
      <footer
        aria-label="Player"
        data-player-dock=""
        data-art=""
        style={paletteVars(palette) as CSSProperties}
        className="dock-in art-colors art-scope glass-dock mx-2 my-2 hidden h-[var(--player-dock-h)] shrink-0 items-center gap-4 rounded-xl px-4 lg:flex"
      >
        {/* Now playing */}
        <section
          aria-label="Now playing"
          className="flex w-[30%] min-w-[11rem] items-center gap-3.5"
          onContextMenu={(e) =>
            openMenu(
              e,
              currentTrack.podcast
                ? { kind: "podcast", id: currentTrack.podcast.id }
                : { kind: "track", id: currentTrack.id, track: currentTrack },
            )
          }
        >
          <button
            type="button"
            onClick={() => setFullscreen(true)}
            aria-label="Open full screen player"
            data-dock-cover=""
            className="springy group relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-secondary shadow-lg shadow-black/40"
          >
            <span key={currentTrack.id} className="song-in absolute inset-0">
              {cover("56px")}
            </span>
            <span className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition-opacity group-hover:opacity-100">
              <Maximize2 className="h-4 w-4 text-white" />
            </span>
          </button>
          <div key={currentTrack.id} className="song-in min-w-0">
            <Link
              href={
                currentTrack.podcast
                  ? `/podcasts/${currentTrack.podcast.id}`
                  : `/tracks/${currentTrack.id}`
              }
              className="block truncate text-sm font-medium hover:underline"
            >
              {currentTrack.title}
            </Link>
            {currentTrack.podcast ? (
              <Link
                href={`/podcasts/${currentTrack.podcast.id}`}
                className="block truncate text-xs text-muted-foreground hover:text-foreground hover:underline"
              >
                {currentTrack.artist.name}
              </Link>
            ) : (
              <ArtistCredits
                source={currentTrack}
                className="block truncate text-xs text-muted-foreground"
              />
            )}
          </div>
          {!currentTrack.podcast && (
            <LikeButton trackId={currentTrack.id} className="shrink-0" />
          )}
        </section>

        {/* Transport */}
        <div className="flex max-w-[45rem] flex-1 flex-col items-center gap-1">
          <PlayerControls size="sm" />
          <SeekBar showTimes inline className="w-full" />
        </div>

        {/* Extras */}
        <div className="flex w-[30%] min-w-[11rem] items-center justify-end gap-1">
          <QualityBadge className="mr-1 hidden xl:flex" />
          <SingMic look="bar" className="size-8" />
          <DeviceSwitcher />
          <DownloadButton
            track={currentTrack}
            className="h-8 w-8 text-muted-foreground hover:bg-transparent hover:text-foreground [&_svg]:!size-4"
          />
          <VolumeControl className="ml-1" />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setFullscreen(true)}
                aria-label="Full screen"
                className="text-muted-foreground hover:bg-transparent hover:text-foreground"
              >
                <Maximize2 className="h-4 w-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Full screen</TooltipContent>
          </Tooltip>
        </div>
      </footer>

      <NowPlaying isOpen={fullscreen} onClose={() => setFullscreen(false)} />
    </>
  );
}
