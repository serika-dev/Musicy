"use client"

import type { LucideIcon } from "lucide-react"
import { Pause, Play } from "lucide-react"
import Link from "next/link"
import { slots } from "@/components/home/labels"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { artworkUrl } from "@/lib/image-url"
import { cn } from "@/lib/utils"

export interface QuickAccessItem {
  key: string
  href: string
  title: string
  imageUrl?: string | null
  /** Shown instead of artwork (Liked Songs, shortcuts). */
  icon?: LucideIcon
  /** Tailwind gradient classes behind `icon`. */
  gradient?: string
  /** Omit for tiles that only navigate. */
  onPlay?: () => unknown
  /** This tile's collection is what's playing now. */
  playing?: boolean
  onContextMenu?: (e: React.MouseEvent) => void
}

const GRID = "grid grid-cols-2 gap-2 xl:grid-cols-4 xl:gap-3"

/**
 * The dense grid at the top of home: compact horizontal tiles for the things
 * the listener is most likely to want right now, with a play button on hover.
 */
export function QuickAccess({
  items,
  onArtHover,
}: {
  items: QuickAccessItem[]
  /** Reports the hovered/focused tile's artwork (null when leaving the grid). */
  onArtHover?: (imageUrl: string | null) => void
}) {
  return (
    <ul
      className={GRID}
      onMouseLeave={() => onArtHover?.(null)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onArtHover?.(null)
      }}
    >
      {items.map((item) => (
        <QuickTile
          key={item.key}
          item={item}
          onActivate={() => onArtHover?.(item.imageUrl ?? null)}
        />
      ))}
    </ul>
  )
}

function QuickTile({ item, onActivate }: { item: QuickAccessItem; onActivate: () => void }) {
  const Icon = item.icon
  return (
    <li className="group relative min-w-0" onMouseEnter={onActivate} onFocus={onActivate}>
      <Link
        href={item.href}
        onContextMenu={item.onContextMenu}
        className="flex h-14 items-center overflow-hidden rounded-md bg-foreground/[0.07] transition-colors hover:bg-foreground/[0.14] focus-visible:bg-foreground/[0.14] focus-visible:outline-none md:h-16"
      >
        <div
          className={cn(
            "relative flex aspect-square h-full shrink-0 items-center justify-center overflow-hidden bg-secondary shadow-[4px_0_12px_rgba(0,0,0,0.25)]",
            !item.imageUrl && item.gradient && `bg-gradient-to-br ${item.gradient}`,
          )}
        >
          {item.imageUrl ? (
            // biome-ignore lint/performance/noImgElement: remote artwork from arbitrary hosts
            <img
              src={artworkUrl(item.imageUrl, 128)}
              alt=""
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            Icon && <Icon className="h-5 w-5 text-white md:h-6 md:w-6" />
          )}
        </div>
        <span
          className={cn(
            "line-clamp-2 min-w-0 flex-1 break-words px-3 text-[0.8125rem] font-semibold leading-tight md:text-sm",
            item.playing && "text-primary",
            // Make room for the play button while it shows.
            item.onPlay && "transition-[padding] md:group-hover:pr-14 md:group-focus-within:pr-14",
            item.onPlay && item.playing && "md:pr-14",
          )}
        >
          {item.title}
        </span>
      </Link>
      {item.onPlay && (
        <Button
          size="icon"
          onClick={(e) => {
            e.preventDefault()
            e.stopPropagation()
            void item.onPlay?.()
          }}
          aria-label={item.playing ? `Pause ${item.title}` : `Play ${item.title}`}
          className={cn(
            "absolute right-2 top-1/2 hidden h-9 w-9 -translate-y-1/2 rounded-full shadow-xl shadow-black/40 transition-opacity hover:scale-105 hover:bg-primary focus-visible:opacity-100 md:flex",
            item.playing ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-within:opacity-100",
          )}
        >
          {item.playing ? (
            <Pause className="!size-4 fill-current" />
          ) : (
            <Play className="ml-0.5 !size-4 fill-current" />
          )}
        </Button>
      )}
    </li>
  )
}

/** Same grid and tile size as QuickAccess, for while it loads. */
export function QuickAccessSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className={GRID} aria-hidden>
      {slots(count, "quick").map((key) => (
        <div
          key={key}
          className="flex h-14 items-center overflow-hidden rounded-md bg-foreground/[0.04] md:h-16"
        >
          <Skeleton className="aspect-square h-full shrink-0 rounded-none bg-muted/50" />
          <Skeleton className="mx-3 h-3.5 flex-1" />
        </div>
      ))}
    </div>
  )
}
