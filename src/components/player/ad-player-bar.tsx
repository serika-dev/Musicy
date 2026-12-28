"use client";

import { ExternalLink, Megaphone, Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AdBreakState } from "@/hooks/useAdBreaks";

function mmss(seconds: number) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * The player while a free-tier audio ad plays: who it's from, time left,
 * pause/play and the advertiser's link. Ads can't be skipped; Premium has none.
 */
export function AdPlayerBar({
  ad,
  isPlaying,
  onToggle,
  onOpen,
}: {
  ad: AdBreakState;
  isPlaying: boolean;
  onToggle: () => void;
  onOpen: () => void;
}) {
  const total = ad.durationMs / 1000;
  const progress = total > 0 ? Math.min(100, (ad.position / total) * 100) : 0;
  const art = ad.imageUrl ? (
    // biome-ignore lint/performance/noImgElement: advertiser artwork from the ad server's host
    <img src={ad.imageUrl} alt="" className="h-full w-full object-cover" />
  ) : (
    <span className="flex h-full w-full items-center justify-center bg-amber-400/15">
      <Megaphone className="h-5 w-5 text-amber-300" />
    </span>
  );
  const label = (
    <span className="min-w-0">
      <span className="flex items-center gap-1.5 text-[0.6875rem] font-semibold uppercase tracking-wider text-amber-300">
        Advertisement{ad.advertiser ? ` · ${ad.advertiser}` : ""}
      </span>
      <span className="block truncate text-sm font-medium text-white">
        {ad.title}
      </span>
    </span>
  );

  return (
    <>
      {/* Phones / tablets */}
      <div className="fixed inset-x-4 bottom-[var(--chrome-bottom)] z-40 mx-auto max-w-[33rem] lg:hidden">
        <div className="relative overflow-hidden rounded-[1.375rem] bg-neutral-900 shadow-2xl shadow-black/60 ring-1 ring-amber-300/20">
          <div className="flex h-[var(--player-bar-h)] items-center gap-2.5 px-3">
            <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded">
              {art}
            </span>
            <button
              type="button"
              onClick={onOpen}
              className="min-w-0 flex-1 text-left"
            >
              {label}
            </button>
            <span className="text-xs tabular-nums text-white/60">
              {mmss(total - ad.position)}
            </span>
            <Button
              size="icon"
              variant="ghost"
              onClick={onToggle}
              aria-label={isPlaying ? "Pause ad" : "Play ad"}
              className="h-11 w-11 shrink-0 text-white"
            >
              {isPlaying ? (
                <Pause className="h-5 w-5 fill-current" />
              ) : (
                <Play className="h-5 w-5 fill-current" />
              )}
            </Button>
          </div>
          <div className="absolute inset-x-5 bottom-0 h-0.5 rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-amber-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>

      {/* Desktop */}
      <section
        aria-label="Advertisement"
        className="hidden h-[var(--player-dock-h)] shrink-0 items-center gap-4 bg-background px-4 lg:flex"
      >
        <div className="flex w-[30%] min-w-[11rem] items-center gap-3.5">
          <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-md shadow-lg shadow-black/40">
            {art}
          </span>
          {label}
        </div>
        <div className="flex max-w-[45rem] flex-1 flex-col items-center gap-1.5">
          <Button
            size="icon"
            onClick={onToggle}
            aria-label={isPlaying ? "Pause ad" : "Play ad"}
            className="h-9 w-9 rounded-full bg-white text-black hover:scale-105 hover:bg-white"
          >
            {isPlaying ? (
              <Pause className="h-4 w-4 fill-current" />
            ) : (
              <Play className="ml-0.5 h-4 w-4 fill-current" />
            )}
          </Button>
          <div className="flex w-full items-center gap-2 text-[0.6875rem] tabular-nums text-muted-foreground">
            <span>{mmss(ad.position)}</span>
            <div className="h-1 flex-1 rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-amber-300"
                style={{ width: `${progress}%` }}
              />
            </div>
            <span>{mmss(total)}</span>
          </div>
        </div>
        <div className="flex w-[30%] min-w-[11rem] items-center justify-end gap-3">
          <p className="hidden text-xs text-muted-foreground xl:block">
            Your music continues after this ad.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={onOpen}
          >
            {ad.displayUrl ?? "Learn more"}
            <ExternalLink className="h-3.5 w-3.5" />
          </Button>
        </div>
      </section>
    </>
  );
}
