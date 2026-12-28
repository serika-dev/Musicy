"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { toast } from "sonner";
import { useMusicPlayer } from "@/contexts/music-player-context";
import type { Track } from "@/types/track";

type FullAlbum = { id: string; title: string; tracks?: Track[] };

/** The album page's own cache entry, so either one fills the other. */
const albumQuery = (id: string) => ({
  queryKey: ["album", id],
  queryFn: async (): Promise<FullAlbum> => {
    const res = await fetch(`/api/albums/${id}`);
    if (!res.ok) throw new Error(`Album answered ${res.status}`);
    return res.json();
  },
  staleTime: 5 * 60 * 1000,
});

/** Plays an album known only by its id, from `startId` when given. */
export function usePlayAlbum() {
  const queryClient = useQueryClient();
  const { currentTrack, playTrack, togglePlayPause } = useMusicPlayer();
  return useCallback(
    async (albumId: string, startId?: string) => {
      // Already on this album: pause or carry on, rather than start over.
      if (
        currentTrack &&
        !currentTrack.podcast &&
        currentTrack.album?.id === albumId
      ) {
        togglePlayPause();
        return;
      }
      try {
        const album = await queryClient.fetchQuery(albumQuery(albumId));
        const tracks = album.tracks ?? [];
        if (tracks.length === 0) {
          toast.info("This album has no songs yet");
          return;
        }
        playTrack(tracks.find((t) => t.id === startId) ?? tracks[0], tracks, {
          type: "album",
          id: albumId,
          name: album.title,
        });
      } catch (error) {
        console.error("Could not play album:", error);
        toast.error("Couldn't play that album");
      }
    },
    [queryClient, currentTrack, playTrack, togglePlayPause],
  );
}

/** Loads an album ahead of time, so its play button answers at once. */
export function usePrefetchAlbum() {
  const queryClient = useQueryClient();
  return useCallback(
    (albumId: string) => queryClient.prefetchQuery(albumQuery(albumId)),
    [queryClient],
  );
}
