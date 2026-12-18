"use client"

import { HomeShelf, ShelfSkeleton } from "@/components/home/home-shelf"
import { onPlayClick, useHomePlayback } from "@/components/home/use-home-playback"
import { CarouselSlide } from "@/components/shared/carousel"
import { MediaCard } from "@/components/shared/media-card"
import { usePlaylists } from "@/hooks/usePlaylist"

/** "Community playlists": public playlists. Hidden when there are none. */
export function FeaturedPlaylists() {
  const { data: playlistsData, isLoading } = usePlaylists(false, 12, 0)
  const { playPlaylist } = useHomePlayback()

  if (isLoading) return <ShelfSkeleton />
  const playlists = playlistsData?.playlists ?? []
  if (playlists.length === 0) return null

  return (
    <HomeShelf title="Community playlists" href="/playlists">
      {playlists.map((playlist) => (
        <CarouselSlide key={playlist.id}>
          <MediaCard
            href={`/playlists/${playlist.id}`}
            title={playlist.name}
            subtitle={
              playlist.description ||
              `By ${playlist.owner.displayName || playlist.owner.username}`
            }
            imageUrl={playlist.coverImageUrl}
            badge={`${playlist._count?.tracks || 0} tracks`}
            onPlay={onPlayClick(() => playPlaylist(playlist.id, playlist.name))}
          />
        </CarouselSlide>
      ))}
    </HomeShelf>
  )
}
