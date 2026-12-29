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
  type ReactNode,
  type RefObject,
  useRef,
  useState,
} from "react";
import { MeltingArtwork } from "@/components/art-page";
import { DownloadButton } from "@/components/download-button";
import { GlassButton } from "@/components/glass-button";
import { ArtistCredits, creditsText } from "@/components/shared/artist-credits";
import { LikeButton } from "@/components/shared/like-button";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { useSing } from "@/contexts/sing-context";
import { useArtPalette } from "@/hooks/useArtPalette";
import { useHasLyrics } from "@/hooks/useHasLyrics";
import { DEFAULT_PALETTE, paletteVars } from "@/lib/art-palette";
import { artworkUrl } from "@/lib/image-url";
import { cn } from "@/lib/utils";
import type { Track } from "@/types/track";
import { DeviceSwitcher } from "./device-switcher";
import { dockItem, getTrackArtwork } from "./player-utils";
import { QualityBadge } from "./quality-badge";
import { ScrubBar } from "./scrub-bar";
import { SingMic } from "./sing-control";
import { DeckLayer, useTrackDeck } from "./track-deck";
import { SkipButton, Transport } from "./transport";
import { WordLyrics } from "./word-lyrics";

type View = "cover" | "lyrics" | "queue";

/** The full player on phones and tablets, dressed in the song's cover. */
export function PhoneNowPlaying({
  onClose: close,
  contextLabel,
  queueList,
  leaveRef,
}: {
  onClose: () => void;
  contextLabel: string | null;
  queueList: ReactNode;
  /** Filled with the way out, for Escape. */
  leaveRef: RefObject<(() => void) | null>;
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
  const { instrumental } = useSing();
  const page = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);

  /** Moves the whole player down, following the finger or by itself. */
  const pull = (pixels: number, seconds = 0) => {
    const el = page.current;
    if (!el) return;
    el.style.transition = seconds
      ? `transform ${seconds}s cubic-bezier(0.22, 1, 0.36, 1), border-radius ${seconds}s`
      : "none";
    el.style.transform = pixels > 0 ? `translate3d(0, ${pixels}px, 0)` : "";
    el.style.borderRadius = pixels > 0 ? "2.25rem 2.25rem 0 0" : "";
  };
  const onClose = () => {
    if (leaving.current) return;
    leaving.current = true;
    pull(window.innerHeight, 0.3);
    window.setTimeout(close, 280);
  };
  leaveRef.current = onClose;
  const deck = useTrackDeck({
    accepts: (upwards) => !upwards,
    move: (pixels) => {
      if (!leaving.current) pull(Math.max(0, pixels));
    },
    end: (pixels, speed) => {
      if (speed > 600 || (pixels > 130 && speed > -200)) {
        // From the lyrics or the queue, one step back; from the cover, away.
        if (shownRef.current === "cover") return onClose();
        setView("cover");
      }
      pull(0, 0.35);
    },
  });
  const shownRef = useRef<View>("cover");
  if (!currentTrack) return null;

  // A song without lyrics falls back to its cover, and the next one with
  // lyrics picks up where the listener was.
  const shown: View = view === "lyrics" && !hasLyrics ? "cover" : view;
  shownRef.current = shown;
  const toggle = (next: View) => setView((v) => (v === next ? "cover" : next));
  const remote = !isActiveDevice && !!activeDeviceId;
  const remoteName = devices.find((d) => d.id === activeDeviceId)?.name;

  const from = remote
    ? `Playing on ${remoteName ?? "another device"}`
    : contextLabel && playbackContext?.name
      ? `From ${contextLabel} · ${playbackContext.name}`
      : null;

  const dock = (
    <div className="glass-control flex h-[3.75rem] shrink-0 items-stretch rounded-full px-2">
      {/* Nothing to read or sing along to in an instrumental: both make room. */}
      <div
        inert={instrumental}
        className={cn(
          "flex min-w-0 basis-0 transition-[flex-grow,opacity] duration-300 ease-out motion-reduce:transition-none",
          // Not clipped otherwise: the vocals slider grows out of the mic.
          instrumental ? "grow-0 overflow-hidden opacity-0" : "grow-[2]",
        )}
      >
        <DockButton
          label="Lyrics"
          icon={MessageSquareQuote}
          active={shown === "lyrics"}
          disabled={!hasLyrics}
          onClick={() => toggle("lyrics")}
        />
        <SingMic look="dock" />
      </div>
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
      ref={page}
      className="art-colors player-rise relative isolate h-full w-full overflow-hidden bg-[var(--art-bg-deep)] text-white"
      style={paletteVars(palette) as CSSProperties}
    >
      <DeckLayer deck={deck} look="blend" className="absolute inset-0 -z-10">
        {(card) => <Ground track={card.track} />}
      </DeckLayer>
      {shown === "cover" ? (
        <div
          {...deck.gestures}
          className="relative ml-auto touch-none select-none flex h-full flex-col px-5 pb-[max(env(safe-area-inset-bottom),0.75rem)] pt-[max(env(safe-area-inset-top),0.75rem)] [@media(max-height:520px)]:static [@media(max-height:520px)]:w-1/2"
        >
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
          <div className="relative min-h-0 shrink basis-[calc(150vw-9.25rem-max(env(safe-area-inset-top),0.75rem))] [@media(max-height:520px)]:static [@media(max-height:520px)]:grow">
            <div className="absolute -inset-x-5 -bottom-[5.75rem] overflow-hidden top-[calc(-2.75rem-max(env(safe-area-inset-top),0.75rem))] [@media(max-height:520px)]:inset-y-0 [@media(max-height:520px)]:left-0 [@media(max-height:520px)]:right-1/2">
              <DeckLayer deck={deck} className="absolute inset-0">
                {(card) => <Cover track={card.track} />}
              </DeckLayer>
            </div>
          </div>

          <div className="relative z-10 flex shrink-0 grow flex-col justify-between [@media(max-height:520px)]:grow-0">
            <div className="flex shrink-0 items-center gap-2.5">
              <DeckLayer
                deck={deck}
                look="fade"
                className="relative h-[4.25rem] min-w-0 flex-1 [clip-path:inset(0_0_0_-1.25rem)]"
              >
                {(card) => (
                  <Names
                    track={card.track}
                    instrumental={card.slot === 0 && instrumental}
                    onLeave={onClose}
                  />
                )}
              </DeckLayer>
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
            <div className="view-in h-full">
              <WordLyrics />
            </div>
          ) : (
            <div className="view-in no-scrollbar h-full overflow-y-auto px-3 pb-56 pt-[calc(max(env(safe-area-inset-top),0.75rem)+4.75rem)]">
              <h2 className="px-2 pb-2 text-lg font-bold">Up next</h2>
              {queueList}
            </div>
          )}

          <div
            {...deck.gestures}
            className="glass-control !absolute inset-x-4 top-[max(env(safe-area-inset-top),0.75rem)] flex h-[3.875rem] touch-none select-none items-center gap-3 overflow-hidden rounded-full pr-1.5"
          >
            <DeckLayer
              deck={deck}
              look="fade"
              className="relative h-full min-w-0 flex-1 overflow-hidden"
            >
              {(card) => <Line track={card.track} />}
            </DeckLayer>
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
            {shown === "lyrics" && !instrumental && (
              <SingMic look="glass" stays className="ml-auto size-12" />
            )}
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

/** The page behind a song, in its colours. */
function Ground({ track }: { track: Track }) {
  const palette = useArtPalette(getTrackArtwork(track)) ?? DEFAULT_PALETTE;
  return (
    <div
      className="h-full bg-[linear-gradient(180deg,var(--art-bg),var(--art-bg-deep))]"
      style={paletteVars(palette) as CSSProperties}
    />
  );
}

function Cover({ track }: { track: Track }) {
  const artwork = getTrackArtwork(track);
  const palette = useArtPalette(artwork) ?? DEFAULT_PALETTE;
  return (
    <div className="h-full" style={paletteVars(palette) as CSSProperties}>
      <MeltingArtwork src={artwork} className="melt-turns absolute inset-0" />
    </div>
  );
}

/** Title and artists, each leading to its page. */
function Names({
  track,
  instrumental,
  onLeave,
}: {
  track: Track;
  instrumental: boolean;
  onLeave: () => void;
}) {
  const podcast = track.podcast ? `/podcasts/${track.podcast.id}` : null;
  return (
    <div className="flex h-full flex-col justify-center">
      <Link
        href={podcast ?? `/tracks/${track.id}`}
        onClick={onLeave}
        className="block truncate text-[1.75rem] font-black leading-tight tracking-tight"
      >
        {track.title}
      </Link>
      <div className="flex items-center gap-2 text-base font-medium text-[var(--art-accent)]">
        {podcast ? (
          <Link href={podcast} onClick={onLeave} className="truncate">
            {track.artist.name}
          </Link>
        ) : (
          <ArtistCredits
            source={track}
            className="truncate"
            // Taller than the letters, so a thumb finds them.
            linkClassName="-my-2 inline-block py-2"
            onFollow={onLeave}
          />
        )}
        {instrumental && (
          <span className="view-in shrink-0 rounded-full bg-white/15 px-2 py-0.5 text-[0.6875rem] font-semibold text-white/85">
            Instrumental
          </span>
        )}
      </div>
    </div>
  );
}

/** The song on one line, above the lyrics and the queue. */
function Line({ track }: { track: Track }) {
  const artwork = getTrackArtwork(track);
  return (
    <div className="flex h-full items-center gap-3 pl-4">
      {artwork && (
        // biome-ignore lint/performance/noImgElement: already sized by the server
        <img
          src={artworkUrl(artwork, 96)}
          alt=""
          draggable={false}
          className="size-11 shrink-0 rounded-[0.5625rem] object-cover"
        />
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[0.9375rem] font-semibold leading-tight">
          {track.title}
        </p>
        <p className="mt-0.5 truncate text-[0.8125rem] leading-tight text-white/75">
          {creditsText(track) || track.artist.name}
        </p>
      </div>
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
