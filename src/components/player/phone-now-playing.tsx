"use client";

import {
  ChevronDown,
  ListMusic,
  type LucideIcon,
  MessageSquareQuote,
  Pause,
  Play,
} from "lucide-react";
import Link from "next/link";
import {
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  useRef,
  useState,
} from "react";
import { MeltingArtwork } from "@/components/art-page";
import { DownloadButton } from "@/components/download-button";
import { GlassButton } from "@/components/glass-button";
import { ArtistCredits, creditsText } from "@/components/shared/artist-credits";
import { LikeButton } from "@/components/shared/like-button";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { useArtPalette } from "@/hooks/useArtPalette";
import { useHasLyrics } from "@/hooks/useHasLyrics";
import { DEFAULT_PALETTE, paletteVars } from "@/lib/art-palette";
import { artworkUrl } from "@/lib/image-url";
import { cn } from "@/lib/utils";
import { DeviceSwitcher } from "./device-switcher";
import { dockItem, getTrackArtwork } from "./player-utils";
import { QualityBadge } from "./quality-badge";
import { ScrubBar } from "./scrub-bar";
import { SingButton, SingCapsule } from "./sing-control";
import { SkipButton, Transport } from "./transport";
import { WordLyrics } from "./word-lyrics";

type View = "cover" | "lyrics" | "queue";
const SWIPE = 60;

