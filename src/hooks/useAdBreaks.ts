"use client";

/**
 * Audio ad breaks for free-tier listeners, served by Serika Ads
 * (cdn.serika.dev /api/serve?type=audio). Like Spotify: after enough music,
 * the next song waits for a short ad. Premium listeners, podcasts, devices
 * that don't play the audio, and builds without a placement get none.
 *
 * Privacy: the ad request carries only the placement id; no account, email
 * or listening history is sent (the browser's own request headers are what
 * Serika Ads uses for country/device targeting).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { Track } from "@/types/track";

const ADS_URL = (process.env.NEXT_PUBLIC_SERIKA_ADS_URL || "https://cdn.serika.dev").replace(/\/$/, "");
// Serika Ads placement "Musicy ad placement" (audio, between songs). Override
// with NEXT_PUBLIC_SERIKA_ADS_AUDIO_PLACEMENT; set it to "off" to disable ads.
const PLACEMENT_SETTING = process.env.NEXT_PUBLIC_SERIKA_ADS_AUDIO_PLACEMENT || "8";
const PLACEMENT = PLACEMENT_SETTING === "off" ? "" : PLACEMENT_SETTING;
/** Seconds of music between ad breaks. */
const INTERVAL = Number(process.env.NEXT_PUBLIC_SERIKA_ADS_INTERVAL_SECONDS) || 15 * 60;
const CLOCK_KEY = "musicy:ad-clock";
const FETCH_TIMEOUT_MS = 4000;

interface ServedAudioAd {
  id: number;
  title: string;
  description?: string;
  advertiser?: string;
  audioUrl: string;
  durationMs: number;
  imageUrl: string | null;
  clickUrl: string;
  displayUrl?: string;
  tracking: {
    start: string;
    firstQuartile: string;
    midpoint: string;
    thirdQuartile: string;
    complete: string;
    skip: string;
    click: string;
  };
  expiresAt?: string;
}

/** What the player shows while an ad plays. */
export interface AdBreakState {
  id: number;
  title: string;
  advertiser: string | null;
  imageUrl: string | null;
  clickUrl: string;
  displayUrl: string | null;
  durationMs: number;
  position: number;
}

function ping(url: string) {
  try {
    if (navigator.sendBeacon?.(url)) return;
  } catch {
    // Fall through to fetch.
  }
  fetch(url, { mode: "no-cors", keepalive: true }).catch(() => {});
}

function readClock(): number {
  try {
    const n = Number(localStorage.getItem(CLOCK_KEY));
    return Number.isFinite(n) && n >= 0 ? n : 0;
  } catch {
    return 0;
  }
}

function writeClock(n: number) {
  try {
    localStorage.setItem(CLOCK_KEY, String(Math.round(n)));
  } catch {
    // Private mode: the clock just restarts with the page.
  }
}

