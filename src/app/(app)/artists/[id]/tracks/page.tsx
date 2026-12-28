"use client";

import { Music } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArtHero, ArtHeroSkeleton, ArtPage } from "@/components/art-page";
import { EmptyState } from "@/components/shared/empty-state";
import { TrackListSkeleton } from "@/components/shared/skeletons";
import { TrackRows } from "@/components/shared/track-rows";
import { Button } from "@/components/ui/button";
import { useAllPages } from "@/hooks/useAllPages";
import { useArtist } from "@/hooks/useArtists";
import { useCollection } from "@/hooks/useCollection";
import type { Track } from "@/types/track";

export default function ArtistTracksPage() {
  const { id } = useParams<{ id: string }>();
  const { data: artist } = useArtist(id);
  const {
    items: tracks,
    total,
    isLoading,
    failed,
    retry,
  } = useAllPages<"tracks", Track>(
    ["artist-tracks", id],
    `/api/artists/${id}/tracks`,
    "tracks",
  );
  const name = artist?.name ?? "Artist";
  const context = { type: "standalone", name: `${name} - All songs` } as const;
  const { playing, play, shuffle } = useCollection(tracks, context);

  if (isLoading || (!artist && !failed && tracks.length > 0)) {
    return (
      <div className="space-y-6">
        <ArtHeroSkeleton />
        <TrackListSkeleton count={10} />
      </div>
    );
  }

  if (failed || tracks.length === 0) {
    return (
      <EmptyState
        icon={<Music />}
        title={failed ? "Couldn't load these songs" : "No songs yet"}
        description={
          failed
            ? "Check your connection and try again."
            : "This artist has no public songs yet."
        }
        action={
          failed ? (
            <Button onClick={retry}>Try again</Button>
          ) : (
            <Button asChild>
              <Link href={`/artists/${id}`}>Back to artist</Link>
            </Button>
          )
        }
      />
    );
  }

  return (
    <ArtPage
      artwork={artist?.imageUrl}
      menu={{ kind: "artist", id }}
      className="space-y-6"
    >
      <ArtHero
        heading
        title="All songs"
        artwork={artist?.imageUrl}
        artist={{
          name,
          imageUrl: artist?.imageUrl,
          verified: artist?.verified,
          href: `/artists/${id}`,
        }}
        meta={[`${total.toLocaleString()} ${total === 1 ? "song" : "songs"}`]}
        isPlaying={playing}
        canPlay
        onPlay={play}
        onShuffle={shuffle}
      />
      <TrackRows tracks={tracks} context={context} numbered />
    </ArtPage>
  );
}
