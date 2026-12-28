"use client";

import { useSession } from "next-auth/react";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { AutoplayWarning } from "@/components/autoplay-warning";
import { WebScrobblerMetadata } from "@/components/web-scrobbler-metadata";
import { type AdBreakState, useAdBreaks } from "@/hooks/useAdBreaks";
import { type RemoteDevice, useDeviceSync } from "@/hooks/useDeviceSync";
import { useMediaSession } from "@/hooks/useMediaSession";
import { useNativePlayback } from "@/hooks/useNativePlayback";
import { useSettings } from "@/hooks/useSettings";
import { getNativeTrackFileSrc } from "@/lib/native-downloads";
import { getOfflineTrackBlob } from "@/lib/offline-storage";
import type { Track } from "@/types/track";

interface MusicPlayerContextType {
  // Current track state
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;

  // Playback control state
  isRepeat: boolean;
  isShuffle: boolean;
  repeatMode: "off" | "track" | "playlist";
  queue: Track[];
  currentIndex: number;
  /** Collection the queue was started from (album, playlist, mix…). */
  playbackContext: {
    type: "playlist" | "album" | "standalone" | "daily-mix" | "podcast" | null;
    id?: string;
    name?: string;
  };

  // Player actions
  playTrack: (
    track: Track,
    trackList?: Track[],
    context?: {
      type: "playlist" | "album" | "standalone" | "daily-mix" | "podcast";
      id?: string;
      name?: string;
    },
  ) => void;
  togglePlayPause: () => void;
  stopPlayback: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;

  // Navigation actions
  nextTrack: () => void;
  previousTrack: () => void;
  toggleRepeat: () => void;
  toggleShuffle: () => void;

  // Queue actions
  setQueue: (tracks: Track[], startIndex?: number) => void;
  /** Queue tracks right after the current one ("next") or at the end. */
  enqueue: (tracks: Track[], mode: "next" | "end") => void;

  // Audio element ref for components that need direct access
  audioRef: React.RefObject<HTMLAudioElement | null>;
  /** The track the audio element has loaded; lags behind `currentTrack`. */
  loadedTrackIdRef: React.RefObject<string | null>;

  // Utility functions
  isCurrentTrack: (trackId: string) => boolean;

  // Multi-device (Spotify Connect-style)
  deviceId: string;
  deviceName: string;
  activeDeviceId: string | null;
  isActiveDevice: boolean;
  devices: RemoteDevice[];
  transferPlayback: (toDeviceId: string) => void;
  claimPlayback: () => void;
  // Same-device multi-tab support
  tabId: string;
  isLeader: boolean;
  tabCount: number;
  shouldPlayAudio: boolean;
  /** Whether the live sync stream to the server is currently open. */
  syncConnected: boolean;

  /** A free-tier audio ad playing between songs (Serika Ads), or null. */
  adBreak: AdBreakState | null;
  /** Open the playing ad's link (counts the click). */
  openAd: () => void;

  // Autoplay protection
  isAutoplayBlocked: boolean;
  remoteBlockedDevices: string[];
  clearAutoplayBlock: () => void;
}

const MusicPlayerContext = createContext<MusicPlayerContextType | undefined>(
  undefined,
);

type SyncPublisher = (event: {
  type: string;
  fromDeviceId?: string;
  targetDeviceId?: string;
  payload?: unknown;
}) => unknown;

// State frames carry a window of the queue around the current track rather
// than the whole thing (playlists can run to hundreds of tracks). Matches the
// window the playTrack command already sends.
const QUEUE_WINDOW_BEFORE = 10;
const QUEUE_WINDOW_SIZE = 80;

// Utility function to shuffle array
/** Insert tracks after `currentIndex` ("next") or at the end of the queue. */
function insertIntoQueue(
  queue: Track[],
  currentIndex: number,
  tracks: Track[],
  mode: "next" | "end",
): Track[] {
  if (mode === "end" || currentIndex < 0) return [...queue, ...tracks];
  return [
    ...queue.slice(0, currentIndex + 1),
    ...tracks,
    ...queue.slice(currentIndex + 1),
  ];
}