export function useAdBreaks({
  signedIn,
  isPlaying,
  volume,
  isMuted,
  onAdStart,
}: {
  signedIn: boolean;
  isPlaying: boolean;
  volume: number;
  isMuted: boolean;
  /** Stop whatever the main player is still playing (the previous song). */
  onAdStart?: () => void;
}) {
  const [premium, setPremium] = useState<boolean | null>(null);
  const [adBreak, setAdBreak] = useState<AdBreakState | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const runningRef = useRef<Promise<void> | null>(null);
  const clockRef = useRef(0);
  const enabled = !!PLACEMENT && signedIn && premium === false;

  // Free tier? Ask once per sign-in; unknown counts as premium (no ads).
  useEffect(() => {
    if (!signedIn || !PLACEMENT) {
      setPremium(null);
      return;
    }
    let off = false;
    const check = () =>
      fetch("/api/user/profile")
        .then((r) => (r.ok ? r.json() : null))
        .then((p) => {
          if (!off) setPremium(p ? !!p.isPremium : null);
        })
        .catch(() => {});
    check();
    // A plan change (upgrade or downgrade) applies when you come back to the tab.
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      off = true;
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [signedIn]);

  // Count music time (not ad time) towards the next break.
  useEffect(() => {
    clockRef.current = readClock();
  }, []);
  useEffect(() => {
    if (!enabled || !isPlaying || adBreak) return;
    const t = setInterval(() => {
      clockRef.current += 5;
      writeClock(clockRef.current);
    }, 5000);
    return () => clearInterval(t);
  }, [enabled, isPlaying, adBreak]);

  // The listener's pause/play and volume apply to the ad too.
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    if (isPlaying) a.play().catch(() => {});
    else a.pause();
  }, [isPlaying]);
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = isMuted ? 0 : volume;
  }, [volume, isMuted]);

  const play = useCallback(
    async (ad: ServedAudioAd) => {
      const audio = new Audio(ad.audioUrl);
      audio.preload = "auto";
      audio.volume = isMuted ? 0 : volume;
      audioRef.current = audio;
      const fired = new Set<string>();
      const fire = (k: keyof ServedAudioAd["tracking"]) => {
        if (fired.has(k)) return;
        fired.add(k);
        ping(ad.tracking[k]);
      };
      setAdBreak({
        id: ad.id,
        title: ad.title,
        advertiser: ad.advertiser ?? null,
        imageUrl: ad.imageUrl,
        clickUrl: ad.clickUrl,
        displayUrl: ad.displayUrl ?? null,
        durationMs: ad.durationMs,
        position: 0,
      });
      onAdStart?.();
      await new Promise<void>((resolve) => {
        let finished = false;
        const done = (completed: boolean) => {
          if (finished) return;
          finished = true;
          if (!completed && fired.has("start")) fire("skip");
          audio.pause();
          audio.removeAttribute("src");
          resolve();
        };
        audio.addEventListener("playing", () => fire("start"));
        audio.addEventListener("timeupdate", () => {
          const d = audio.duration || ad.durationMs / 1000;
          const p = d > 0 ? audio.currentTime / d : 0;
          if (p >= 0.25) fire("firstQuartile");
          if (p >= 0.5) fire("midpoint");
          if (p >= 0.75) fire("thirdQuartile");
          setAdBreak((s) => (s ? { ...s, position: audio.currentTime } : s));
        });
        audio.addEventListener("ended", () => {
          fire("complete");
          done(true);
        });
        audio.addEventListener("error", () => done(false));
        // Blocked autoplay or a broken file: don't hold the music hostage.
        audio.play().catch(() => done(false));
        // Never longer than the ad plus a margin (stalled network).
        setTimeout(() => done(audio.ended), ad.durationMs + 20_000);
      });
      audioRef.current = null;
      setAdBreak(null);
    },
    [volume, isMuted, onAdStart],
  );

  /**
   * Called by the player before it loads `track`. Resolves straight away
   * unless an ad is due (or already playing), in which case it resolves when
   * the ad ends.
   */
  const gate = useCallback(
    async (track: Track): Promise<void> => {
      if (runningRef.current) return runningRef.current;
      if (!enabled || track.podcast || track.streamUrl) return;
      if (clockRef.current < INTERVAL) return;
      const run = (async () => {
        try {
          const res = await fetch(
            `${ADS_URL}/api/serve?type=audio&placementId=${encodeURIComponent(PLACEMENT)}`,
            { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), credentials: "omit" },
          );
          if (!res.ok) {
            // No ad to show: try again after a few more songs.
            clockRef.current = Math.max(0, INTERVAL - 180);
            return;
          }
          const ad = (await res.json()) as ServedAudioAd;
          if (!ad?.audioUrl) return;
          clockRef.current = 0;
          writeClock(0);
          await play(ad);
        } catch {
          clockRef.current = Math.max(0, INTERVAL - 180);
        }
      })();
      runningRef.current = run.finally(() => {
        runningRef.current = null;
      });
      return runningRef.current;
    },
    [enabled, play],
  );

  const openAd = useCallback(() => {
    if (adBreak) window.open(adBreak.clickUrl, "_blank", "noopener");
  }, [adBreak]);

  return { adBreak, gate, openAd };
}
