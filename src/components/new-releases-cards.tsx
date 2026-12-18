"use client"

import { HomeShelf, ShelfSkeleton } from "@/components/home/home-shelf"
import { albumTypeLabel } from "@/components/home/labels"
import { onPlayClick, useHomePlayback } from "@/components/home/use-home-playback"
import { CarouselSlide } from "@/components/shared/carousel"
import { MediaCard } from "@/components/shared/media-card"
import { useStats } from "@/hooks/useStats"
import type { useUserFeed } from "@/hooks/useUserFeed"

type FollowedAlbum = NonNullable<ReturnType<typeof useUserFeed>["data"]>["followedAlbums"][number]

type Card =
  | {
      kind: "album"
      key: string
      id: string
      title: string
      albumType: string
      coverImageUrl?: string | null
      artist: { id: string; name: string }
      /** Credits source for MediaCard (album or release). */
      source: FollowedAlbum | { artist: { id: string; name: string } }
    }
  | {
      kind: "track"
      key: string
      track: NonNullable<ReturnType<typeof useStats>["data"]>["recentTracks"][number]
    }

/**
 * "New releases": what artists the listener follows put out first, then
 * everything new in the catalogue. Hidden when there's nothing.
 */
export function NewReleasesCards({
  followed = [],
  followedLoading = false,
}: {
  /** New albums from followed artists (from the user feed). */
  followed?: FollowedAlbum[]
  followedLoading?: boolean
}) {
  const { data: statsData, isLoading } = useStats()
  const { playTrack, playAlbum } = useHomePlayback()

  if (isLoading || followedLoading) return <ShelfSkeleton subtitle />

  // Older API responses only have recentTracks; treat each as its own release.
  const releases =
    statsData?.recentReleases ??
    (statsData?.recentTracks || []).map((track) => ({ type: "track" as const, track }))

  const cards: Card[] = []
  const seen = new Set<string>()
  for (const album of followed.slice(0, 12)) {
    seen.add(album.id)
    cards.push({
      kind: "album",
      key: `album-${album.id}`,
      id: album.id,
      title: album.title,
      albumType: album.albumType,
      coverImageUrl: album.coverImageUrl,
      artist: album.artist,
      source: album,
    })
  }
  for (const release of releases) {
    if (cards.length >= 20) break
    if (release.type === "album") {
      if (seen.has(release.id)) continue
      seen.add(release.id)
      cards.push({
        kind: "album",
        key: `album-${release.id}`,
        id: release.id,
        title: release.title,
        albumType: release.albumType,
        coverImageUrl: release.coverImageUrl,
        artist: release.artist,
        source: release,
      })
    } else {
      if (release.track.album?.id && seen.has(release.track.album.id)) continue
      cards.push({ kind: "track", key: `track-${release.track.id}`, track: release.track })
    }
  }

  if (cards.length === 0) return null

  return (
    <HomeShelf
      title="New releases"
      subtitle={followed.length > 0 ? "From artists you follow, then everything new" : "Fresh on Musicy"}
      href="/albums"
    >
      {cards.map((card) =>
        card.kind === "album" ? (
          <CarouselSlide key={card.key}>
            <MediaCard
              href={`/albums/${card.id}`}
              title={card.title}
              badge={albumTypeLabel(card.albumType)}
              subtitle={card.artist.name}
              artists={card.source}
              subtitleHref={`/artists/${card.artist.id}`}
              imageUrl={card.coverImageUrl}
              onPlay={onPlayClick(() => playAlbum(card.id))}
            />
          </CarouselSlide>
        ) : (
          <CarouselSlide key={card.key}>
            <MediaCard
              href={`/tracks/${card.track.id}`}
              title={card.track.title}
              badge="Track"
              subtitle={card.track.artist?.name}
              subtitleHref={card.track.artist ? `/artists/${card.track.artist.id}` : undefined}
              imageUrl={card.track.album?.coverImageUrl}
              onPlay={onPlayClick(() => playTrack(card.track))}
            />
          </CarouselSlide>
        ),
      )}
    </HomeShelf>
  )
}
