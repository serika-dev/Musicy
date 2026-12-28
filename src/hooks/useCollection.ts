"use client";

import { useMusicPlayer } from "@/contexts/music-player-context";
import { shuffled } from "@/lib/shuffle";
import type { Track } from "@/types/track";

type PlayTrack = ReturnType<typeof useMusicPlayer>["playTrack"];
export type PlayContext = Parameters<PlayTrack>[2];

/**
 * The play and shuffle buttons of anything that holds songs. Play pauses and
 * resumes when one of these songs is already on, and only starts from the top
 * when it isn't, so coming back to a paused album never restarts it.
 */
export function useCollection(tracks: Track[], context: PlayContext) {
  const {
    currentTrack,
    isPlaying,
    playTrack,
    togglePlayPause,
    isShuffle,
    toggleShuffle,
  } = useMusicPlayer();
  const here = !!currentTrack && tracks.some((t) => t.id === currentTrack.id);

  return {
    playing: here && isPlaying,
    play: () => {
      if (here) togglePlayPause();
      else if (tracks[0]) playTrack(tracks[0], tracks, context);
    },
    shuffle: () => {
      if (tracks.length === 0) return;
      if (!isShuffle) toggleShuffle();
      const order = shuffled(tracks, currentTrack?.id);
      playTrack(order[0], order, context);
    },
    /** For a row: plays this song with the rest of the list queued behind it. */
    playFrom: (track: Track) => playTrack(track, tracks, context),
  };
}
