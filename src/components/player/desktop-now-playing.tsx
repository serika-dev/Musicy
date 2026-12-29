"use client";

import { ChevronDown, ListMusic, MessageSquareQuote } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { MeltingArtwork } from "@/components/art-page";
import { DownloadButton } from "@/components/download-button";
import { GlassButton } from "@/components/glass-button";
import { ArtistCredits } from "@/components/shared/artist-credits";
import { LikeButton } from "@/components/shared/like-button";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { useArtPalette } from "@/hooks/useArtPalette";
import { useHasLyrics } from "@/hooks/useHasLyrics";
import { DEFAULT_PALETTE, paletteVars } from "@/lib/art-palette";
import { growPlayer, shrinkPlayer } from "@/lib/player-flight";
import { cn } from "@/lib/utils";
import { DeviceSwitcher } from "./device-switcher";
import { getTrackArtwork } from "./player-utils";
import { QualityBadge } from "./quality-badge";
import { ScrubBar } from "./scrub-bar";
import { SingMic } from "./sing-control";
import { DeckLayer, useTrackDeck } from "./track-deck";
import { Transport } from "./transport";
import { VolumeControl } from "./volume-control";
import { WordLyrics } from "./word-lyrics";

const PANELS = [
  { id: "lyrics", label: "Lyrics", icon: MessageSquareQuote },
  { id: "queue", label: "Up next", icon: ListMusic },
] as const;
type Panel = (typeof PANELS)[number]["id"];

/**
 * The full player on desktop: the cover fills the left side and dissolves into
 * the page on the way to the controls below it and the words beside it.
 */
