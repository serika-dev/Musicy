"use client";

import { useCallback } from "react";
import { useMusicPlayer } from "@/contexts/music-player-context";
import type { Track } from "@/types/track";

type ContextType = "playlist" | "album" | "daily-mix";

/**
 * Play actions shared by the home page's tiles and cards. Each one loads the
 * collection's tracks on demand, so the page doesn't fetch what isn't played.
 */
export function useHomePlayback() {
  const {
    playTrack,
    togglePlayPause,
    isPlaying,
    playbackContext,
    currentTrack,
  } = useMusicPlayer();

  /** Whether this collection is the one playing right now. */
  const isPlayingContext = useCallback(
    (type: ContextType, id: string) =>
      !!currentTrack &&
      isPlaying &&
      playbackContext?.type === type &&
      playbackContext?.id === id,
    [currentTrack, isPlaying, playbackContext],
  );

  /** Play an album from the start, or from `startTrackId` (resume). */
  const playAlbum = useCallback(
    async (albumId: string, startTrackId?: string) => {
      const res = await fetch(`/api/albums/${albumId}`);
      if (!res.ok) return;
      const album = await res.json();
      const tracks: Track[] = album.tracks ?? [];
      if (tracks.length === 0) return;
      const start =
        (startTrackId && tracks.find((t) => t.id === startTrackId)) ||
        tracks[0];
      playTrack(start, tracks, {
        type: "album",
        id: album.id,
        name: album.title,
      });
    },
    [playTrack],
  );

  const playPlaylist = useCallback(
    async (playlistId: string, name: string) => {
      const res = await fetch(`/api/playlists/${playlistId}/tracks`);
      if (!res.ok) return;
      const data = await res.json();
      const tracks: Track[] = data.tracks ?? [];
      if (tracks.length === 0) return;
      playTrack(tracks[0], tracks, { type: "playlist", id: playlistId, name });
    },
    [playTrack],
  );

  const playMix = useCallback(
    (mix: { id: string; name: string; tracks?: unknown[] }) => {
      const tracks = (mix.tracks ?? []) as Track[];
      if (tracks.length === 0) return;
      playTrack(tracks[0], tracks, {
        type: "daily-mix",
        id: mix.id,
        name: mix.name,
      });
    },
    [playTrack],
  );

  const playLiked = useCallback(async () => {
    const res = await fetch("/api/user/liked-songs?limit=50");
    if (!res.ok) return;
    const data = await res.json();
    const tracks: Track[] = data.tracks ?? [];
    if (tracks.length > 0) playTrack(tracks[0], tracks);
  }, [playTrack]);

  return {
    playTrack,
    togglePlayPause,
    isPlayingContext,
    playAlbum,
    playPlaylist,
    playMix,
    playLiked,
  };
}

/** Wraps a play action for a click inside a link: don't navigate. */
export function onPlayClick(action: () => unknown) {
  return (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    void action();
  };
}
