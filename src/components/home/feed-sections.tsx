"use client";

import { useContextMenu } from "@/components/context-menu/context-menu-provider";
import { ArtistCard } from "@/components/shared/artist-card";
import { CarouselSlide } from "@/components/shared/carousel";
import { MediaCard } from "@/components/shared/media-card";
import { useFollowedArtists } from "@/hooks/useFollowedArtists";
import type { useUserFeed } from "@/hooks/useUserFeed";
import { HomeShelf, ShelfSkeleton } from "./home-shelf";
import { albumTypeLabel } from "./labels";
import { onPlayClick, useHomePlayback } from "./use-home-playback";

type Feed = ReturnType<typeof useUserFeed>["data"];

interface FeedSectionProps {
  feed: Feed;
  loading: boolean;
}

function tracksLabel(count: number) {
  return `${count} ${count === 1 ? "track" : "tracks"}`;
}

/** The artists the listener plays most. */
export function TopArtists({ feed, loading }: FeedSectionProps) {
  if (loading) return <ShelfSkeleton rounded />;
  const artists = feed?.topArtists ?? [];
  if (artists.length === 0) return null;
  return (
    <HomeShelf title="Your top artists" href="/artists">
      {artists.map((artist) => (
        <CarouselSlide key={artist.id}>
          <ArtistCard
            id={artist.id}
            name={artist.name}
            imageUrl={artist.imageUrl}
            subtitle={tracksLabel(artist._count.tracks)}
          />
        </CarouselSlide>
      ))}
    </HomeShelf>
  );
}

/** Artists the listener follows (separate query from the feed). */
export function FollowedArtists() {
  const { data } = useFollowedArtists(12, 0);
  const artists = data?.artists ?? [];
  if (artists.length === 0) return null;
  return (
    <HomeShelf title="Artists you follow" href="/artists">
      {artists.map((artist) => (
        <CarouselSlide key={artist.id}>
          <ArtistCard
            id={artist.id}
            name={artist.name}
            imageUrl={artist.imageUrl}
          />
        </CarouselSlide>
      ))}
    </HomeShelf>
  );
}

/** Songs picked from the listener's genres and artists. */
export function RecommendedSongs({ feed, loading }: FeedSectionProps) {
  const { playTrack } = useHomePlayback();
  const { openMenu } = useContextMenu();
  if (loading) return <ShelfSkeleton subtitle />;
  const tracks = feed?.recommendedTracks ?? [];
  if (tracks.length === 0) return null;
  return (
    <HomeShelf
      title="Recommended for you"
      subtitle="Songs we think you'll love"
      href="/tracks"
    >
      {tracks.slice(0, 12).map((track) => (
        <CarouselSlide key={track.id}>
          <MediaCard
            href={`/tracks/${track.id}`}
            title={track.title}
            subtitle={track.artist?.name}
            artists={track}
            imageUrl={track.album?.coverImageUrl || track.coverImageUrl}
            onPlay={onPlayClick(() => playTrack(track))}
            onContextMenu={(e) =>
              openMenu(e, { kind: "track", id: track.id, track })
            }
          />
        </CarouselSlide>
      ))}
    </HomeShelf>
  );
}

/** Albums in the genres the listener likes. */
export function DiscoverAlbums({ feed }: { feed: Feed }) {
  const { playAlbum } = useHomePlayback();
  const albums = feed?.discoverAlbums ?? [];
  if (albums.length === 0) return null;
  return (
    <HomeShelf
      title="More to explore"
      subtitle="Based on your listening taste"
      href="/albums"
    >
      {albums.slice(0, 12).map((album) => (
        <CarouselSlide key={album.id}>
          <MediaCard
            href={`/albums/${album.id}`}
            title={album.title}
            subtitle={album.artist.name}
            artists={album}
            imageUrl={album.coverImageUrl}
            badge={albumTypeLabel(album.albumType)}
            onPlay={onPlayClick(() => playAlbum(album.id))}
          />
        </CarouselSlide>
      ))}
    </HomeShelf>
  );
}

/** Artists similar to what the listener plays. */
export function RecommendedArtists({ feed }: { feed: Feed }) {
  const artists = feed?.recommendedArtists ?? [];
  if (artists.length === 0) return null;
  return (
    <HomeShelf title="Artists you might like" href="/artists">
      {artists.map((artist) => (
        <CarouselSlide key={artist.id}>
          <ArtistCard
            id={artist.id}
            name={artist.name}
            imageUrl={artist.imageUrl}
            subtitle={tracksLabel(artist._count.tracks)}
          />
        </CarouselSlide>
      ))}
    </HomeShelf>
  );
}
