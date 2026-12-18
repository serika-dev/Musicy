"use client"

import { Music } from "lucide-react"
import { useStats } from "@/hooks/useStats"
import { Carousel, CarouselSlide } from "@/components/shared/carousel"
import { MediaCard } from "@/components/shared/media-card"
import { useMusicPlayer } from "@/contexts/music-player-context"

const ALBUM_TYPE_LABEL: Record<string, string> = {
  ALBUM: "Album",
  EP: "EP",
  SINGLE: "Single",
  COMPILATION: "Compilation",
  MIXTAPE: "Mixtape",
}

export function NewReleasesCards() {
  const { data: statsData, isLoading } = useStats()
  const { playTrack } = useMusicPlayer()

  if (isLoading) {
    return (
      <div className="flex gap-3 overflow-hidden">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex-none basis-[calc(45%-0.75rem)] sm:basis-[calc(33.333%-0.75rem)] md:basis-[calc(25%-0.75rem)] lg:basis-[calc(20%-0.75rem)] xl:basis-[calc(16.666%-0.75rem)] animate-pulse">
            <div className="aspect-square w-full bg-muted rounded-lg mb-2" />
            <div className="h-4 bg-muted rounded mb-1 w-full" />
            <div className="h-3 bg-muted rounded w-2/3" />
          </div>
        ))}
      </div>
    )
  }

  // Older API responses only have recentTracks; treat each as its own release.
  const releases =
    statsData?.recentReleases ??
    (statsData?.recentTracks || []).map((track) => ({ type: "track" as const, track }))

  if (releases.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <Music className="h-12 w-12 text-muted-foreground mb-3" />
        <p className="text-muted-foreground">No new tracks available yet.</p>
      </div>
    )
  }

  const playAlbum = async (albumId: string) => {
    const res = await fetch(`/api/albums/${albumId}`)
    if (!res.ok) return
    const album = await res.json()
    if (album.tracks?.length) {
      playTrack(album.tracks[0], album.tracks, { type: "album", id: album.id, name: album.title })
    }
  }

  return (
    <Carousel>
      {releases.slice(0, 16).map((release) =>
        release.type === "album" ? (
          <CarouselSlide key={`album-${release.id}`}>
            <MediaCard
              href={`/albums/${release.id}`}
              title={release.title}
              badge={ALBUM_TYPE_LABEL[release.albumType] ?? "Album"}
              subtitle={release.artist.name}
              artists={release}
              subtitleHref={`/artists/${release.artist.id}`}
              imageUrl={release.coverImageUrl}
              onPlay={(e) => {
                e.preventDefault()
                e.stopPropagation()
                playAlbum(release.id)
              }}
            />
          </CarouselSlide>
        ) : (
          <CarouselSlide key={`track-${release.track.id}`}>
            <MediaCard
              href={`/tracks/${release.track.id}`}
              title={release.track.title}
              badge="Track"
              subtitle={release.track.artist?.name}
              subtitleHref={release.track.artist ? `/artists/${release.track.artist.id}` : undefined}
              imageUrl={release.track.album?.coverImageUrl}
              onPlay={(e) => {
                e.preventDefault()
                e.stopPropagation()
                playTrack(release.track)
              }}
            />
          </CarouselSlide>
        ),
      )}
    </Carousel>
  )
}
