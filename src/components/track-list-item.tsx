"use client"

import Link from "next/link"
import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Play, Pause } from "lucide-react"
import { formatDuration } from "@/lib/utils"
import type { Track } from "@/types/track"
import { AddToPlaylistButton } from "@/components/add-to-playlist-button"
import { LikeButton } from "@/components/shared/like-button"
import { useContextMenu } from "@/components/context-menu/context-menu-provider"
import { ArtistCredits, creditsText } from "@/components/shared/artist-credits"
import { MoreHorizontal, Users, Music } from "lucide-react"
import { cn } from "@/lib/utils"
import { useMusicPlayer } from "@/contexts/music-player-context"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { artworkUrl } from "@/lib/image-url";
import { songDrag } from "@/lib/song-drag"

interface TrackListItemProps {
  track: Track
  isPlaying?: boolean
  isCurrentTrack?: boolean
  onPlay: () => void
  showAlbum?: boolean
  showAddButton?: boolean
  /** 0-based position. When set, a number column leads the row. */
  index?: number
  /** Hide the artwork thumbnail (album pages, where every row shares it). */
  showArtwork?: boolean
  className?: string
}

export function TrackListItem({ 
  track, 
  isPlaying = false, 
  isCurrentTrack = false,
  onPlay,
  showAlbum = true,
  showAddButton = false,
  index,
  showArtwork = true,
  className
}: TrackListItemProps) {
  const active = isCurrentTrack
  const { togglePlayPause } = useMusicPlayer()
  const { openMenu } = useContextMenu()
  const menuTarget = { kind: "track" as const, id: track.id, track }
  // Clicking the current track pauses/resumes rather than restarting it.
  const handlePlay = () => (active ? togglePlayPause() : onPlay())
  const eq = (
    <span className="eq-bars text-primary" data-paused={!isPlaying} aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  )

  return (
    <div 
      {...songDrag(track)}
      className={cn(
        "group flex w-full cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-foreground/[0.07] focus-visible:bg-foreground/[0.07] sm:gap-4 sm:px-3",
        active && "bg-foreground/[0.05]",
        className
      )}
      onClick={(e) => {
        // Only trigger play if clicking on the main area, not on buttons or
        // links. The row is itself role="button", so ignore that match.
        const hit = (e.target as HTMLElement).closest('button, a, [role="button"], [role="link"]')
        if (!hit || hit === e.currentTarget) {
          handlePlay()
        }
      }}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !(e.target as Element).closest('button, a')) {
          e.preventDefault()
          handlePlay()
        }
      }}
      onContextMenu={(e) => openMenu(e, menuTarget)}
      tabIndex={0}
      role="button"
      aria-label={`Play ${track.title} by ${creditsText(track) || track.artist.name}`}
    >
      {index !== undefined && (
        <div
          className={cn(
            "w-6 shrink-0 items-center justify-center text-[0.9375rem] tabular-nums text-muted-foreground sm:flex",
            // With artwork in the row there is no room for both on a phone.
            showArtwork ? "hidden" : "flex",
          )}
        >
          {active ? (
            <>
              <span className="group-hover:hidden">{eq}</span>
              {isPlaying ? (
                <Pause className="hidden h-4 w-4 fill-current text-foreground group-hover:block" />
              ) : (
                <Play className="hidden h-4 w-4 fill-current text-foreground group-hover:block" />
              )}
            </>
          ) : (
            <>
              <span className="group-hover:hidden">{index + 1}</span>
              <Play className="hidden h-4 w-4 fill-current text-foreground group-hover:block" />
            </>
          )}
        </div>
      )}

      {/* Album Cover / Artist Image */}
      {showArtwork && (
      <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-secondary max-sm:size-12 sm:h-11 sm:w-11">
        {(() => {
          // Explicitly prioritize track-specific artwork
          const isCompilation = (track.album as any)?.albumType === 'COMPILATION' || (track.album as any)?.type === 'COMPILATION'
          
          const imgUrl = track.coverImageUrl || (isCompilation 
            ? ((track.artist as any)?.imageUrl || track.album?.coverImageUrl)
            : (track.album?.coverImageUrl || (track.artist as any)?.imageUrl))

          if (imgUrl) return (
            <Image
              src={artworkUrl(imgUrl, 128) ?? imgUrl}
              alt={track.title}
              fill
              unoptimized
              className="object-cover"
              sizes="(max-width: 640px) 48px, 44px"
            />
          )
          
          return (
            <div className="flex h-full w-full items-center justify-center bg-secondary">
              <Music className="h-5 w-5 text-muted-foreground/60" />
            </div>
          )
        })()}
        {/* Unnumbered rows show play state on the artwork instead */}
        {index === undefined && (
          <div
            className={cn(
              "absolute inset-0 flex items-center justify-center bg-black/55 transition-opacity",
              active ? "opacity-100" : "opacity-0 group-hover:opacity-100"
            )}
          >
            {active && isPlaying ? (
              <>
                <span className="group-hover:hidden">{eq}</span>
                <Pause className="hidden h-4 w-4 fill-white text-white group-hover:block" />
              </>
            ) : (
              <Play className="h-4 w-4 fill-white text-white" />
            )}
          </div>
        )}
      </div>
      )}

      {/* Track Info */}
      <div className="flex-1 min-w-0">
        {/* Link hugs the title so the rest of the row stays click-to-play */}
        <div className="flex min-w-0">
          <Link 
            href={`/tracks/${track.id}`}
            data-track-title=""
            className={cn("truncate text-[0.9375rem] leading-snug hover:underline", active ? "text-primary" : "text-foreground")}
            onClick={(e) => e.stopPropagation()}
          >
            {track.title}
          </Link>
        </div>
        <div className="mt-0.5 flex items-center gap-1 truncate text-[0.8125rem] text-muted-foreground">
          {track.artist.name === "Various Artists" ? (
            <Popover>
              <PopoverTrigger asChild>
                <button 
                  className="hover:text-foreground hover:underline flex items-center gap-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  {track.artist.name}
                  <Users className="w-3 h-3" />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-64 p-3" onClick={(e) => e.stopPropagation()}>
                <div className="space-y-3">
                  <h4 className="font-bold text-sm border-b pb-2">Featured Artists</h4>
                  <div className="grid gap-2">
                    {(track.featuredArtists || track.album?.featuredArtists || []).map((art) => (
                      <Link
                        key={art.id}
                        href={`/artists/${art.id}`}
                        className="flex items-center gap-2 hover:bg-muted p-1 rounded-md transition-colors"
                      >
                        <div className="w-6 h-6 rounded-full overflow-hidden bg-muted relative shrink-0">
                          {art.imageUrl ? (
                            <Image src={artworkUrl(art.imageUrl, 64) ?? art.imageUrl} alt={art.name} fill unoptimized className="object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-primary/20 text-[0.625rem]">
                              {art.name[0]}
                            </div>
                          )}
                        </div>
                        <span className="text-xs font-medium truncate">{art.name}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          ) : (
            // Every credited artist, each its own link ("A, B & C", "A feat. B").
            <ArtistCredits source={track} className="truncate" />
          )}
          {showAlbum && track.album && track.album.id && (
            <>
              {/* On a phone the artist needs all the room there is. */}
              <span aria-hidden="true" className="max-sm:hidden">·</span>
              <Link 
                href={`/albums/${track.album.id}`}
                className="truncate hover:text-foreground hover:underline max-sm:hidden"
                onClick={(e) => e.stopPropagation()}
              >
                {track.album.title}
              </Link>
            </>
          )}
        </div>
      </div>

      {/* Track Details */}
      <div className="hidden items-center gap-4 text-[0.8125rem] text-muted-foreground lg:flex">
        {track.genre && (
          <span className="hidden max-w-[10rem] truncate xl:block">{track.genre}</span>
        )}
        {track.format && (
          <span className="rounded border border-border px-1.5 py-px text-[0.625rem] font-semibold uppercase tracking-wide">
            {/layer 3/i.test(track.format) ? "MP3" : track.format}
          </span>
        )}
      </div>

      {/* Duration & Actions */}
      <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
        <div
          className={cn(
            "transition-opacity",
            showAddButton ? "opacity-100" : "hidden opacity-0 group-hover:opacity-100 sm:block"
          )}
          onClick={(e) => e.stopPropagation()}
        >
          <LikeButton trackId={track.id} className="max-sm:size-11" />
        </div>
        <div
          className={cn(
            "transition-opacity",
            showAddButton ? "hidden sm:block sm:opacity-0 sm:group-hover:opacity-100" : "hidden opacity-0 group-hover:opacity-100 sm:block"
          )}
          onClick={(e) => e.stopPropagation()}
        >
          <AddToPlaylistButton trackId={track.id} />
        </div>

        <span className="hidden w-11 text-right text-[0.8125rem] tabular-nums text-muted-foreground sm:block">
          {formatDuration(track.duration)}
        </span>

        <Button
          size="sm"
          variant="ghost"
          aria-label={`More options for ${track.title}`}
          aria-haspopup="menu"
          className="h-8 w-8 p-0 text-muted-foreground max-sm:-mr-2 max-sm:size-11 hover:bg-transparent hover:text-foreground sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            openMenu(
              { clientX: r.right, clientY: r.bottom + 4, preventDefault: () => e.preventDefault(), stopPropagation: () => e.stopPropagation() },
              menuTarget,
            )
          }}
        >
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}
