"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { Music2, Play } from "lucide-react"
import type * as React from "react"

import { ArtistCredits, type CreditSource } from "@/components/shared/artist-credits"
import { Button } from "@/components/ui/button"
import { artworkUrl } from "@/lib/image-url"
import { cn } from "@/lib/utils"

interface MediaCardProps {
  href: string
  title: string
  subtitle?: string
  /** If provided, the subtitle becomes a link to this URL. */
  subtitleHref?: string
  /**
   * Credited artists: shown in place of `subtitle`, each its own link
   * ("A, B & C"). Pass the album/track (credits, artist, featuredArtists).
   */
  artists?: CreditSource | null
  imageUrl?: string | null
  /** Render artwork as a circle (for artists). */
  rounded?: boolean
  /** Kind label prefixed to the subtitle (e.g. "Album · Artist"). */
  badge?: string
  /** Called when the floating play button is pressed. Omit to hide it. */
  onPlay?: (e: React.MouseEvent) => void
  fallback?: React.ReactNode
  className?: string
  /** Custom right-click menu (otherwise the link decides it). */
  onContextMenu?: (e: React.MouseEvent) => void
}

export function MediaCard({
  href,
  title,
  subtitle,
  subtitleHref,
  artists,
  imageUrl,
  rounded = false,
  badge,
  onPlay,
  fallback,
  className,
  onContextMenu,
}: MediaCardProps) {
  const router = useRouter()

  return (
    <Link
      href={href}
      onContextMenu={onContextMenu}
      className={cn(
        // Spotify-style tile: the whole card lifts onto a panel on hover.
        "group block rounded-2xl p-2 -m-2 transition-colors duration-200 hover:bg-foreground/[0.07] focus:outline-none focus-visible:bg-foreground/[0.07] focus-visible:ring-2 focus-visible:ring-foreground/60 md:p-3 md:-m-3",
        className,
      )}
    >
      <div className="space-y-2.5">
        <div
          className={cn(
            "relative aspect-square overflow-hidden bg-secondary shadow-lg shadow-black/30",
            rounded ? "rounded-full" : "rounded-xl"
          )}
        >
          {imageUrl ? (
            // biome-ignore lint/performance/noImgElement: remote artwork from arbitrary hosts
            <img
              src={artworkUrl(imageUrl, 384)}
              alt={title}
              className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
              loading="lazy"
            />
          ) : (
            (fallback ?? (
              <div className="flex h-full w-full items-center justify-center">
                <Music2 className="h-10 w-10 text-muted-foreground/40" />
              </div>
            ))
          )}

          {onPlay && (
            <div className="absolute bottom-2 right-2 translate-y-2 opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100 max-md:hidden">
              <Button
                size="icon"
                className="h-12 w-12 rounded-full shadow-xl shadow-black/50 hover:scale-105 hover:bg-primary"
                onClick={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  onPlay(e)
                }}
                aria-label={`Play ${title}`}
              >
                <Play className="ml-0.5 !size-5 fill-current" />
              </Button>
            </div>
          )}
        </div>

        <div className={cn("min-w-0", rounded && "text-center")}>
          <h3 className="truncate text-[0.9375rem] font-semibold leading-snug">
            {title}
          </h3>
          {(subtitle || badge || artists) && (
            <p className="mt-0.5 line-clamp-1 text-[0.8125rem] text-muted-foreground">
              {badge && (
                <span>
                  {badge}
                  {(subtitle || artists) && " · "}
                </span>
              )}
              {artists ? (
                <ArtistCredits source={artists} nested />
              ) : subtitle &&
                (subtitleHref ? (
                  <span
                    role="link"
                    tabIndex={0}
                    onClick={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      router.push(subtitleHref)
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault()
                        e.stopPropagation()
                        router.push(subtitleHref)
                      }
                    }}
                    className="cursor-pointer hover:text-foreground hover:underline"
                  >
                    {subtitle}
                  </span>
                ) : (
                  subtitle
                ))}
            </p>
          )}
        </div>
      </div>
    </Link>
  )
}
