"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";
import { useMusicPlayer } from "@/contexts/music-player-context";
import {
  isPlayingFrom,
  LIKED,
  type LibraryItem,
  topTracksOf,
} from "@/hooks/useLibrary";
import { usePlayPlaylist } from "@/hooks/usePlayPlaylist";
import type { Track } from "@/types/track";

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.json();
}

/**
 * Starts anything in Your Library, or pauses and resumes it when it is already
 * on. The function returned never changes, so the player's clock doesn't make
 * the whole sidebar draw again.
 */
export function usePlayLibraryItem() {
  const queryClient = useQueryClient();
  const { currentTrack, playbackContext, playTrack, togglePlayPause } =
    useMusicPlayer();
  const playPlaylist = usePlayPlaylist();

  const start = async (item: LibraryItem) => {
    if (currentTrack && isPlayingFrom(item, playbackContext)) {
      togglePlayPause();
      return;
    }
    const id = item.key.slice(item.key.indexOf(":") + 1);
    if (item.key.startsWith("playlist:")) return playPlaylist(id, item.title);
    try {
      let tracks = item.tracks ?? [];
      let context: Parameters<typeof playTrack>[2] = {
        type: "daily-mix",
        id,
        name: item.title,
      };
      if (item.key === "special:liked") {
        const liked = await getJson<{ tracks?: Track[] }>(
          "/api/user/liked-songs?limit=200",
        );
        tracks = liked.tracks ?? [];
        context = { type: "standalone", name: LIKED };
      } else if (item.kind === "albums" || item.kind === "artists") {
        const [name, url] =
          item.kind === "albums"
            ? ["album", `/api/albums/${id}`]
            : ["artist", `/api/artists/${id}`];
        // The page's own cache entry, so either one fills the other.
        const page = await queryClient.fetchQuery({
          queryKey: [name, id],
          queryFn: () => getJson<{ tracks?: Track[] }>(url),
          staleTime: 5 * 60 * 1000,
        });
        tracks = page.tracks ?? [];
        context =
          item.kind === "albums"
            ? { type: "album", id, name: item.title }
            : { type: "standalone", name: topTracksOf(item.title) };
      }
      if (tracks.length === 0) {
        toast.info(
          item.key === "special:liked"
            ? "Songs you like will play from here"
            : "There are no songs here yet",
        );
        return;
      }
      playTrack(tracks[0], tracks, context);
    } catch (error) {
      console.error("Could not play from the library:", error);
      toast.error(`Couldn't play ${item.title}`);
    }
  };

  const latest = useRef(start);
  useEffect(() => {
    latest.current = start;
  });
  return useCallback((item: LibraryItem) => latest.current(item), []);
}
