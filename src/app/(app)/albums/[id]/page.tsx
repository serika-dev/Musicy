"use client";

import { shuffled } from "@/lib/shuffle";
import { useQuery } from "@tanstack/react-query";
import {
  Clock,
  Music,
  Share,
} from "lucide-react";
import { ArtistCredits } from "@/components/shared/artist-credits";
import type { ArtistCredit } from "@/lib/artist-credits";
import { useParams } from "next/navigation";
import { ArtPage, losslessLabel, ArtHero, ArtHeroSkeleton } from "@/components/art-page";
import { GlassButton } from "@/components/glass-button";
import { SaveAlbumButton } from "@/components/save-album-button";
import { ShareMenu } from "@/components/share-menu";
import { EmptyState } from "@/components/shared/empty-state";
import { TrackListSkeleton } from "@/components/shared/skeletons";
import { TrackListItem } from "@/components/track-list-item";
import { Button } from "@/components/ui/button";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { formatDuration } from "@/lib/utils";

interface Album {
  id: string;
  title: string;
  description?: string;
  coverImageUrl?: string;
  releaseDate?: string;
  genre?: string;
  albumType: "ALBUM" | "EP" | "SINGLE";
  isPublic: boolean;
  createdAt: string;
  artist: {
    id: string;
    name: string;
    verified: boolean;
    imageUrl?: string | null;
  };
  /** Every credited album artist in order; `artist` is the lead. */
  credits?: ArtistCredit[];
  tracks: Array<{
    id: string;
    title: string;
    duration: number;
    coverImageUrl?: string;
    filePath: string;
    format: string;
    trackNumber?: number;
    playCount?: number;
    artist: {
      id: string;
      name: string;
      verified: boolean;
    };
    album?: {
      id: string;
      title: string;
      coverImageUrl?: string;
    };
  }>;
  _count: {
    tracks: number;
  };
}

function useAlbum(id: string) {
  return useQuery<Album>({
    queryKey: ["album", id],
    queryFn: async () => {
      const response = await fetch(`/api/albums/${id}`);
      if (!response.ok) {
        throw new Error("Failed to fetch album");
      }
      return response.json();
    },
    enabled: !!id,
  });
}

const albumTypeLabel = (type: Album["albumType"]) =>
  type === "SINGLE" ? "Single" : type === "EP" ? "EP" : "Album";

export default function AlbumPage() {
  const params = useParams();
  const albumId = params.id as string;

  const { data: album, isLoading, error } = useAlbum(albumId);
  const {
    playTrack,
    isCurrentTrack,
    isPlaying,
    currentTrack,
    togglePlayPause,
    isShuffle,
    toggleShuffle,
  } = useMusicPlayer();

  if (isLoading) {
    return (
      <div className="space-y-8">
        <ArtHeroSkeleton />
        <TrackListSkeleton count={8} />
      </div>
    );
  }

  if (error || !album) {
    return (
      <EmptyState
        icon={<Music />}
        title="Album not found"
        description="This album doesn't exist or is not available."
        action={<Button onClick={() => window.history.back()}>Go back</Button>}
      />
    );
  }

  const handlePlayAll = () => {
    if (allTracks.length > 0) {
      playTrack(allTracks[0], allTracks, {
        type: "album",
        id: album.id,
        name: album.title,
      });
    }
  };

  const handleShuffle = () => {
    if (allTracks.length === 0) return;
    if (!isShuffle) toggleShuffle();
    const order = shuffled(allTracks, currentTrack?.id);
    playTrack(order[0], order, {
      type: "album",
      id: album.id,
      name: album.title,
    });
  };

  const totalDuration =
    album.tracks?.reduce((acc, track) => acc + (track.duration || 0), 0) || 0;
  const releaseDate = album.releaseDate ? new Date(album.releaseDate) : null;

  // Compilations credit one album artist but hold many performers — the hero
  // credits the actual track artists, top few by track count.
  const performerCounts = new Map<string, { name: string; count: number }>();
  for (const track of album.tracks ?? []) {
    if (!track.artist?.id) continue;
    const entry = performerCounts.get(track.artist.id);
    if (entry) entry.count += 1;
    else performerCounts.set(track.artist.id, { name: track.artist.name, count: 1 });
  }
  const performers = [...performerCounts.entries()]
    .map(([id, { name, count }]) => ({ id, name, count }))
    .sort((a, b) => b.count - a.count);
  const heroArtistNames = performers.slice(0, 3).map((p) => p.name);
  const isMultiPerformer = performers.length > 1;
  const isAlbumCurrent =
    !!currentTrack &&
    !!album.tracks?.some((t) => t.id === currentTrack.id);
  const allTracks = [...(album.tracks || [])].sort(
    (a, b) => (a.trackNumber || 0) - (b.trackNumber || 0),
  );

  const leadImage =
    album.credits?.[0]?.artist.imageUrl ?? album.artist.imageUrl;

  return (
    <ArtPage artwork={album.coverImageUrl} menu={{ kind: "album", id: album.id }} className="space-y-6">
      <ArtHero
        title={album.title}
        artwork={album.coverImageUrl}
        tags={[albumTypeLabel(album.albumType), album.genre]}
        artist={
          (album.credits?.length ?? 0) > 1
            ? { name: <ArtistCredits source={album} />, imageUrl: leadImage }
            : isMultiPerformer
              ? {
                  name: `${heroArtistNames.join(", ")}${performers.length > heroArtistNames.length ? ` +${performers.length - heroArtistNames.length} more` : ""}`,
                  imageUrl: leadImage,
                }
              : {
                  name: album.artist.name,
                  imageUrl: leadImage,
                  verified: album.artist.verified,
                  href: `/artists/${album.artist.id}`,
                }
        }
        subtitle={album.description}
        meta={[
          releaseDate?.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }),
          `${album._count.tracks} ${album._count.tracks === 1 ? "track" : "tracks"}`,
          formatDuration(totalDuration),
          losslessLabel(allTracks),
        ]}
        isPlaying={isAlbumCurrent && isPlaying}
        canPlay={allTracks.length > 0}
        onPlay={isAlbumCurrent ? togglePlayPause : handlePlayAll}
        onShuffle={handleShuffle}
        actions={
          <>
            <SaveAlbumButton albumId={album.id} glass />
            <ShareMenu
              title={album.title}
              url={`/albums/${album.id}`}
              id={album.id}
              type="album"
              trigger={
                <GlassButton aria-label="Share">
                  <Share />
                </GlassButton>
              }
            />
          </>
        }
      />

      {/* Tracks */}
      <section>
        {allTracks.length > 0 && (
          <div className="mb-2 hidden items-center gap-4 border-b border-border px-3 pb-2 text-[0.8125rem] text-muted-foreground sm:flex">
            <span className="w-6 text-center">#</span>
            <span className="flex-1">Title</span>
            <Clock className="mr-9 h-4 w-4" aria-label="Duration" />
          </div>
        )}
        {allTracks.length > 0 ? (
          allTracks.map((track, index) => (
            <TrackListItem
              key={track.id}
              track={track}
              index={index}
              showArtwork={isMultiPerformer}
              isCurrentTrack={isCurrentTrack(track.id)}
              isPlaying={isCurrentTrack(track.id) && isPlaying}
              onPlay={() =>
                playTrack(track, allTracks, {
                  type: "album",
                  id: album.id,
                  name: album.title,
                })
              }
              showAlbum={false}
              showAddButton={true}
            />
          ))
        ) : (
          <EmptyState
            icon={<Music />}
            title="No tracks in this album"
            description="This album doesn't have any tracks yet."
          />
        )}
      </section>
    </ArtPage>
  );
}