export function DesktopNowPlaying({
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
  const page = useRef<HTMLDivElement>(null);
  const leaving = useRef(false);
  const onClose = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    if (page.current) shrinkPlayer(page.current).then(close);
    else close();
  }, [close]);
  leaveRef.current = onClose;
  useLayoutEffect(() => {
    if (page.current) growPlayer(page.current);
  }, []);

  // A link in here opens its page first and then makes room for it. A page that
  // takes its time doesn't hold the player up.
  const pathname = usePathname();
  const openedOn = useRef(pathname);
  useEffect(() => {
    if (pathname !== openedOn.current) onClose();
  }, [pathname, onClose]);
  const slow = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(slow.current), []);
  const follow = (e?: MouseEvent) => {
    // Opened in another tab: nothing to make room for.
    if (e && (e.metaKey || e.ctrlKey || e.shiftKey)) return;
    clearTimeout(slow.current);
    slow.current = setTimeout(onClose, 300);
  };
  const deck = useTrackDeck();

  const { currentTrack, playbackContext } = useMusicPlayer();
  const [wanted, setPanel] = useState<Panel>("lyrics");
  const hasLyrics = useHasLyrics(currentTrack?.id);
  const artwork = getTrackArtwork(currentTrack);
  const palette = useArtPalette(artwork) ?? DEFAULT_PALETTE;
  if (!currentTrack) return null;
  const panel: Panel = wanted === "lyrics" && !hasLyrics ? "queue" : wanted;
  const { podcast } = currentTrack;

  return (
    <div
      ref={page}
      className="art-colors h-full w-full overflow-hidden bg-[linear-gradient(180deg,var(--art-bg),var(--art-bg-deep))] text-white"
      style={paletteVars(palette) as CSSProperties}
    >
      <div className="grid h-full w-full grid-cols-[minmax(0,46%)_minmax(0,1fr)]">
        <div className="relative flex min-h-0 flex-col px-10 pb-7 xl:px-14">
          {/* The cover hangs in the space the controls leave, and reaches a
            little below and beside it, so the title sits on the dissolve. */}
          <div className="relative min-h-0 flex-1">
            <div
              data-player-cover=""
              className="absolute -bottom-20 -left-10 -right-24 top-0 overflow-hidden xl:-left-14"
            >
              <DeckLayer deck={deck} look="fade" className="absolute inset-0">
                {(card) => (
                  <MeltingArtwork
                    src={getTrackArtwork(card.track)}
                    className="melt-corner absolute inset-0"
                  />
                )}
              </DeckLayer>
            </div>
          </div>

          <div className="relative z-10 shrink-0">
            <div className="flex items-end gap-3">
              <div key={currentTrack.id} className="song-in min-w-0 flex-1">
                <Link
                  href={
                    podcast
                      ? `/podcasts/${podcast.id}`
                      : `/tracks/${currentTrack.id}`
                  }
                  onClick={follow}
                  className="line-clamp-2 break-words text-[clamp(1.75rem,2.6vw,3rem)] font-black leading-[1.08] tracking-tight hover:underline"
                >
                  {currentTrack.title}
                </Link>
                <div className="mt-1 flex min-w-0 items-center gap-2.5 text-lg font-medium text-[var(--art-accent)]">
                  {podcast ? (
                    <Link
                      href={`/podcasts/${podcast.id}`}
                      onClick={follow}
                      className="truncate hover:underline"
                    >
                      {currentTrack.artist.name}
                    </Link>
                  ) : (
                    <span className="min-w-0 truncate">
                      <ArtistCredits
                        source={currentTrack}
                        linkClassName="hover:underline"
                        onFollow={follow}
                      />
                    </span>
                  )}
                  <QualityBadge variant="immersive" className="shrink-0" />
                </div>
              </div>
              <DownloadButton
                track={currentTrack}
                className="glass-control size-11 shrink-0 rounded-full text-[var(--art-accent)]"
              />
              {!podcast && (
                <LikeButton
                  trackId={currentTrack.id}
                  size="md"
                  tone="onDark"
                  className="glass-control size-11 rounded-full"
                />
              )}
            </div>
            <ScrubBar className="mt-2" />
            <Transport />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1">
                <DeviceSwitcher variant="immersive" />
                {panel !== "lyrics" && (
                  <SingMic look="glass" className="size-10" />
                )}
              </div>
              <VolumeControl variant="immersive" />
            </div>
          </div>
        </div>

        <div className="relative min-h-0">
          <div className="absolute inset-x-0 top-0 z-10 flex items-center gap-2 px-8 pt-6">
            <div className="flex gap-2" role="tablist" aria-label="Side panel">
              {PANELS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={panel === tab.id}
                  disabled={tab.id === "lyrics" && !hasLyrics}
                  onClick={() => setPanel(tab.id)}
                  className={cn(
                    "inline-flex h-10 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white disabled:cursor-default disabled:opacity-40",
                    panel === tab.id
                      ? "bg-[var(--art-accent)] text-[var(--art-on-accent)]"
                      : "bg-white/10 text-white hover:bg-white/20",
                  )}
                >
                  <tab.icon className="size-4" />
                  {tab.label}
                </button>
              ))}
            </div>
            <p className="min-w-0 flex-1 truncate text-right text-[0.8125rem] font-medium text-white/70">
              {contextLabel &&
                playbackContext?.name &&
                `From ${contextLabel} · ${playbackContext.name}`}
            </p>
            <GlassButton
              aria-label="Close player"
              onClick={onClose}
              className="size-11 text-white"
            >
              <ChevronDown />
            </GlassButton>
          </div>
          {panel === "lyrics" ? (
            <div
              key="lyrics"
              className="h-full px-2 pr-20 duration-300 animate-in fade-in"
            >
              <WordLyrics desktop />
            </div>
          ) : (
            <div
              key="queue"
              className="no-scrollbar h-full overflow-y-auto px-6 pb-10 pt-24 duration-300 animate-in fade-in"
            >
              {queueList}
            </div>
          )}
          {panel === "lyrics" && (
            <SingMic
              look="glass"
              stays
              className="!absolute bottom-7 right-8 size-12"
            />
          )}
        </div>
      </div>
    </div>
  );
}