function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export function MusicPlayerProvider({ children }: { children: ReactNode }) {
  const { data: session } = useSession();
  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const currentTimeRef = useRef(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(1);
  const [isMuted, setIsMuted] = useState(false);

  // Playback control state
  const [isRepeat, setIsRepeat] = useState(false);
  const [isShuffle, setIsShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<"off" | "track" | "playlist">(
    "off",
  );

  // Playback context - to know if we're in a playlist/album vs standalone
  const [playbackContext, setPlaybackContext] = useState<{
    type: "playlist" | "album" | "standalone" | "daily-mix" | "podcast" | null;
    id?: string;
    name?: string;
  }>({ type: null });
  const [queue, setQueueState] = useState<Track[]>([]);
  const [currentIndex, setCurrentIndex] = useState(-1);

  const audioRef = useRef<HTMLAudioElement>(null);
  const shouldAutoPlayRef = useRef<boolean>(false);
  const loadedTrackIdRef = useRef<string | null>(null);
  // Bumped to re-run the source loader when nothing else it depends on changed:
  // this tab just became the audio leader, or play was pressed on a current
  // track whose audio never loaded (e.g. state mirrored while another tab led).
  const [sourceReload, setSourceReload] = useState(0);
  const loadedObjectUrlRef = useRef<string | null>(null);

  // Multi-device sync state (declared early so effects can reference it)
  const [activeDeviceId, setActiveDeviceId] = useState<string | null>(null);
  const [isAutoplayBlocked, setIsAutoplayBlocked] = useState(false);
  const [remoteBlockedDevices, setRemoteBlockedDevices] = useState<string[]>(
    [],
  );

  const clearLoadedObjectUrl = useCallback(() => {
    if (loadedObjectUrlRef.current) {
      URL.revokeObjectURL(loadedObjectUrlRef.current);
      loadedObjectUrlRef.current = null;
    }
  }, []);
  const deviceIdRef = useRef<string>("");
  const pendingClaimRef = useRef<string | null>(null);
  const isActiveRef = useRef<boolean>(false);
  const handlingRemoteRef = useRef<boolean>(false);
  // Last state frame applied, per sending device.
  const lastStateFrameRef = useRef(new Map<string, { session?: string; seq: number }>());
  const tabIdRef = useRef<string>("");
  const isLeaderRef = useRef<boolean>(true);
  const syncPublishRef = useRef<SyncPublisher>(() => {});
  const deviceNameRef = useRef<string>("Unknown");

  // Helper to handle autoplay blocks. The sync refs are assigned after the
  // device-sync hook initializes, but playback effects need these callbacks
  // earlier in the component.
  const handleAutoplayBlock = useCallback(() => {
    setIsAutoplayBlocked(true);
    syncPublishRef.current({
      type: "autoplay-blocked",
      payload: { deviceName: deviceNameRef.current },
    });
  }, []);

  const handleAutoplayResolved = useCallback(() => {
    setIsAutoplayBlocked((wasBlocked) => {
      if (wasBlocked) {
        syncPublishRef.current({
          type: "autoplay-resolved",
          payload: { deviceName: deviceNameRef.current },
        });
      }
      return false;
    });
  }, []);

  // User settings (apply default volume once on hydration)
  const { settings } = useSettings();

  // Free-tier ad breaks: checked just before each new song loads.
  const pauseForAd = useCallback(() => audioRef.current?.pause(), []);
  const { adBreak, gate: adGate, openAd } = useAdBreaks({
    signedIn: !!session?.user,
    isPlaying,
    volume,
    isMuted,
    currentTime,
    track: currentTrack,
    onAdStart: pauseForAd,
  });
  const adGateRef = useRef(adGate);
  adGateRef.current = adGate;
  const appliedDefaultVolumeRef = useRef<boolean>(false);
  useEffect(() => {
    if (appliedDefaultVolumeRef.current) return;
    if (typeof settings?.defaultVolume === "number") {
      setVolumeState(settings.defaultVolume);
      setIsMuted(settings.defaultVolume === 0);
      appliedDefaultVolumeRef.current = true;
    }
  }, [settings?.defaultVolume]);

  // Function to fetch recommended tracks
  const fetchRecommendedTracks = useCallback(
    async (currentTrack: Track) => {
      try {
        console.log("🎯 Fetching recommended tracks...");
        const params = new URLSearchParams({
          limit: "10",
          offset: "0",
        });

        // Add genre filter if current track has a genre
        if (currentTrack.genre) {
          params.set("genre", currentTrack.genre);
        }

        const response = await fetch(`/api/tracks?${params}`);
        if (!response.ok) throw new Error("Failed to fetch recommendations");

        const data = await response.json();
        // Filter out the current track and any already in queue
        const recommendations = data.tracks
          .filter(
            (track: Track) =>
              track.id !== currentTrack.id &&
              !queue.find((queueTrack) => queueTrack.id === track.id),
          )
          .slice(0, 5); // Get top 5 recommendations

        console.log("✅ Found recommendations:", recommendations.length);
        return recommendations;
      } catch (error) {
        console.error("❌ Failed to fetch recommendations:", error);
        return [];
      }
    },
    [queue],
  );

  // Helper function for advancing to next track
  const handleNextTrack = useCallback(async () => {
    if (queue.length === 0) return;

    let nextIndex = currentIndex + 1;
    if (nextIndex >= queue.length) {
      // End of queue - decide what to do based on context and repeat mode
      if (
        repeatMode === "playlist" ||
        playbackContext.type === "playlist" ||
        playbackContext.type === "album"
      ) {
        // Loop playlist/album from the start
        console.log("🔄 Looping playlist/album from start");
        nextIndex = 0;
      } else {
        // Standalone playback - fetch recommendations and add to queue
        console.log("🎯 End of queue, fetching recommendations...");
        if (currentTrack) {
          const recommendations = await fetchRecommendedTracks(currentTrack);
          if (recommendations.length > 0) {
            console.log("➕ Adding recommendations to queue");
            const newQueue = [...queue, ...recommendations];
            setQueueState(newQueue);
            // Continue to first recommendation
            nextIndex = queue.length;
            // Update queue length check below
            setCurrentIndex(nextIndex);
            setCurrentTrack(newQueue[nextIndex]);
            setIsPlaying(true);
            shouldAutoPlayRef.current = true; // Mark for auto-play when ready
            return;
          } else {
            console.log("⏹️ No recommendations found, stopping playback");
            return; // No recommendations, stop playback
          }
        } else {
          return; // No current track, stop playback
        }
      }
    }

    // Normal queue navigation
    setCurrentIndex(nextIndex);
    setCurrentTrack(queue[nextIndex]);
    // Explicitly set isPlaying and shouldAutoPlay to ensure continuation
    setIsPlaying(true);
    shouldAutoPlayRef.current = true;
  }, [
    queue,
    currentIndex,
    repeatMode,
    playbackContext,
    currentTrack,
    fetchRecommendedTracks,
  ]);

  // Audio event handlers
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
      currentTimeRef.current = audio.currentTime;
    };
    const handleLoadedMetadata = () => setDuration(audio.duration);
    const handleEnded = () => {
      console.log("🔚 Track ended naturally");

      if (repeatMode === "track") {
        // Repeat current track
        console.log("🔁 Repeating current track");
        audio.currentTime = 0;
        setCurrentTime(0);
        const playPromise = audio.play();
        if (playPromise !== undefined) {
          playPromise.catch((error) => {
            console.error("❌ Repeat play failed:", error);
            if (error.name === "NotAllowedError") {
              handleAutoplayBlock();
            } else {
              setIsPlaying(false);
            }
          });
        }
        return;
      }

      // Auto-advance to next track if queue exists and not single track repeat
      if (queue.length > 1) {
        // We don't set setIsPlaying(false) here because we want to continue playing the next track
        handleNextTrack();
      } else {
        setIsPlaying(false);
      }
    };
    const handleCanPlay = () => {
      console.log("✅ Track can play");
    };
    const handleError = (e: Event) => {
      const audioError = (e.target as HTMLAudioElement)?.error;
      console.error("❌ Audio error:", {
        code: audioError?.code,
        message: audioError?.message,
        networkState: (e.target as HTMLAudioElement)?.networkState,
        readyState: (e.target as HTMLAudioElement)?.readyState,
      });
      setIsPlaying(false);
    };
    const handlePause = () => {
      console.log("⏸️ Audio paused");
    };
    const handlePlay = () => {
      console.log("▶️ Audio playing");
    };

    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("loadedmetadata", handleLoadedMetadata);
    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("canplay", handleCanPlay);
    audio.addEventListener("error", handleError);
    audio.addEventListener("pause", handlePause);
    audio.addEventListener("play", handlePlay);

    return () => {
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("loadedmetadata", handleLoadedMetadata);
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("canplay", handleCanPlay);
      audio.removeEventListener("error", handleError);
      audio.removeEventListener("pause", handlePause);
      audio.removeEventListener("play", handlePlay);
    };
  }, [handleNextTrack, queue.length, repeatMode, handleAutoplayBlock]);

  // Handle track changes
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!currentTrack) {
      if (audio.src) {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
      }
      loadedTrackIdRef.current = null;
      clearLoadedObjectUrl();
      return;
    }

    // If we are NOT the active device, never actually play audio locally.
    // The UI will still display the state mirrored from the active device.
    // Also, only the leader tab on the active device plays audio.
    if (activeDeviceId && activeDeviceId !== deviceIdRef.current) {
      if (audio.src) {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
        loadedTrackIdRef.current = null;
        clearLoadedObjectUrl();
      }
      return;
    }
    // Non-leader tabs don't play audio even on the active device
    if (!isLeaderRef.current) {
      if (audio.src) {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
        loadedTrackIdRef.current = null;
        clearLoadedObjectUrl();
      }
      return;
    }

    // Skip if src is already set for this track and we're just becoming active again.
    // Track IDs are more reliable than URL matching because offline sources are blob:
    // URLs or Capacitor file URLs.
    if (audio.src && loadedTrackIdRef.current === currentTrack.id) {
      if (Math.abs(audio.currentTime - currentTimeRef.current) > 1) {
        audio.currentTime = currentTimeRef.current;
      }

      if (shouldAutoPlayRef.current) {
        console.log("▶️ Resuming matched source:", currentTrack.title);
        shouldAutoPlayRef.current = false;
        audio.play().catch((error) => {
          console.error("❌ Resume play error:", error);
          if (error.name === "NotAllowedError") {
            handleAutoplayBlock();
          }
        });
      }
      return;
    }

    console.log("🔄 Loading new track:", currentTrack.title);
    console.log("🔗 Track ID:", currentTrack.id);
    // Reset current time immediately
    setCurrentTime(0);

    // Check if track has a valid file path
    if (!currentTrack.filePath) {
      console.error("❌ Track has no file path:", currentTrack.title);
      loadedTrackIdRef.current = null;
      clearLoadedObjectUrl();
      setIsPlaying(false);
      return;
    }

    let cancelled = false;

    // Set new audio source and load with cache-busting parameter
    const loadTrackSource = async () => {
      // Podcast episodes stream from the publisher; there's no local copy.
      if (currentTrack.streamUrl) {
        clearLoadedObjectUrl();
        audio.src = currentTrack.streamUrl.replace(/^http:\/\//i, "https://");
        loadedTrackIdRef.current = currentTrack.id;
        const resumeAt = currentTrack.resumeAt ?? 0;
        if (resumeAt > 0) {
          const seek = () => {
            if (loadedTrackIdRef.current !== currentTrack.id) return;
            if (!audio.duration || resumeAt < audio.duration - 5) {
              audio.currentTime = resumeAt;
              setCurrentTime(resumeAt);
            }
          };
          audio.addEventListener("loadedmetadata", seek, { once: true });
        }
        console.log("🎙️ Loading podcast episode:", currentTrack.title);
        audio.load();
        return;
      }

      // Free tier: an ad break may be due before this song (it plays on its
      // own element; this waits until it's over, or returns straight away).
      await adGateRef.current(currentTrack);
      if (cancelled) return;

      // Check for native/offline versions before falling back to the network.
      const nativeAudioSrc = await getNativeTrackFileSrc(currentTrack.id);
      const offlineBlob = nativeAudioSrc
        ? null
        : await getOfflineTrackBlob(currentTrack.id);
      if (cancelled) return;

      if (nativeAudioSrc) {
        console.log("📱 Playing from native storage:", currentTrack.title);
        clearLoadedObjectUrl();
        audio.src = nativeAudioSrc;
      } else if (offlineBlob) {
        console.log("📦 Playing from offline storage:", currentTrack.title);
        clearLoadedObjectUrl();
        const objectUrl = URL.createObjectURL(offlineBlob);
        loadedObjectUrlRef.current = objectUrl;
        audio.src = objectUrl;
      } else {
        clearLoadedObjectUrl();
        // Stream through our quality-aware endpoint, which 302-redirects to the
        // rendition matching the user's chosen quality (falls back to the
        // original when no renditions exist yet).
        const quality = settings.audioQuality || "auto";
        const audioSrc = `/api/tracks/${currentTrack.id}/stream?quality=${encodeURIComponent(
          quality,
        )}&t=${Date.now()}`;
        audio.src = audioSrc;
        console.log(
          `🌐 Loading track from network (${quality}):`,
          currentTrack.title,
        );
        console.log("🔗 Audio URL:", audioSrc);
      }

      loadedTrackIdRef.current = currentTrack.id;

      audio.load();
    };

    loadTrackSource();

    // Add event listener to handle when audio is ready to play
    const handleCanPlay = () => {
      console.log("✅ Audio ready to play (canplay catch)");

      // Safety: Double check that the loaded source still belongs to this track.
      if (loadedTrackIdRef.current !== currentTrack.id) {
        console.warn("⚠️ canplay fired for a stale track source, ignoring.");
        return;
      }

      // If we should be playing, start playing now that audio is ready
      if (shouldAutoPlayRef.current) {
        console.log("▶️ Auto-playing newly loaded track:", currentTrack.title);
        shouldAutoPlayRef.current = false; // Reset the flag
        const playPromise = audio.play();
        if (playPromise !== undefined) {
          playPromise.catch((error) => {
            console.error("❌ Auto-play failed:", error);
            if (error.name === "NotAllowedError") {
              handleAutoplayBlock();
            } else if (error.name !== "AbortError") {
              setIsPlaying(false);
            }
          });
        }
      }
      // Remove the event listener as it's only needed once per track load
      audio.removeEventListener("canplay", handleCanPlay);
    };

    audio.addEventListener("canplay", handleCanPlay);

    // Cleanup function to remove event listener if component unmounts or track changes
    return () => {
      cancelled = true;
      audio.removeEventListener("canplay", handleCanPlay);
    };
  }, [currentTrack, activeDeviceId, clearLoadedObjectUrl, handleAutoplayBlock, sourceReload]);

  useEffect(() => {
    return () => clearLoadedObjectUrl();
  }, [clearLoadedObjectUrl]);

  // Handle play/pause changes (for same track toggle, not new track loads)
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;

    // If we are NOT the active device, never actually play audio locally.
    // The UI will still display the state mirrored from the active device.
    // Also, only the leader tab on the active device plays audio.
    if (activeDeviceId && activeDeviceId !== deviceIdRef.current) {
      if (!audio.paused) audio.pause();
      return;
    }
    // Non-leader tabs don't play audio even on the active device
    if (!isLeaderRef.current) {
      if (!audio.paused) audio.pause();
      return;
    }

    if (isPlaying) {
      // Only try to play if the audio source is already loaded and ready
      // This handles resume/play for already loaded tracks
      if (audio.src && audio.readyState >= 2) {
        // HAVE_CURRENT_DATA or better
        // CRITICAL: Ensure the current audio src matches the intended track
        // to avoid playing the old track during a transition race condition.
        if (loadedTrackIdRef.current !== currentTrack.id) {
          console.warn("⏳ isPlaying TRUE but track source is still loading.");
          return;
        }

        console.log("▶️ Resuming/playing current track:", currentTrack.title);
        const playPromise = audio.play();
        if (playPromise !== undefined) {
          playPromise
            .then(() => {
              console.log("✅ Play/resume successful");
              handleAutoplayResolved();
            })
            .catch((error) => {
              console.error("❌ Play/resume failed:", error);
              if (error.name === "NotAllowedError") {
                handleAutoplayBlock();
              } else if (error.name !== "AbortError") {
                setIsPlaying(false);
              }
            });
        }
      }
      // For newly loaded tracks, play is handled in the canplaythrough event
    } else {
      console.log("⏸️ Pausing...");
      audio.pause();
    }
  }, [
    isPlaying,
    currentTrack,
    activeDeviceId,
    handleAutoplayBlock,
    handleAutoplayResolved,
    sourceReload,
  ]);

  // Handle volume changes
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    audio.volume = isMuted ? 0 : volume;
  }, [volume, isMuted]);

  // ============================================================
  // Multi-device sync (Spotify Connect-style)
  // ============================================================
  // (state declared earlier so effects can read it)

  // Handle incoming sync events (from other devices via SSE)
  const handleSyncEvent = useCallback(
    (event: {
      type: string;
      fromDeviceId?: string;
      targetDeviceId?: string;
      payload?: unknown;
    }) => {
      if (!event.fromDeviceId || event.fromDeviceId === deviceIdRef.current) {
        // ignore our own echoes
        if (event.type !== "device-list" && event.type !== "disconnect") return;
      }

      if (event.type === "autoplay-blocked") {
        const payload = event.payload as { deviceName: string };
        setRemoteBlockedDevices((prev) =>
          prev.includes(payload.deviceName)
            ? prev
            : [...prev, payload.deviceName],
        );
        return;
      }

      if (event.type === "autoplay-resolved") {
        const payload = event.payload as { deviceName: string };
        setRemoteBlockedDevices((prev) =>
          prev.filter((name) => name !== payload.deviceName),
        );
        return;
      }

      if (event.type === "claim") {
        const fromDeviceId = event.fromDeviceId;
        if (!fromDeviceId) return;
        const payload = event.payload as { deviceName: string };
        setActiveDeviceId(fromDeviceId);
        if (fromDeviceId !== deviceIdRef.current) {
          // Another device took over - stop our audio immediately
          const audio = audioRef.current;
          if (audio) {
            audio.pause();
          }
          setIsPlaying(false);
          isActiveRef.current = false;
          console.log(`📻 Playback transferred to "${payload?.deviceName}"`);
        }
        return;
      }

      if (
        event.type === "state" &&
        event.fromDeviceId !== deviceIdRef.current
      ) {
        // We are a controller - mirror the active device's state for display
        const p = event.payload as {
          session?: string;
          seq?: number;
          trackId: string | null;
          currentTrack: Track | null;
          isPlaying: boolean;
          currentTime: number;
          duration: number;
          queue: Track[];
          currentIndex: number;
          shuffle?: boolean;
          repeatMode?: "off" | "track" | "playlist";
          activeDeviceId: string;
        };

        // Drop frames older than one already applied from the same page load
        // of that device; a stale frame would flip us back to the old track.
        if (typeof p.seq === "number" && event.fromDeviceId) {
          const last = lastStateFrameRef.current.get(event.fromDeviceId);
          if (last && last.session === p.session && p.seq <= last.seq) return;
          lastStateFrameRef.current.set(event.fromDeviceId, {
            session: p.session,
            seq: p.seq,
          });
        }

        handlingRemoteRef.current = true;
        setActiveDeviceId(p.activeDeviceId);
        setIsPlaying(p.isPlaying);
        setCurrentTime(p.currentTime);
        currentTimeRef.current = p.currentTime;
        setDuration(p.duration);
        if (p.currentTrack) setCurrentTrack(p.currentTrack);
        if (Array.isArray(p.queue)) setQueueState(p.queue);
        if (typeof p.currentIndex === "number") setCurrentIndex(p.currentIndex);
        if (typeof p.shuffle === "boolean") setIsShuffle(p.shuffle);
        if (p.repeatMode === "off" || p.repeatMode === "track" || p.repeatMode === "playlist") {
          setRepeatMode(p.repeatMode);
          setIsRepeat(p.repeatMode !== "off");
        }
        handlingRemoteRef.current = false;
        return;
      }

      if (event.type === "command") {
        const payload = event.payload as {
          action: string;
          seconds?: number;
          volume?: number;
          trackId?: string;
          queue?: Track[];
          index?: number;
          mode?: string;
          tracks?: Track[];
        };

        // Allow remote device to trigger claim directly
        if (
          payload.action === "claim" &&
          event.targetDeviceId === deviceIdRef.current
        ) {
          const id = deviceIdRef.current;
          if (!id) return;

          syncPublishRef.current({
            type: "claim",
            payload: { deviceName: deviceNameRef.current },
          });
          setActiveDeviceId(id);

          if (audioRef.current) {
            if (
              Math.abs(audioRef.current.currentTime - currentTimeRef.current) >
              1
            ) {
              audioRef.current.currentTime = currentTimeRef.current;
            }
          }

          if (isPlaying) {
            shouldAutoPlayRef.current = true;
          }
          return;
        }

        if (!isActiveRef.current) return;

        const audio = audioRef.current;
        switch (payload.action) {
          case "play":
            setIsPlaying(true);
            break;
          case "pause":
            setIsPlaying(false);
            break;
          case "toggle":
            setIsPlaying((prev) => !prev);
            break;
          case "next":
            handleNextTrack();
            break;
          case "previous":
            // previousTrack defined later; replicate inline behavior
            setCurrentIndex((prev) => {
              const prevIndex = prev - 1;
              if (prevIndex < 0) return prev;
              const t = queue[prevIndex];
              if (t) {
                setCurrentTrack(t);
                setIsPlaying(true);
                shouldAutoPlayRef.current = true;
              }
              return prevIndex;
            });
            break;
          case "seek":
            if (audio && typeof payload.seconds === "number") {
              audio.currentTime = payload.seconds;
              setCurrentTime(payload.seconds);
            }
            break;
          case "setVolume":
            if (typeof payload.volume === "number") {
              setVolumeState(payload.volume);
              setIsMuted(payload.volume === 0);
            }
            break;
          case "playTrack": {
            const id = payload.trackId;
            if (!id) break;
            const incoming = payload.queue;
            const startAt = payload.index ?? 0;
            if (incoming && incoming.length > 0) {
              const idx = incoming.findIndex((t) => t.id === id);
              setQueueState(incoming);
              setCurrentIndex(idx >= 0 ? idx : startAt);
              setCurrentTrack(incoming[idx >= 0 ? idx : startAt] ?? incoming[0]);
              setIsPlaying(true);
              shouldAutoPlayRef.current = true;
              break;
            }
            fetch(`/api/tracks/${id}`)
              .then((r) => (r.ok ? r.json() : null))
              .then((track: Track | null) => {
                if (!track) return;
                setQueueState([track]);
                setCurrentIndex(0);
                setCurrentTrack(track);
                setIsPlaying(true);
                shouldAutoPlayRef.current = true;
              })
              .catch((err) =>
                console.error("Remote playTrack fetch failed:", err),
              );
            break;
          }
          case "enqueue": {
            const tracks = payload.tracks;
            if (!tracks?.length) break;
            const mode = payload.mode === "next" ? "next" : "end";
            if (!currentTrackRef.current) {
              setQueueState(tracks);
              setCurrentIndex(0);
              setCurrentTrack(tracks[0]);
              setIsPlaying(true);
              shouldAutoPlayRef.current = true;
              break;
            }
            setQueueState((prev) =>
              insertIntoQueue(
                prev,
                prev.findIndex((t) => t.id === currentTrackRef.current?.id),
                tracks,
                mode,
              ),
            );
            break;
          }
          case "shuffle":
            setIsShuffle((prev) => {
              const next = !prev;
              if (next && queue.length > 1 && currentTrackRef.current) {
                const current = currentTrackRef.current;
                const at = queue.findIndex((t) => t.id === current.id);
                const remaining = at >= 0 ? queue.slice(at + 1) : queue.filter((t) => t.id !== current.id);
                const previous = at >= 0 ? queue.slice(0, at) : [];
                const rebuilt = [
                  ...shuffleArray(previous),
                  current,
                  ...shuffleArray(remaining),
                ];
                setQueueState(rebuilt);
                setCurrentIndex(rebuilt.findIndex((t) => t.id === current.id));
              }
              return next;
            });
            break;
          case "setRepeat": {
            const mode =
              payload.mode === "track" || payload.mode === "playlist" || payload.mode === "off"
                ? payload.mode
                : payload.mode === "one"
                  ? "track"
                  : payload.mode === "all"
                    ? "playlist"
                    : "off";
            setRepeatMode(mode);
            setIsRepeat(mode !== "off");
            break;
          }
          default:
            break;
        }
      }
    },
    [handleNextTrack, isPlaying, queue],
  );

  const {
    deviceId,
    deviceName,
    devices,
    publish: syncPublish,
    connected: syncConnected,
    isLeader,
    claimLeadership,
    tabId,
    tabCount,
  } = useDeviceSync(handleSyncEvent);
  deviceIdRef.current = deviceId;
  deviceNameRef.current = deviceName;
  syncPublishRef.current = syncPublish;
  tabIdRef.current = tabId;
  isLeaderRef.current = isLeader;

  // Leadership moved: the new leader loads whatever is current (the loader
  // skipped it while it wasn't leader) and the old one releases its audio.
  useEffect(() => {
    setSourceReload((n) => n + 1);
  }, [isLeader]);

  /** The tab the listener is using takes over audio from any other tab. */
  const takeOverTab = useCallback(() => {
    if (!isLeaderRef.current) claimLeadership();
  }, [claimLeadership]);

  const isActiveDevice = activeDeviceId === deviceId && !!deviceId;
  isActiveRef.current = isActiveDevice;
  // Once an active device is resolved (by us or another device), the in-flight
  // claim guard is cleared so future hand-offs can claim again.
  if (activeDeviceId) pendingClaimRef.current = null;
  // Only leader tab plays audio (prevents multiple tabs playing simultaneously)
  const shouldPlayAudio = isActiveDevice && isLeader;

  // Initialize active device from DB device list when connecting for first time
  useEffect(() => {
    if (!deviceId) return;
    // If no device is currently active across the account, leave it unset until
    // a user action. If a device is active, reflect it.
    const active = devices.find((d) => d.isActive);
    if (active && active.id !== activeDeviceId) {
      setActiveDeviceId(active.id);
    }
  }, [devices, deviceId, activeDeviceId]);

  // Broadcast our state periodically while active
  const currentTrackRef = useRef<Track | null>(null);
  currentTrackRef.current = currentTrack;
  // Per-page-load id + counter so controllers can drop stale or out-of-order
  // frames (and accept a fresh sequence after this page reloads).
  const stateSessionRef = useRef(Math.random().toString(36).slice(2, 10));
  const stateSeqRef = useRef(0);

  const publishState = useCallback(() => {
    if (!deviceId) return Promise.resolve(false);
    const start = Math.max(0, currentIndex - QUEUE_WINDOW_BEFORE);
    stateSeqRef.current += 1;
    return syncPublish({
      type: "state",
      payload: {
        session: stateSessionRef.current,
        seq: stateSeqRef.current,
        trackId: currentTrackRef.current?.id ?? null,
        currentTrack: currentTrackRef.current,
        isPlaying,
        currentTime: currentTimeRef.current,
        duration,
        queue: queue.slice(start, start + QUEUE_WINDOW_SIZE),
        currentIndex: currentIndex - start,
        shuffle: isShuffle,
        repeatMode,
        activeDeviceId: deviceId,
      },
    });
  }, [deviceId, currentIndex, queue, isPlaying, duration, isShuffle, repeatMode, syncPublish]);

  useEffect(() => {
    // Only the tab that actually outputs audio speaks for this device.
    if (!isActiveDevice || !deviceId || !isLeader) return;
    const broadcast = () => {
      void publishState();
    };
    // Immediately on any meaningful change (track, play state, queue...),
    // then on an interval to keep controllers' seek bars in step. Position
    // comes from a ref so playback progress alone doesn't re-run this.
    broadcast();
    const interval = window.setInterval(broadcast, isPlaying ? 1000 : 3000);
    // Broadcast immediately when tab becomes visible again (e.g. after
    // background suspension) so other devices get fresh state without
    // waiting up to 1.5s for the next interval tick.
    const onVisible = () => {
      if (document.visibilityState === "visible") broadcast();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [isActiveDevice, isLeader, deviceId, isPlaying, publishState]);

  const claimPlayback = useCallback(() => {
    if (!deviceId) return;
    syncPublish({
      type: "claim",
      payload: { deviceName },
    });
    setActiveDeviceId(deviceId);

    // When claiming, we immediately want to auto-play so audio resumes,
    // unless we were explicitly paused before.
    if (audioRef.current) {
      if (Math.abs(audioRef.current.currentTime - currentTimeRef.current) > 1) {
        audioRef.current.currentTime = currentTimeRef.current;
      }
    }

    if (isPlaying) {
      shouldAutoPlayRef.current = true;
    }
  }, [deviceId, deviceName, syncPublish, isPlaying]);

  const clearAutoplayBlock = useCallback(() => {
    setIsAutoplayBlocked(false);
    // Try to play again - this call should be triggered by a user interaction
    if (isPlaying && audioRef.current) {
      audioRef.current
        .play()
        .then(() => {
          handleAutoplayResolved();
        })
        .catch((e) => {
          console.error("❌ Retry after interaction failed:", e);
          if (e.name === "NotAllowedError") {
            handleAutoplayBlock();
          }
        });
    }
  }, [isPlaying, handleAutoplayResolved, handleAutoplayBlock]);

  const transferPlayback = useCallback(
    async (toDeviceId: string) => {
      if (!deviceId) return;
      // Send one final state frame so the target has the latest position and
      // queue, and wait for it so the claim below can't overtake it.
      if (isActiveDevice) {
        await publishState();
      }
      // Directly tell the target device to claim playback
      syncPublish({
        type: "command",
        targetDeviceId: toDeviceId,
        payload: { action: "claim" },
      });
    },
    [deviceId, syncPublish, isActiveDevice, publishState],
  );

  // React to a dedicated "transfer" command (handled above could be extended)
  // NOTE: simpler path — the settings UI will directly open that device and
  // the user will hit "Play here" there. We surface devices, not remote-claim.

  const playTrackLocal = useCallback(
    (
      track: Track,
      trackList?: Track[],
      context?: {
        type: "playlist" | "album" | "standalone" | "daily-mix" | "podcast";
        id?: string;
        name?: string;
      },
    ) => {
      console.log("🎵 Playing track:", track.title, "by", track.artist.name);

      // Set playback context
      if (context) {
        setPlaybackContext(context);
      } else if (trackList && trackList.length > 1) {
        // Infer context from trackList
        setPlaybackContext({ type: "standalone" });
      } else {
        setPlaybackContext({ type: "standalone" });
      }

      // Check system settings for Anonymous Playback and Email Verification
      fetch("/api/settings/public")
        .then((res) => res.json())
        .then((data) => {
          const sys = data.settings || {};
          const allowAnon =
            sys.ALLOW_ANONYMOUS_PLAYBACK !== "false" &&
            sys.allow_anonymous_playback !== "false";
          const reqEmail =
            sys.REQUIRE_EMAIL_VERIFICATION === "true" ||
            sys.require_email_verification === "true";

          if (!session?.user && !allowAnon) {
            toast.error("Guest Playback Disabled", {
              description:
                "Public audio streaming is disabled by system administrator. Please log in to listen.",
              action: {
                label: "Log in",
                onClick: () => {
                  window.location.href = "/login";
                },
              },
            });
            return;
          }

          if (
            session?.user &&
            reqEmail &&
            !(session.user as any)?.emailVerified
          ) {
            toast.error("Email Verification Required", {
              description:
                "Email verification is required by system administrator before playing tracks.",
            });
            return;
          }
        })
        .catch(() => {});

      // Check if track has a file path (restricted for logged-out users)
      if (!track.filePath) {
        toast.error("Authentication Required", {
          description:
            "Please log in to listen to full tracks and create playlists.",
          action: {
            label: "Log in",
            onClick: () => {
              window.location.href = "/login";
            },
          },
        });
        return;
      }

      if (currentTrack?.id === track.id) {
        // If it's the same track, toggle play/pause — unless its audio never
        // loaded here, in which case "play" has to load it first.
        if (!isPlaying && loadedTrackIdRef.current !== track.id) {
          shouldAutoPlayRef.current = true;
          setSourceReload((n) => n + 1);
        }
        setIsPlaying(!isPlaying);
      } else {
        // New track - set up queue if provided
        if (trackList && trackList.length > 0) {
          const trackIndex = trackList.findIndex((t) => t.id === track.id);
          if (trackIndex !== -1) {
            if (isShuffle) {
              // Create shuffled queue but ensure current track is at index 0
              const shuffledTracks = shuffleArray([...trackList]);
              const currentTrackInShuffled = shuffledTracks.findIndex(
                (t) => t.id === track.id,
              );
              if (currentTrackInShuffled !== -1) {
                // Swap current track to position 0
                [shuffledTracks[0], shuffledTracks[currentTrackInShuffled]] = [
                  shuffledTracks[currentTrackInShuffled],
                  shuffledTracks[0],
                ];
              }
              setQueueState(shuffledTracks);
              setCurrentIndex(0);
            } else {
              setQueueState(trackList);
              setCurrentIndex(trackIndex);
            }
          }
        } else if (queue.length === 0) {
          // If no queue exists, create a single-track queue
          setQueueState([track]);
          setCurrentIndex(0);
        } else {
          // Update current index in existing queue
          const existingIndex = queue.findIndex((t) => t.id === track.id);
          if (existingIndex !== -1) {
            setCurrentIndex(existingIndex);
          } else {
            // Track not in queue, add it and play
            setQueueState([...queue, track]);
            setCurrentIndex(queue.length);
          }
        }

        setCurrentTrack(track);
        setIsPlaying(true);
        shouldAutoPlayRef.current = true; // Mark for auto-play when ready
      }
    },
    [currentTrack, isPlaying, queue, isShuffle],
  );

  const togglePlayPauseLocal = useCallback(() => {
    if (!isPlaying && currentTrack && loadedTrackIdRef.current !== currentTrack.id) {
      shouldAutoPlayRef.current = true;
      setSourceReload((n) => n + 1);
    }
    setIsPlaying(!isPlaying);
  }, [isPlaying, currentTrack]);

  const stopPlayback = useCallback(() => {
    setIsPlaying(false);
    setCurrentTrack(null);
  }, []);

  const seekToLocal = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (audio) {
      audio.currentTime = seconds;
      setCurrentTime(seconds);
    }
  }, []);

  const setVolumeLocal = useCallback((newVolume: number) => {
    setVolumeState(newVolume);
    setIsMuted(newVolume === 0);
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted(!isMuted);
  }, [isMuted]);

  const isCurrentTrack = useCallback(
    (trackId: string) => {
      return currentTrack?.id === trackId;
    },
    [currentTrack],
  );

  // Navigation functions
  const nextTrackLocal = useCallback(() => {
    handleNextTrack();
  }, [handleNextTrack]);

  const previousTrackLocal = useCallback(() => {
    if (queue.length === 0) return;

    // If we're at the beginning, decide what to do based on repeat setting
    let prevIndex = currentIndex - 1;
    if (prevIndex < 0) {
      if (repeatMode === "playlist") {
        prevIndex = queue.length - 1; // Go to last track if playlist repeat is on
      } else {
        return; // Do nothing if no repeat or only track repeat
      }
    }

    setCurrentIndex(prevIndex);
    setCurrentTrack(queue[prevIndex]);
    setIsPlaying(true);
    shouldAutoPlayRef.current = true; // Mark for auto-play when ready
  }, [queue, currentIndex, repeatMode]);

  // -------- Sync-aware public action wrappers --------
  // Any action fires locally if this device is active (or becomes active), else
  // it's sent as a remote command to the active device.

  const ensureActiveDeviceIfNone = useCallback(() => {
    if (activeDeviceId) return activeDeviceId;
    // A claim is already in flight (set synchronously) — don't publish twice.
    // This prevents the double-claim race where rapid actions each fired their
    // own claim before `activeDeviceId` state had updated.
    if (pendingClaimRef.current) return pendingClaimRef.current;
    if (deviceId) {
      pendingClaimRef.current = deviceId;
      syncPublish({ type: "claim", payload: { deviceName } });
      setActiveDeviceId(deviceId);
    }
    return deviceId;
  }, [activeDeviceId, deviceId, deviceName, syncPublish]);

  const playTrack = useCallback<MusicPlayerContextType["playTrack"]>(
    (track, trackList, context) => {
      const target = ensureActiveDeviceIfNone();
      if (target && target !== deviceId) {
        const list = trackList && trackList.length > 0 ? trackList : [track];
        const index = Math.max(0, list.findIndex((t) => t.id === track.id));
        const windowSize = 80;
        const start = Math.max(0, index - 10);
        const windowed = list.slice(start, start + windowSize);
        const windowIndex = windowed.findIndex((t) => t.id === track.id);
        syncPublish({
          type: "command",
          targetDeviceId: target,
          payload: {
            action: "playTrack",
            trackId: track.id,
            queue: windowed,
            index: windowIndex >= 0 ? windowIndex : 0,
          },
        });
        return;
      }
      takeOverTab();
      playTrackLocal(track, trackList, context);
    },
    [ensureActiveDeviceIfNone, deviceId, syncPublish, playTrackLocal, takeOverTab],
  );

  const togglePlayPause = useCallback(() => {
    const target = ensureActiveDeviceIfNone();
    if (target && target !== deviceId) {
      syncPublish({
        type: "command",
        targetDeviceId: target,
        payload: { action: "toggle" },
      });
      return;
    }
    takeOverTab();
    togglePlayPauseLocal();
  }, [ensureActiveDeviceIfNone, deviceId, syncPublish, togglePlayPauseLocal, takeOverTab]);

  const seekTo = useCallback(
    (seconds: number) => {
      const target = ensureActiveDeviceIfNone();
      if (target && target !== deviceId) {
        syncPublish({
          type: "command",
          targetDeviceId: target,
          payload: { action: "seek", seconds },
        });
        setCurrentTime(seconds);
        return;
      }
      seekToLocal(seconds);
    },
    [ensureActiveDeviceIfNone, deviceId, syncPublish, seekToLocal],
  );

  const setVolume = useCallback(
    (newVolume: number) => {
      // Volume is device-local by default; only forward if controlling remote
      if (activeDeviceId && activeDeviceId !== deviceId) {
        syncPublish({
          type: "command",
          targetDeviceId: activeDeviceId,
          payload: { action: "setVolume", volume: newVolume },
        });
        setVolumeState(newVolume);
        setIsMuted(newVolume === 0);
        return;
      }
      setVolumeLocal(newVolume);
    },
    [activeDeviceId, deviceId, syncPublish, setVolumeLocal],
  );

  const nextTrack = useCallback(() => {
    const target = ensureActiveDeviceIfNone();
    if (target && target !== deviceId) {
      syncPublish({
        type: "command",
        targetDeviceId: target,
        payload: { action: "next" },
      });
      return;
    }
    nextTrackLocal();
  }, [ensureActiveDeviceIfNone, deviceId, syncPublish, nextTrackLocal]);

  const previousTrack = useCallback(() => {
    const target = ensureActiveDeviceIfNone();
    if (target && target !== deviceId) {
      syncPublish({
        type: "command",
        targetDeviceId: target,
        payload: { action: "previous" },
      });
      return;
    }
    previousTrackLocal();
  }, [ensureActiveDeviceIfNone, deviceId, syncPublish, previousTrackLocal]);

  const toggleRepeat = useCallback(() => {
    const nextMode =
      repeatMode === "off"
        ? "track"
        : repeatMode === "track"
          ? "playlist"
          : "off";
    const target = ensureActiveDeviceIfNone();
    if (target && target !== deviceId) {
      syncPublish({
        type: "command",
        targetDeviceId: target,
        payload: { action: "setRepeat", mode: nextMode },
      });
    }
    setRepeatMode(nextMode);
    setIsRepeat(nextMode !== "off");
  }, [repeatMode, ensureActiveDeviceIfNone, deviceId, syncPublish]);

  const toggleShuffle = useCallback(() => {
    const target = ensureActiveDeviceIfNone();
    if (target && target !== deviceId) {
      syncPublish({
        type: "command",
        targetDeviceId: target,
        payload: { action: "shuffle" },
      });
      setIsShuffle((prev) => !prev);
      return;
    }
    const newShuffleState = !isShuffle;
    setIsShuffle(newShuffleState);

    if (queue.length > 1 && currentTrack) {
      if (newShuffleState) {
        // Enable shuffle - randomize remaining tracks after current
        const currentTrackItem = currentTrack;
        const remainingTracks = queue.slice(currentIndex + 1);
        const previousTracks = queue.slice(0, currentIndex);

        const shuffledRemaining = shuffleArray(remainingTracks);
        const shuffledPrevious = shuffleArray(previousTracks);

        // Rebuild queue: shuffled previous + current + shuffled remaining
        const newQueue = [
          ...shuffledPrevious,
          currentTrackItem,
          ...shuffledRemaining,
        ];

        setQueueState(newQueue);
        setCurrentIndex(shuffledPrevious.length); // Current track position in new queue
      } else {
        // Disable shuffle - keep current order for now
        // In a more advanced implementation, you could restore the original order
        console.log("🔀 Shuffle disabled - keeping current queue order");
      }
    }
  }, [isShuffle, queue, currentTrack, currentIndex, ensureActiveDeviceIfNone, deviceId, syncPublish]);

  const setQueue = useCallback((tracks: Track[], startIndex: number = 0) => {
    setQueueState(tracks);
    setCurrentIndex(startIndex);
    if (tracks.length > 0 && startIndex < tracks.length) {
      setCurrentTrack(tracks[startIndex]);
      shouldAutoPlayRef.current = true; // Mark for auto-play when ready
    }
  }, []);

  const enqueue = useCallback<MusicPlayerContextType["enqueue"]>(
    (tracks, mode) => {
      if (tracks.length === 0) return;
      const target = ensureActiveDeviceIfNone();
      if (target && target !== deviceId) {
        syncPublish({
          type: "command",
          targetDeviceId: target,
          payload: { action: "enqueue", tracks: tracks.slice(0, 80), mode },
        });
        return;
      }
      if (!currentTrack) {
        setQueueState(tracks);
        setCurrentIndex(0);
        setCurrentTrack(tracks[0]);
        setIsPlaying(true);
        shouldAutoPlayRef.current = true;
        return;
      }
      setQueueState((prev) => insertIntoQueue(prev, currentIndex, tracks, mode));
    },
    [currentTrack, currentIndex, ensureActiveDeviceIfNone, deviceId, syncPublish],
  );

  // Media Session API integration for browser controls and notifications
  useMediaSession({
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    onPlay: () => setIsPlaying(true),
    onPause: () => setIsPlaying(false),
    onNextTrack: nextTrack,
    onPreviousTrack: previousTrack,
    onSeekTo: seekTo,
    onStop: () => setIsPlaying(false),
  });

  // Podcast episodes: save the listening position (every 15s while playing,
  // and on pause / track change) so they resume and show as played.
  const saveEpisodeProgress = useCallback(
    (episodeId: string, position: number, completed?: boolean) => {
      if (!session?.user?.id) return;
      fetch(`/api/podcasts/episodes/${episodeId}/progress`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        body: JSON.stringify({ position: Math.floor(position), completed }),
      }).catch(() => {});
    },
    [session?.user?.id],
  );
  useEffect(() => {
    const episodeId = currentTrack?.podcast?.episodeId;
    const audio = audioRef.current;
    if (!episodeId || !audio) return;
    if (activeDeviceId && activeDeviceId !== deviceIdRef.current) return;
    const save = () => {
      if (loadedTrackIdRef.current !== currentTrack?.id) return;
      if (audio.currentTime > 0) saveEpisodeProgress(episodeId, audio.currentTime);
    };
    const onEnded = () => saveEpisodeProgress(episodeId, audio.duration || 0, true);
    audio.addEventListener("ended", onEnded);
    if (!isPlaying) {
      save();
      return () => audio.removeEventListener("ended", onEnded);
    }
    const timer = setInterval(save, 15_000);
    return () => {
      clearInterval(timer);
      audio.removeEventListener("ended", onEnded);
      if (!audio.ended) save();
    };
  }, [currentTrack, isPlaying, activeDeviceId, saveEpisodeProgress]);

  // Track play tracking: record to listening history + increment playCount
  const lastRecordedTrackIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!currentTrack || !isPlaying) return;
    if (!session?.user?.id) return;
    if (currentTrack.podcast) return; // episodes save progress instead
    if (settings.privateSession) return; // asked not to be recorded
    if (lastRecordedTrackIdRef.current === currentTrack.id) return;

    lastRecordedTrackIdRef.current = currentTrack.id;

    fetch("/api/track/play", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        trackId: currentTrack.id,
        duration: currentTrack.duration,
        context: playbackContext,
      }),
    }).catch((err) => console.error("Failed to record play:", err));
  }, [currentTrack, isPlaying, session?.user?.id, playbackContext, settings.privateSession]);

  useNativePlayback({
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    queueLength: queue.length,
    currentIndex,
    enabled: shouldPlayAudio,
    onPlay: () => setIsPlaying(true),
    onPause: () => setIsPlaying(false),
    onNextTrack: nextTrack,
    onPreviousTrack: previousTrack,
    onSeekTo: seekTo,
    onStop: stopPlayback,
  });

  const value: MusicPlayerContextType = {
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    volume,
    isMuted,
    isRepeat,
    isShuffle,
    repeatMode,
    queue,
    currentIndex,
    playbackContext,
    playTrack,
    togglePlayPause,
    stopPlayback,
    seekTo,
    setVolume,
    toggleMute,
    nextTrack,
    previousTrack,
    // Sync fields
    deviceId,
    deviceName,
    activeDeviceId,
    isActiveDevice,
    devices,
    transferPlayback,
    claimPlayback,
    // Same-device multi-tab support
    tabId,
    isLeader,
    tabCount,
    shouldPlayAudio,
    syncConnected,
    toggleRepeat,
    toggleShuffle,
    setQueue,
    enqueue,
    audioRef,
    loadedTrackIdRef,
    isCurrentTrack,
    isAutoplayBlocked,
    remoteBlockedDevices,
    clearAutoplayBlock,
    adBreak,
    openAd,
  };

  return (
    <MusicPlayerContext.Provider value={value}>
      {/* Global audio element */}
      <audio ref={audioRef} aria-label="Music player">
        <track kind="captions" />
      </audio>

      {/* Web Scrobbler metadata for Last.fm scrobbling */}
      <WebScrobblerMetadata
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
      />

      <AutoplayWarning />

      {children}
    </MusicPlayerContext.Provider>
  );
}

export function useMusicPlayer() {
  const context = useContext(MusicPlayerContext);
  if (context === undefined) {
    throw new Error("useMusicPlayer must be used within a MusicPlayerProvider");
  }
  return context;
}

export default MusicPlayerContext;
