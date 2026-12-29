"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { useSettings } from "@/hooks/useSettings";
import { MAX_SING_SEC, SingEngine } from "@/lib/sing-engine";
import type { Track } from "@/types/track";

interface SingInfo {
  state: "ready" | "preparing" | "missing" | "unavailable";
  offsetMs: number;
  /** Unavailable because there are no vocals to begin with. */
  instrumental?: boolean;
  request?: "yes" | "premium" | "signin";
}

export type SingStatus =
  | SingInfo["state"]
  | "checking"
  /** Another device or tab makes the sound. */
  | "elsewhere"
  | "loading"
  | "failed"
  /** The vocals are under your control right now. */
  | "singing";

interface Sing {
  status: SingStatus;
  /** What the listener asked for; stays on from song to song. */
  on: boolean;
  setOn: (on: boolean) => void;
  /** The mic is being pointed at: get the sound ready for the press. */
  warm: () => void;
  /** The slider, 0 to 1. See `loudness` for what that sounds like. */
  vocals: number;
  setVocals: (level: number) => void;
  /** False when this song's two recordings can't be mixed, only swapped. */
  blend: boolean;
  /** This song has no vocals to begin with. */
  instrumental: boolean;
  request?: SingInfo["request"];
  ask: () => void;
  asking: boolean;
  askError: string | null;
}

const SingContext = createContext<Sing | null>(null);
const LEVEL_KEY = "musicy:sing-vocals";

const singable = (t: Track | null | undefined): t is Track => !!t && !t.podcast;

async function getInfo(trackId: string): Promise<SingInfo> {
  const res = await fetch(`/api/tracks/${trackId}/sing`);
  if (res.status === 404) return { state: "unavailable", offsetMs: 0 };
  if (!res.ok) throw new Error("Couldn't check this song");
  return res.json();
}
const infoKey = (trackId: string | undefined) => ["sing", trackId];

