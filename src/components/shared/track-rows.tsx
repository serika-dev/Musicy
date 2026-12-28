"use client";

import type { ReactNode } from "react";
import { TrackListItem } from "@/components/track-list-item";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { type PlayContext, useCollection } from "@/hooks/useCollection";
import type { Track } from "@/types/track";

interface TrackRowsProps {
  tracks: Track[];
  /** What the queue is called while it plays. */
  context: PlayContext;
  numbered?: boolean;
  showArtwork?: boolean;
  showAlbum?: boolean;
  /** Show the first few only; the whole list is still queued. */
  limit?: number;
  /** Extra control at the end of a row. */
  trailing?: (track: Track, index: number) => ReactNode;
}

/** A list of songs. Every song page uses this, so they look and act the same. */
export function TrackRows({
  tracks,
  context,
  numbered = false,
  showArtwork = true,
  showAlbum = true,
  limit,
  trailing,
}: TrackRowsProps) {
  const { isCurrentTrack, isPlaying } = useMusicPlayer();
  const { playFrom } = useCollection(tracks, context);
  return (
    <div className="-mx-2 space-y-0.5 sm:-mx-3">
      {tracks.slice(0, limit).map((track, i) => (
        <div
          key={`${i}-${track.id}`}
          className="flex items-center [contain-intrinsic-size:auto_3.5rem] [content-visibility:auto]"
        >
          <div className="min-w-0 flex-1">
            <TrackListItem
              track={track}
              index={numbered ? i : undefined}
              showArtwork={showArtwork}
              showAlbum={showAlbum}
              showAddButton
              isCurrentTrack={isCurrentTrack(track.id)}
              isPlaying={isCurrentTrack(track.id) && isPlaying}
              onPlay={() => playFrom(track)}
            />
          </div>
          {trailing?.(track, i)}
        </div>
      ))}
    </div>
  );
}
