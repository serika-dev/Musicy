"use client";

import { toast } from "sonner";
import { useMusicPlayer } from "@/contexts/music-player-context";
import type { Track } from "@/types/track";

/** Plays a playlist known only by its id. */
export function usePlayPlaylist() {
  const { playbackContext, currentTrack, playTrack, togglePlayPause } =
    useMusicPlayer();
  return async (id: string, name: string) => {
    if (
      currentTrack &&
      playbackContext?.type === "playlist" &&
      playbackContext.id === id
    ) {
      togglePlayPause();
      return;
    }
    try {
      const res = await fetch(`/api/playlists/${id}`);
      if (!res.ok) throw new Error(`Playlist answered ${res.status}`);
      const data: { tracks?: { track?: Track | null }[] } = await res.json();
      const tracks = (data.tracks ?? []).flatMap((t) => t.track ?? []);
      if (tracks.length === 0) {
        toast.info("This playlist has no songs yet");
        return;
      }
      playTrack(tracks[0], tracks, { type: "playlist", id, name });
    } catch (error) {
      console.error("Could not play playlist:", error);
      toast.error("Couldn't play that playlist");
    }
  };
}