export function SingProvider({ children }: { children: ReactNode }) {
  const {
    audioRef,
    loadedTrackIdRef,
    currentTrack,
    queue,
    currentIndex,
    shouldPlayAudio,
  } = useMusicPlayer();
  const { settings } = useSettings();
  const qc = useQueryClient();
  const engineRef = useRef<SingEngine | null>(null);
  const [on, setOnState] = useState(false);
  const [vocals, setVocalsState] = useState(0);
  const [blend, setBlend] = useState(true);
  const [loadState, setLoadState] = useState<{
    trackId: string;
    state: "loading" | "failed" | "singing";
  } | null>(null);

  const track = singable(currentTrack) ? currentTrack : null;
  const trackId = track?.id;
  const tooLong = (track?.duration ?? 0) > MAX_SING_SEC;
  // Lossless would mean 50 MB before the first note.
  const quality =
    settings.audioQuality === "medium" || settings.audioQuality === "low"
      ? settings.audioQuality
      : "high";

  const { data: info, isError } = useQuery({
    queryKey: infoKey(trackId),
    queryFn: () => getInfo(trackId as string),
    enabled: !!trackId,
    staleTime: 60_000,
    refetchInterval: (q) =>
      q.state.data?.state === "preparing" ? 15_000 : false,
  });

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(LEVEL_KEY));
      if (saved > 0 && saved <= 1) setVocalsState(saved);
    } catch {
      // Private mode: starts without vocals.
    }
    return () => {
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, []);

  const setVocals = useCallback((level: number) => {
    setVocalsState(level);
    engineRef.current?.setLevel(level);
    try {
      localStorage.setItem(LEVEL_KEY, String(level));
    } catch {
      // Not remembered, that's all.
    }
  }, []);

  const getEngine = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return null;
    engineRef.current ??= new SingEngine(audio, () => loadedTrackIdRef.current);
    return engineRef.current;
  }, [audioRef, loadedTrackIdRef]);

  const setOn = useCallback(
    (next: boolean) => {
      const audio = audioRef.current;
      // Sound has to be unlocked by the tap itself, so not in an effect.
      if (next && audio) getEngine()?.unlock();
      setOnState(next);
    },
    [audioRef, getEngine],
  );

  // Phones suspend the sound when the page goes to the background.
  useEffect(() => {
    if (!on) return;
    const back = () => {
      if (document.visibilityState === "visible") engineRef.current?.unlock();
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [on]);

  const ready = info?.state === "ready" && !tooLong;
  const offsetMs = info?.offsetMs ?? 0;
  const canStart = !!trackId && ready && shouldPlayAudio;
  const warm = useCallback(() => {
    if (!canStart || on) return;
    getEngine()
      ?.warm(trackId, quality, offsetMs)
      .catch(() => {});
  }, [canStart, on, trackId, quality, offsetMs, getEngine]);

  // Finding a song's recordings is the slow part of a quick start, and only a few
  // KB, so it's done once a song has been on for a moment.
  useEffect(() => {
    if (!canStart) return;
    const soon = setTimeout(() => getEngine()?.open(trackId, quality), 1500);
    return () => clearTimeout(soon);
  }, [canStart, trackId, quality, getEngine]);

  const levelRef = useRef(vocals);
  levelRef.current = vocals;
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine || !on || !trackId || !ready || !shouldPlayAudio) return;
    const abort = new AbortController();
    setLoadState({ trackId, state: "loading" });
    // Known once the whole song is here; most songs can be blended.
    setBlend(true);
    engine.setLevel(levelRef.current);
    engine
      .load(trackId, quality, offsetMs, abort.signal, () =>
        setLoadState({ trackId, state: "singing" }),
      )
      .then((canBlend) => {
        setBlend(canBlend);
        setLoadState({ trackId, state: "singing" });
      })
      .catch((e) => {
        if (abort.signal.aborted) return;
        console.error("Sing couldn't load:", e);
        setLoadState({ trackId, state: "failed" });
      });
    return () => {
      abort.abort();
      engine.unload();
      setLoadState(null);
    };
  }, [on, trackId, ready, offsetMs, quality, shouldPlayAudio]);

  const singing = loadState?.state === "singing";
  const nextTrack = queue[currentIndex + 1];
  const nextId =
    singable(nextTrack) && nextTrack.duration <= MAX_SING_SEC
      ? nextTrack.id
      : undefined;
  useEffect(() => {
    if (!singing || !nextId || nextId === trackId) return;
    let gone = false;
    qc.fetchQuery({
      queryKey: infoKey(nextId),
      queryFn: () => getInfo(nextId),
      staleTime: 60_000,
    })
      .then((i) => {
        if (!gone && i.state === "ready")
          engineRef.current?.prefetch(nextId, quality);
      })
      .catch(() => {});
    return () => {
      gone = true;
    };
  }, [singing, nextId, trackId, quality, qc]);

  const ask = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/tracks/${id}/sing`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Something went wrong");
      return data as SingInfo;
    },
    onSuccess: (d, id) => qc.setQueryData(infoKey(id), d),
  });
  const { mutate, isPending, error, variables } = ask;

  const status: SingStatus =
    !trackId || tooLong
      ? "unavailable"
      : !info
        ? isError
          ? "failed"
          : "checking"
        : info.state !== "ready"
          ? info.state
          : !shouldPlayAudio
            ? "elsewhere"
            : on && loadState?.trackId === trackId
              ? loadState.state
              : "ready";

  // Never let the vocals come back without a word.
  const missed =
    on &&
    !info?.instrumental &&
    (status === "missing" ||
      status === "preparing" ||
      status === "unavailable");
  useEffect(() => {
    if (missed && trackId)
      toast(
        "This song has no version without vocals yet, so it plays as normal.",
        {
          id: "sing-missed",
        },
      );
  }, [missed, trackId]);

  const value = useMemo<Sing>(
    () => ({
      status,
      on,
      setOn,
      warm,
      vocals,
      setVocals,
      blend,
      instrumental: !!info?.instrumental,
      request: info?.request,
      ask: () => trackId && mutate(trackId),
      asking: isPending,
      askError: variables === trackId ? (error?.message ?? null) : null,
    }),
    [
      status,
      on,
      setOn,
      warm,
      vocals,
      setVocals,
      blend,
      info?.instrumental,
      info?.request,
      mutate,
      trackId,
      isPending,
      error,
      variables,
    ],
  );
  return <SingContext.Provider value={value}>{children}</SingContext.Provider>;
}

export function useSing(): Sing {
  const sing = useContext(SingContext);
  if (!sing) throw new Error("useSing must be used within a SingProvider");
  return sing;
}
