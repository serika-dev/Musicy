"use client";

import type { ComponentProps } from "react";
import { ArtistCard } from "@/components/shared/artist-card";
import { Carousel, CarouselSlide } from "@/components/shared/carousel";
import { GenreTile } from "@/components/shared/genre-tile";
import { MediaCard } from "@/components/shared/media-card";
import type { SectionHeader } from "@/components/shared/section-header";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { useDailyMixes } from "@/hooks/useDailyMixes";
import { useGenres } from "@/hooks/useGenres";
import { usePlayAlbum } from "@/hooks/usePlayAlbum";
import { usePlaylists } from "@/hooks/usePlaylist";
import { usePlayPlaylist } from "@/hooks/usePlayPlaylist";
import { useStats } from "@/hooks/useStats";
import type { FeedAlbum, FeedArtist } from "@/hooks/useUserFeed";
import { albumLabel } from "@/lib/album-label";
import { MixCard } from "./mix-card";
import { MIX_SLIDE, Shelf, ShelfSkeleton } from "./shelf";

type Heading = Omit<ComponentProps<typeof SectionHeader>, "className">;

export function AlbumShelf({
  albums,
  ...heading
}: { albums: FeedAlbum[] } & Heading) {
  const playAlbum = usePlayAlbum();
  if (albums.length === 0) return null;
  return (
    <Shelf {...heading}>
      <Carousel>
        {albums.map((album) => (
          <CarouselSlide key={album.id}>
            <MediaCard
              href={`/albums/${album.id}`}
              title={album.title}
              subtitle={album.artist.name}
              artists={album}
              imageUrl={album.coverImageUrl}
              badge={albumLabel(album.albumType)}
              onPlay={() => playAlbum(album.id)}
            />
          </CarouselSlide>
        ))}
      </Carousel>
    </Shelf>
  );
}

export function ArtistShelf({
  artists,
  ...heading
}: { artists: Pick<FeedArtist, "id" | "name" | "imageUrl">[] } & Heading) {
  if (artists.length === 0) return null;
  return (
    <Shelf {...heading}>
      <Carousel>
        {artists.map((artist) => (
          <CarouselSlide
            key={artist.id}
            className="basis-[30%] sm:basis-[calc((100%-4rem)/5)] md:basis-[calc((100%-6rem)/5)] lg:basis-[calc((100%-9rem)/7)] xl:basis-[calc((100%-10.5rem)/8)] 2xl:basis-[calc((100%-12rem)/9)]"
          >
            <ArtistCard
              id={artist.id}
              name={artist.name}
              imageUrl={artist.imageUrl}
              subtitle=""
            />
          </CarouselSlide>
        ))}
      </Carousel>
    </Shelf>
  );
}

export function MixShelf() {
  const { data, isLoading } = useDailyMixes();
  if (isLoading) return <ShelfSkeleton mixes />;
  const mixes = data ?? [];
  if (mixes.length === 0) return null;
  return (
    <Shelf
      title="Your daily mixes"
      subtitle="New every day"
      href="/daily-mixes"
    >
      <Carousel>
        {mixes.map((mix) => (
          <CarouselSlide key={mix.id} className={MIX_SLIDE}>
            <MixCard mix={mix} />
          </CarouselSlide>
        ))}
      </Carousel>
    </Shelf>
  );
}

/** One big category and four beside it. */
export function GenreShelf() {
  const { data, isLoading } = useGenres();
  const genres = (data ?? []).slice(0, 5);
  if (!isLoading && genres.length < 5) return null;
  return (
    <Shelf title="Categories" href="/genres">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:gap-4">
        {isLoading
          ? ["a", "b", "c", "d", "e"].map((k, i) => (
              <div
                key={k}
                className={
                  i === 0
                    ? "col-span-2 aspect-[2/1] animate-pulse rounded-[1.375rem] bg-foreground/[0.07] sm:row-span-2 sm:aspect-auto"
                    : "aspect-[4/3] animate-pulse rounded-[1.375rem] bg-foreground/[0.07]"
                }
              />
            ))
          : genres.map((genre, i) => (
              <GenreTile
                key={genre.name}
                genre={genre}
                large={i === 0}
                className={i === 0 ? "col-span-2 sm:row-span-2" : undefined}
              />
            ))}
      </div>
    </Shelf>
  );
}

export function PlaylistShelf() {
  const { data, isLoading } = usePlaylists(false, 12, 0);
  const play = usePlayPlaylist();
  if (isLoading) return <ShelfSkeleton />;
  // An empty playlist is nothing to listen to.
  const playlists = (data?.playlists ?? []).filter(
    (p) => (p._count?.tracks ?? 0) > 0,
  );
  if (playlists.length === 0) return null;
  return (
    <Shelf title="Community playlists" href="/playlists">
      <Carousel>
        {playlists.map((p) => (
          <CarouselSlide key={p.id}>
            <MediaCard
              href={`/playlists/${p.id}`}
              title={p.name}
              subtitle={`By ${p.owner.displayName || p.owner.username}`}
              imageUrl={p.coverImageUrl}
              onPlay={() => play(p.id, p.name)}
            />
          </CarouselSlide>
        ))}
      </Carousel>
    </Shelf>
  );
}

export function JustAddedShelf() {
  const { data, isLoading } = useStats();
  const { playTrack } = useMusicPlayer();
  const playAlbum = usePlayAlbum();
  if (isLoading) return <ShelfSkeleton />;
  const releases =
    data?.recentReleases ??
    (data?.recentTracks ?? []).map((track) => ({
      type: "track" as const,
      track,
    }));
  if (releases.length === 0) return null;
  return (
    <Shelf title="Just added" href="/tracks">
      <Carousel>
        {releases.slice(0, 16).map((release) =>
          release.type === "album" ? (
            <CarouselSlide key={release.id}>
              <MediaCard
                href={`/albums/${release.id}`}
                title={release.title}
                badge={albumLabel(release.albumType)}
                subtitle={release.artist.name}
                artists={release}
                imageUrl={release.coverImageUrl}
                onPlay={() => playAlbum(release.id)}
              />
            </CarouselSlide>
          ) : (
            <CarouselSlide key={release.track.id}>
              <MediaCard
                href={`/tracks/${release.track.id}`}
                title={release.track.title}
                badge="Song"
                subtitle={release.track.artist.name}
                subtitleHref={`/artists/${release.track.artist.id}`}
                imageUrl={release.track.album?.coverImageUrl}
                onPlay={() => playTrack(release.track)}
              />
            </CarouselSlide>
          ),
        )}
      </Carousel>
    </Shelf>
  );
}