/** The full player on phones and tablets, dressed in the song's cover. */
export function PhoneNowPlaying({
  onClose,
  contextLabel,
  queueList,
}: {
  onClose: () => void;
  contextLabel: string | null;
  queueList: ReactNode;
}) {
  const player = useMusicPlayer();
  const {
    currentTrack,
    playbackContext,
    isActiveDevice,
    activeDeviceId,
    devices,
  } = player;
  const [view, setView] = useState<View>("cover");
  const hasLyrics = useHasLyrics(currentTrack?.id);
  const artwork = getTrackArtwork(currentTrack);
  const palette = useArtPalette(artwork) ?? DEFAULT_PALETTE;
  const drag = useRef<{ x: number; y: number } | null>(null);
  const [shift, setShift] = useState(0);
  if (!currentTrack) return null;

  // A song without lyrics falls back to its cover, and the next one with
  // lyrics picks up where the listener was.
  const shown: View = view === "lyrics" && !hasLyrics ? "cover" : view;
  const toggle = (next: View) => setView((v) => (v === next ? "cover" : next));
  const remote = !isActiveDevice && !!activeDeviceId;
  const remoteName = devices.find((d) => d.id === activeDeviceId)?.name;

  const onPointerEnd = (e: PointerEvent) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.x;
    const dy = e.clientY - drag.current.y;
    drag.current = null;
    setShift(0);
    if (e.type === "pointercancel") return;
    if (Math.abs(dy) > Math.abs(dx)) {
      if (dy > SWIPE) onClose();
    } else if (dx < -SWIPE) player.nextTrack();
    else if (dx > SWIPE) player.previousTrack();
  };

  const from = remote
    ? `Playing on ${remoteName ?? "another device"}`
    : contextLabel && playbackContext?.name
      ? `From ${contextLabel} · ${playbackContext.name}`
      : null;

  const dock = (
    <div className="glass-control flex h-[3.75rem] shrink-0 items-stretch rounded-full px-2">
      <DockButton
        label="Lyrics"
        icon={MessageSquareQuote}
        active={shown === "lyrics"}
        disabled={!hasLyrics}
        onClick={() => toggle("lyrics")}
      />
      <SingButton variant="dock" />
      <DeviceSwitcher variant="dock" />
      <DockButton
        label="Queue"
        icon={ListMusic}
        active={shown === "queue"}
        onClick={() => toggle("queue")}
      />
    </div>
  );

  return (
    <div
      className="art-colors relative h-full w-full overflow-hidden bg-[linear-gradient(180deg,var(--art-bg),var(--art-bg-deep))] text-white"
      style={paletteVars(palette) as CSSProperties}
    >
      {shown === "cover" ? (
        <div className="relative ml-auto flex h-full flex-col px-5 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-[max(env(safe-area-inset-top),0.75rem)] [@media(max-height:520px)]:static [@media(max-height:520px)]:w-1/2">
          <div className="relative z-10 flex shrink-0 items-center gap-3">
            <GlassButton
              aria-label="Close player"
              onClick={onClose}
              className="size-11 text-white"
            >
              <ChevronDown />
            </GlassButton>
            <p className="min-w-0 flex-1 truncate text-center text-[0.8125rem] font-semibold [text-shadow:0_1px_8px_rgb(0_0_0/0.7)]">
              {from}
            </p>
            <span className="size-11" aria-hidden="true" />
          </div>

          {/* The gesture area. The cover hangs in it, from the top of the
                screen to 5.75rem below: wherever the controls start, the title
                sits on the dissolve. On long phones the cover stops at half as
                tall again as it is wide, and the controls spread out instead. */}
          <div
            className="relative min-h-0 shrink basis-[calc(150vw-9.25rem-max(env(safe-area-inset-top),0.75rem))] touch-none [@media(max-height:520px)]:static [@media(max-height:520px)]:grow"
            onPointerDown={(e) => {
              drag.current = { x: e.clientX, y: e.clientY };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (drag.current) setShift((e.clientX - drag.current.x) / 2.5);
            }}
            onPointerUp={onPointerEnd}
            onPointerCancel={onPointerEnd}
          >
            <div
              className="absolute -inset-x-5 -bottom-[5.75rem] top-[calc(-2.75rem-max(env(safe-area-inset-top),0.75rem))] [@media(max-height:520px)]:inset-y-0 [@media(max-height:520px)]:left-0 [@media(max-height:520px)]:right-1/2"
              style={{
                transform: shift ? `translateX(${shift}px)` : undefined,
                transition: shift
                  ? "none"
                  : "transform 0.35s cubic-bezier(0.34, 1.4, 0.64, 1)",
              }}
            >
              <MeltingArtwork
                src={artwork}
                className="melt-turns absolute inset-0"
              />
            </div>
          </div>

          <div className="relative z-10 flex shrink-0 grow flex-col justify-between [@media(max-height:520px)]:grow-0">
            <div className="flex shrink-0 items-center gap-2.5">
              <div className="min-w-0 flex-1">
                <Link
                  href={
                    currentTrack.podcast
                      ? `/podcasts/${currentTrack.podcast.id}`
                      : `/tracks/${currentTrack.id}`
                  }
                  onClick={onClose}
                  className="block truncate text-[1.75rem] font-black leading-tight tracking-tight"
                >
                  {currentTrack.title}
                </Link>
                {currentTrack.podcast ? (
                  <Link
                    href={`/podcasts/${currentTrack.podcast.id}`}
                    onClick={onClose}
                    className="block truncate text-base font-medium text-[var(--art-accent)]"
                  >
                    {currentTrack.artist.name}
                  </Link>
                ) : (
                  // biome-ignore lint/a11y/useKeyWithClickEvents lint/a11y/noStaticElementInteractions: closes the sheet when an artist link inside is followed
                  <span
                    className="block truncate text-base font-medium text-[var(--art-accent)]"
                    onClick={onClose}
                  >
                    <ArtistCredits source={currentTrack} linkClassName="" />
                  </span>
                )}
              </div>
              <DownloadButton
                track={currentTrack}
                className="glass-control size-11 shrink-0 rounded-full text-[var(--art-accent)]"
              />
              {!currentTrack.podcast && (
                <LikeButton
                  trackId={currentTrack.id}
                  size="md"
                  tone="onDark"
                  className="glass-control size-11 rounded-full"
                />
              )}
            </div>

            <ScrubBar className="mt-1 shrink-0" />
            <Transport />
            <div className="mb-3 flex shrink-0 justify-center [@media(max-height:640px)]:hidden">
              <QualityBadge variant="immersive" />
            </div>
            {dock}
          </div>
        </div>
      ) : (
        <>
          {shown === "lyrics" ? (
            <WordLyrics />
          ) : (
            <div className="no-scrollbar h-full overflow-y-auto px-3 pb-56 pt-[calc(max(env(safe-area-inset-top),0.75rem)+4.75rem)]">
              <h2 className="px-2 pb-2 text-lg font-bold">Up next</h2>
              {queueList}
            </div>
          )}

          <div className="glass-control !absolute inset-x-4 top-[max(env(safe-area-inset-top),0.75rem)] flex h-[3.875rem] items-center gap-3 rounded-full pl-4 pr-1.5">
            {artwork && (
              // biome-ignore lint/performance/noImgElement: already the optimizer's URL
              <img
                src={artworkUrl(artwork, 96)}
                alt=""
                className="size-11 rounded-[0.5625rem] object-cover"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-[0.9375rem] font-semibold leading-tight">
                {currentTrack.title}
              </p>
              <p className="mt-0.5 truncate text-[0.8125rem] leading-tight text-white/75">
                {creditsText(currentTrack) || currentTrack.artist.name}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setView("cover")}
              aria-label={shown === "lyrics" ? "Close lyrics" : "Close queue"}
              className="flex size-11 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <ChevronDown className="size-6" />
            </button>
          </div>

          <div className="absolute inset-x-4 bottom-[max(env(safe-area-inset-bottom),0.75rem)] space-y-2.5">
            {shown === "lyrics" && <SingCapsule className="ml-auto w-12" />}
            <div className="glass-control flex h-[4.125rem] items-center gap-1 rounded-full pl-2 pr-5">
              <SkipButton direction="previous" small />
              <button
                type="button"
                onClick={player.togglePlayPause}
                aria-label={player.isPlaying ? "Pause" : "Play"}
                className="springy flex size-11 shrink-0 items-center justify-center rounded-full text-[var(--art-accent)] outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                {player.isPlaying ? (
                  <Pause className="size-8 fill-current" />
                ) : (
                  <Play className="size-8 fill-current" />
                )}
              </button>
              <SkipButton direction="next" small />
              <ScrubBar className="min-w-0 flex-1 translate-y-1 pl-2" />
            </div>
            {dock}
          </div>
        </>
      )}
    </div>
  );
}

function DockButton({
  label,
  icon: Icon,
  active,
  disabled,
  onClick,
}: {
  label: string;
  icon: LucideIcon;
  active: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={cn(dockItem, active && "text-[var(--art-accent)]")}
    >
      <Icon aria-hidden="true" />
      {label}
    </button>
  );
}
