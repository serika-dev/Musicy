"use client"

import { HomeShelf, ShelfSkeleton } from "@/components/home/home-shelf"
import { onPlayClick, useHomePlayback } from "@/components/home/use-home-playback"
import { CarouselSlide } from "@/components/shared/carousel"
import { MediaCard } from "@/components/shared/media-card"
import { useDailyMixes } from "@/hooks/useDailyMixes"

/** "Made for you": the listener's daily mixes. Hidden when there are none. */
export function DailyMixes() {
  const { data: dailyMixes, isLoading } = useDailyMixes()
  const { playMix } = useHomePlayback()

  if (isLoading) return <ShelfSkeleton subtitle />
  if (!dailyMixes || dailyMixes.length === 0) return null

  return (
    // There's no index page for mixes, so no "Show all".
    <HomeShelf title="Made for you" subtitle="Your daily mixes, refreshed every day">
      {dailyMixes.map((mix) => (
        <CarouselSlide key={mix.id}>
          <MediaCard
            href={`/daily-mixes/${mix.id}`}
            title={mix.name}
            subtitle={mix.description}
            imageUrl={mix.coverImageUrl}
            badge={`${mix.tracks?.length || 0} tracks`}
            onPlay={onPlayClick(() => playMix(mix))}
          />
        </CarouselSlide>
      ))}
    </HomeShelf>
  )
}
