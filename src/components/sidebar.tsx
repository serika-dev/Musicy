"use client"

import Link from "next/link"
import Image from "next/image"
import { useSession } from "next-auth/react"
import {
  targetFromHref,
  useContextMenu,
} from "@/components/context-menu/context-menu-provider"
import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  BadgeCheck,
  Disc3,
  Download,
  Heart,
  LayoutGrid,
  Library,
  List,
  ListMusic,
  Mic,
  MoreHorizontal,
  Pin,
  PinOff,
  Plus,
  Sparkles,
  Volume2,
  X,
} from "lucide-react"
import { usePlaylists, useNewPlaylist } from "@/hooks/usePlaylist"
import { useFollowedArtists } from "@/hooks/useFollowedArtists"
import { useDailyMixes } from "@/hooks/useDailyMixes"
import { usePodcastLibrary } from "@/hooks/usePodcasts"
import { useSavedAlbums } from "@/hooks/useSavedAlbums"
import { useSettings } from "@/hooks/useSettings"
import { useMusicPlayer } from "@/contexts/music-player-context"
import { ArtistImage } from "@/components/artist-image"
import {
  DEFAULT_LIBRARY_LAYOUT,
  type LibraryLayout,
  type LibrarySort,
} from "@/lib/settings-defaults"
import { Chips } from "@/components/shared/chips"
import { SearchField } from "@/components/shared/search-field"
import { cn } from "@/lib/utils"
import { artworkUrl } from "@/lib/image-url";

interface SidebarProps {
  className?: string
}

type LibraryFilter = "all" | "playlists" | "albums" | "podcasts" | "artists" | "mixes"
type ItemKind = Exclude<LibraryFilter, "all">

const FILTERS: { id: ItemKind; label: string }[] = [
  { id: "playlists", label: "Playlists" },
  { id: "albums", label: "Albums" },
  { id: "podcasts", label: "Podcasts" },
  { id: "artists", label: "Artists" },
  { id: "mixes", label: "Mixes" },
]

const SORTS: { id: LibrarySort; label: string }[] = [
  { id: "type", label: "Type" },
  { id: "custom", label: "Custom order" },
  { id: "alphabetical", label: "Alphabetical" },
  { id: "creator", label: "Creator" },
]

/** Order used by the "Type" sort (and the default spot for new items). */
const KIND_RANK: Record<ItemKind, number> = {
  playlists: 0,
  mixes: 1,
  albums: 2,
  podcasts: 3,
  artists: 4,
}

interface LibraryItem {
  key: string
  kind: ItemKind
  href: string
  title: string
  subtitle: React.ReactNode
  /** Plain-text subtitle, for search. */
  subtitleText: string
  /** Sort key for "Creator". */
  creator: string
  /** Artwork; `sizes` is the next/image sizes hint for the slot it fills. */
  art: (sizes: string) => React.ReactNode
  /** Artists get round artwork. */
  round?: boolean
  playing?: boolean
  /** Hidden in the "all" view unless pinned (keeps mixes from swamping it). */
  collapsed?: boolean
}

type DropPosition = "before" | "after"

interface LibraryRowProps {
  item: LibraryItem
  /** "list" rows (sidebar, page list view) or "grid" tiles (page grid view). */
  layout: "list" | "grid"
  /** Big rows with an always-visible ⋯ on touch screens (the full page). */
  roomy?: boolean
  active: boolean
  pinned: boolean
  canMoveUp: boolean
  canMoveDown: boolean
  onTogglePin: () => void
  onMove: (dir: -1 | 1) => void
  draggable: boolean
  dropIndicator: DropPosition | null
  onDragStart: () => void
  onDragOver: (pos: DropPosition) => void
  onDrop: () => void
  onDragEnd: () => void
}

function LibraryRow({
  item,
  layout,
  roomy = false,
  active,
  pinned,
  canMoveUp,
  canMoveDown,
  onTogglePin,
  onMove,
  draggable,
  dropIndicator,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: LibraryRowProps) {
  const { openMenu } = useContextMenu()
  const grid = layout === "grid"
  const showMenu = (e: {
    clientX: number
    clientY: number
    preventDefault: () => void
    stopPropagation: () => void
  }) =>
    openMenu(e, targetFromHref(item.href), {
      entries: [
        {
          type: "item",
          id: "pin",
          label: pinned ? "Unpin" : "Pin to top",
          icon: pinned ? PinOff : Pin,
          onSelect: onTogglePin,
        },
        {
          type: "item",
          id: "move-up",
          label: grid ? "Move left" : "Move up",
          icon: grid ? ArrowLeft : ArrowUp,
          disabled: !canMoveUp,
          onSelect: () => onMove(-1),
        },
        {
          type: "item",
          id: "move-down",
          label: grid ? "Move right" : "Move down",
          icon: grid ? ArrowRight : ArrowDown,
          disabled: !canMoveDown,
          onSelect: () => onMove(1),
        },
      ],
    })

  const optionsButton = (
    <button
      type="button"
      aria-label={`Options for ${item.title}`}
      aria-haspopup="menu"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        showMenu({
          clientX: r.right,
          clientY: r.bottom + 4,
          preventDefault: () => e.preventDefault(),
          stopPropagation: () => e.stopPropagation(),
        })
      }}
      className={cn(
        "absolute flex items-center justify-center rounded-full text-muted-foreground opacity-0 transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover/row:opacity-100",
        grid
          ? "right-4 top-4 bg-black/60 text-white backdrop-blur-sm hover:bg-black/80"
          : "right-2 top-1/2 -translate-y-1/2 hover:bg-accent",
        roomy ? "size-11 pointer-coarse:opacity-100" : "h-7 w-7",
        roomy && (grid ? "right-3 top-3 md:right-4 md:top-4" : "right-0"),
      )}
    >
      <MoreHorizontal className="h-4 w-4" />
    </button>
  )

  const pinBadge = pinned && (
    <Pin className="h-3 w-3 shrink-0 rotate-45 fill-primary text-primary" aria-label="Pinned" />
  )

  return (
    <li
      className="group/row relative"
      draggable={draggable}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move"
        e.dataTransfer.setData("text/plain", item.key)
        onDragStart()
      }}
      onDragOver={(e) => {
        e.preventDefault()
        const rect = e.currentTarget.getBoundingClientRect()
        onDragOver(
          grid
            ? e.clientX < rect.left + rect.width / 2 ? "before" : "after"
            : e.clientY < rect.top + rect.height / 2 ? "before" : "after",
        )
      }}
      onDrop={(e) => {
        e.preventDefault()
        onDrop()
      }}
      onDragEnd={onDragEnd}
      onContextMenu={showMenu}
    >
      {dropIndicator && (
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute z-10 rounded-full bg-primary",
            grid
              ? cn("inset-y-2 w-0.5", dropIndicator === "before" ? "-left-1.5" : "-right-1.5")
              : cn("inset-x-2 h-0.5", dropIndicator === "before" ? "-top-px" : "-bottom-px"),
          )}
        />
      )}
      {grid ? (
        <Link
          href={item.href}
          aria-current={active ? "page" : undefined}
          draggable={false}
          className={cn(
            "block rounded-2xl p-2 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-foreground/60 md:p-3",
            active ? "bg-accent" : "hover:bg-foreground/[0.07]",
          )}
        >
          <div
            className={cn(
              "relative aspect-square overflow-hidden shadow-lg shadow-black/30",
              item.round ? "rounded-full" : "rounded-xl",
              // The icons stand in for a cover here.
              "[&_svg]:size-16",
            )}
          >
            {item.art("(max-width: 640px) 45vw, 200px")}
          </div>
          <p
            className={cn(
              "mt-2.5 truncate text-[0.9375rem] font-semibold",
              item.playing ? "text-primary" : "text-foreground",
              item.round && "text-center",
            )}
          >
            {item.title}
          </p>
          <p
            className={cn(
              "mt-0.5 flex min-w-0 items-center gap-1 text-[0.8125rem] text-muted-foreground",
              item.round && "justify-center",
            )}
          >
            {pinBadge}
            <span className="truncate">{item.subtitle}</span>
          </p>
        </Link>
      ) : (
        <Link
          href={item.href}
          aria-current={active ? "page" : undefined}
          draggable={false}
          className={cn(
            "flex min-w-0 items-center gap-3 rounded-xl p-2 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-foreground/60",
            roomy ? "pr-12" : "pr-10",
            active ? "bg-accent" : "hover:bg-foreground/[0.07]",
          )}
        >
          <div
            className={cn(
              "relative shrink-0 overflow-hidden",
              roomy ? "size-16" : "h-12 w-12",
              item.round ? "rounded-full" : roomy ? "rounded-xl" : "rounded-lg",
            )}
          >
            {item.art(roomy ? "64px" : "48px")}
          </div>
          <div className="min-w-0 flex-1">
            <p
              className={cn(
                "truncate leading-tight",
                roomy ? "text-[1.0625rem] font-semibold" : "text-[0.9375rem]",
                item.playing ? "text-primary" : "text-foreground",
              )}
            >
              {item.title}
            </p>
            <p className="mt-1 flex min-w-0 items-center gap-1 truncate text-[0.8125rem] text-muted-foreground">
              {pinBadge}
              <span className="truncate">{item.subtitle}</span>
            </p>
          </div>
          {item.playing && (
            <Volume2 className="h-4 w-4 shrink-0 text-primary" aria-label="Now playing" />
          )}
        </Link>
      )}
      {optionsButton}
    </li>
  )
}

/** Move `key` next to `target` within `list` (both must be in it). */
function moveKey(list: string[], key: string, target: string, pos: DropPosition): string[] {
  const without = list.filter((k) => k !== key)
  const at = without.indexOf(target)
  if (at < 0) return list
  without.splice(pos === "before" ? at : at + 1, 0, key)
  return without
}

export function Sidebar({ className }: SidebarProps) {
  return <LibraryView className={className} variant="sidebar" />
}

const VIEW_KEY = "musicy:library-view"

/**
 * Your Library: the sidebar panel, or the full /library page (search, and a
 * list or grid view). Both share the same items, sort, pins and order.
 */
export function LibraryView({
  className,
  variant = "sidebar",
}: {
  className?: string
  variant?: "sidebar" | "page"
}) {
  const page = variant === "page"
  const { data: session } = useSession()
  const pathname = usePathname()
  const [filter, setFilter] = useState<LibraryFilter>("all")
  const [query, setQuery] = useState("")
  const [view, setView] = useState<"list" | "grid">("list")
  // The page remembers list/grid per browser; phones start on the list.
  useEffect(() => {
    if (!page) return
    let saved: string | null = null
    try {
      saved = localStorage.getItem(VIEW_KEY)
    } catch {}
    if (saved === "list" || saved === "grid") setView(saved)
    else if (window.matchMedia("(min-width: 768px)").matches) setView("grid")
  }, [page])
  const chooseView = (v: "list" | "grid") => {
    setView(v)
    try {
      localStorage.setItem(VIEW_KEY, v)
    } catch {}
  }
  const rowLayout = page ? view : "list"
  const [dragKey, setDragKey] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<{ key: string; pos: DropPosition } | null>(null)
  const { data: playlistsData } = usePlaylists(true, 50, 0)
  const { data: followedArtistsData } = useFollowedArtists(page ? 200 : 20, 0)
  const { data: dailyMixesData } = useDailyMixes()
  const { data: podcastLibrary } = usePodcastLibrary(!!session)
  const { data: savedAlbumsData } = useSavedAlbums(!!session)
  const { settings, updateSettings } = useSettings()
  const { create: handleCreatePlaylist, isCreating } = useNewPlaylist()
  const { playbackContext, currentTrack } = useMusicPlayer()

  const isActive = (path: string) => pathname === path
  // The row whose collection is feeding the queue gets a speaker glyph.
  const isPlayingFrom = (type: string, id: string) =>
    !!currentTrack && playbackContext?.type === type && playbackContext?.id === id

  if (!session) return null

  const layout: LibraryLayout = settings.libraryLayout ?? DEFAULT_LIBRARY_LAYOUT
  const saveLayout = (patch: Partial<LibraryLayout>) =>
    updateSettings({ libraryLayout: { ...layout, ...patch } })

  const mixes = Array.isArray(dailyMixesData) ? dailyMixesData : []
  const playlists = playlistsData?.playlists ?? []
  const artists = followedArtistsData?.artists ?? []
  const shows = podcastLibrary?.subscriptions ?? []
  const savedAlbums = savedAlbumsData?.albums ?? []

  // ---- Every library entry, in "Type" order ----
  const items: LibraryItem[] = [
    {
      key: "special:liked",
      kind: "playlists",
      href: "/liked-songs",
      title: "Liked Songs",
      subtitleText: "Playlist",
      creator: "",
      subtitle: (
        <>
          <span className="text-primary">●</span> Playlist
        </>
      ),
      art: () => (
        <div className="flex h-full w-full items-center justify-center rounded-md bg-gradient-to-br from-[#ff8fab] to-[#8a1f52]">
          <Heart className="h-5 w-5 fill-white text-white" />
        </div>
      ),
    },
    {
      key: "special:downloads",
      kind: "playlists",
      href: "/downloads",
      title: "Downloads",
      subtitleText: "Offline library",
      creator: "",
      subtitle: "Offline library",
      art: () => (
        <div className="flex h-full w-full items-center justify-center rounded-md bg-gradient-to-br from-[#6fdcb0] to-[#14664a]">
          <Download className="h-5 w-5 text-white" />
        </div>
      ),
    },
    // biome-ignore lint/suspicious/noExplicitAny: daily mix payload is untyped
    ...mixes.map((mix: any, i: number) => ({
      key: `mix:${mix.id}`,
      kind: "mixes" as const,
      href: `/daily-mixes/${mix.id}`,
      title: mix.name,
      creator: "Musicy",
      subtitle: `Mix · ${mix.tracks?.length || 0} songs`,
      subtitleText: `Mix · ${mix.tracks?.length || 0} songs`,
      playing: isPlayingFrom("daily-mix", mix.id),
      collapsed: i >= 3,
      art: (sizes: string) => mix.coverImageUrl ? (
        <Image src={artworkUrl(mix.coverImageUrl, 128) ?? mix.coverImageUrl} alt="" fill unoptimized className="rounded-md object-cover" sizes={sizes} />
      ) : (
        <div className="flex h-full w-full items-center justify-center rounded-md bg-gradient-to-br from-primary/50 to-primary">
          <Sparkles className="h-5 w-5 text-white" />
        </div>
      ),
    })),
    ...playlists.map((playlist) => ({
      key: `playlist:${playlist.id}`,
      kind: "playlists" as const,
      href: `/playlists/${playlist.id}`,
      title: playlist.name,
      creator: playlist.owner.displayName || playlist.owner.username || "",
      subtitle: `Playlist · ${playlist._count.tracks} songs`,
      subtitleText: `Playlist · ${playlist._count.tracks} songs`,
      playing: isPlayingFrom("playlist", playlist.id),
      art: (sizes: string) => playlist.coverImageUrl ? (
        <Image src={artworkUrl(playlist.coverImageUrl, 128) ?? playlist.coverImageUrl} alt="" fill unoptimized className="rounded-md object-cover" sizes={sizes} />
      ) : (
        <div className="flex h-full w-full items-center justify-center rounded-md bg-secondary">
          <ListMusic className="h-5 w-5 text-muted-foreground" />
        </div>
      ),
    })),
    ...savedAlbums.map((album) => ({
      key: `album:${album.id}`,
      kind: "albums" as const,
      href: `/albums/${album.id}`,
      title: album.title,
      creator: album.artist.name,
      subtitle: `Album · ${album.artist.name}`,
      subtitleText: `Album · ${album.artist.name}`,
      playing: isPlayingFrom("album", album.id),
      art: (sizes: string) => album.coverImageUrl ? (
        <Image src={artworkUrl(album.coverImageUrl, 128) ?? album.coverImageUrl} alt="" fill unoptimized className="rounded-md object-cover" sizes={sizes} />
      ) : (
        <div className="flex h-full w-full items-center justify-center rounded-md bg-secondary">
          <Disc3 className="h-5 w-5 text-muted-foreground" />
        </div>
      ),
    })),
    ...(shows.length > 0 || filter === "podcasts"
      ? [
          {
            key: "special:podcasts",
            kind: "podcasts" as const,
            href: "/podcasts",
            title: "Podcasts",
            creator: "",
            subtitle: "Browse and follow shows",
            subtitleText: "Browse and follow shows",
            art: () => (
              <div className="flex h-full w-full items-center justify-center rounded-md bg-gradient-to-br from-[#6fd6e0] to-[#155e6b]">
                <Mic className="h-5 w-5 text-white" />
              </div>
            ),
          },
        ]
      : []),
    ...shows.map((podcast) => ({
      key: `podcast:${podcast.id}`,
      kind: "podcasts" as const,
      href: `/podcasts/${podcast.id}`,
      title: podcast.title,
      creator: podcast.author || "",
      subtitle: `Podcast · ${podcast.author || `${podcast._count.episodes} episodes`}`,
      subtitleText: `Podcast · ${podcast.author || `${podcast._count.episodes} episodes`}`,
      playing: isPlayingFrom("podcast", podcast.id),
      art: (sizes: string) => podcast.imageUrl ? (
        <Image src={podcast.imageUrl} alt="" fill className="rounded-md object-cover" sizes={sizes} />
      ) : (
        <div className="flex h-full w-full items-center justify-center rounded-md bg-secondary">
          <Mic className="h-5 w-5 text-muted-foreground" />
        </div>
      ),
    })),
    ...artists.map((artist) => ({
      key: `artist:${artist.id}`,
      kind: "artists" as const,
      href: `/artists/${artist.id}`,
      title: artist.name,
      creator: artist.name,
      subtitleText: "Artist",
      round: true,
      subtitle: (
        <span className="inline-flex items-center gap-1">
          Artist
          {artist.verified && <BadgeCheck className="h-3.5 w-3.5 text-primary" aria-label="Verified" />}
        </span>
      ),
      art: () => (
        <ArtistImage
          artistId={artist.id}
          artistImageUrl={artist.imageUrl}
          artistName={artist.name}
          className="h-full w-full rounded-full object-cover"
          fallbackClassName="flex h-full w-full items-center justify-center rounded-full bg-secondary"
        />
      ),
    })),
  ]

  // ---- Arrange: pinned first (in pin order), then the chosen sort ----
  const byKey = new Map(items.map((it) => [it.key, it]))
  const pinnedKeys = layout.pinned.filter((k) => byKey.has(k))
  const pinnedSet = new Set(pinnedKeys)
  const rest = items.filter((it) => !pinnedSet.has(it.key))
  const typeIndex = new Map(items.map((it, i) => [it.key, i]))
  const compareText = (a: string, b: string) =>
    a.localeCompare(b, undefined, { sensitivity: "base", numeric: true })

  let sortedRest: LibraryItem[]
  switch (layout.sort) {
    case "alphabetical":
      sortedRest = [...rest].sort((a, b) => compareText(a.title, b.title))
      break
    case "creator":
      sortedRest = [...rest].sort(
        (a, b) => compareText(a.creator || "￿", b.creator || "￿") || compareText(a.title, b.title),
      )
      break
    case "custom": {
      // Saved order first; anything new since (a fresh save or follow) goes on top.
      const position = new Map(layout.order.map((k, i) => [k, i]))
      const known = rest.filter((it) => position.has(it.key))
      const fresh = rest.filter((it) => !position.has(it.key))
      known.sort((a, b) => (position.get(a.key) ?? 0) - (position.get(b.key) ?? 0))
      sortedRest = [...fresh, ...known]
      break
    }
    default:
      sortedRest = [...rest].sort(
        (a, b) =>
          KIND_RANK[a.kind] - KIND_RANK[b.kind] ||
          (typeIndex.get(a.key) ?? 0) - (typeIndex.get(b.key) ?? 0),
      )
  }
  const pinnedItems = pinnedKeys.map((k) => byKey.get(k) as LibraryItem)
  const q = query.trim().toLocaleLowerCase()
  const matches = (it: LibraryItem) =>
    !q ||
    it.title.toLocaleLowerCase().includes(q) ||
    it.subtitleText.toLocaleLowerCase().includes(q) ||
    it.creator.toLocaleLowerCase().includes(q)
  // The sidebar folds older mixes away; the page and searches show everything.
  const visible = (it: LibraryItem) =>
    matches(it) &&
    (filter === "all"
      ? page || !!q || !it.collapsed || pinnedSet.has(it.key) || layout.sort === "custom"
      : it.kind === filter)
  const shownPinned = pinnedItems.filter(visible)
  const shownRest = sortedRest.filter(visible)

  // ---- Reordering ----
  const togglePin = (key: string) => {
    if (pinnedSet.has(key)) {
      saveLayout({ pinned: pinnedKeys.filter((k) => k !== key) })
    } else {
      saveLayout({ pinned: [key, ...pinnedKeys] })
    }
  }

  /** Reorder within the pinned group, or within the unpinned list (switching to custom order). */
  const reorder = (key: string, target: string, pos: DropPosition) => {
    if (key === target) return
    const keyPinned = pinnedSet.has(key)
    if (keyPinned !== pinnedSet.has(target)) {
      // Dropped across the pinned boundary: pin or unpin it at that spot.
      if (keyPinned) {
        const order = moveKey(
          [key, ...sortedRest.map((it) => it.key)],
          key,
          target,
          pos,
        )
        saveLayout({ pinned: pinnedKeys.filter((k) => k !== key), order, sort: "custom" })
      } else {
        saveLayout({ pinned: moveKey([...pinnedKeys, key], key, target, pos) })
      }
      return
    }
    if (keyPinned) {
      saveLayout({ pinned: moveKey(pinnedKeys, key, target, pos) })
    } else {
      saveLayout({
        order: moveKey(
          sortedRest.map((it) => it.key),
          key,
          target,
          pos,
        ),
        sort: "custom",
      })
    }
  }

  const moveBy = (key: string, dir: -1 | 1) => {
    const group = pinnedSet.has(key) ? shownPinned : shownRest
    const i = group.findIndex((it) => it.key === key)
    const neighbour = group[i + dir]
    if (neighbour) reorder(key, neighbour.key, dir === -1 ? "before" : "after")
  }

  const endDrag = () => {
    setDragKey(null)
    setDropTarget(null)
  }

  const renderRow = (item: LibraryItem, group: LibraryItem[], index: number) => (
    <LibraryRow
      key={item.key}
      item={item}
      layout={rowLayout}
      roomy={page}
      active={isActive(item.href)}
      pinned={pinnedSet.has(item.key)}
      canMoveUp={index > 0}
      canMoveDown={index < group.length - 1}
      onTogglePin={() => togglePin(item.key)}
      onMove={(dir) => moveBy(item.key, dir)}
      draggable
      dropIndicator={dragKey && dragKey !== item.key && dropTarget?.key === item.key ? dropTarget.pos : null}
      onDragStart={() => setDragKey(item.key)}
      onDragOver={(pos) => {
        if (dragKey && (dropTarget?.key !== item.key || dropTarget.pos !== pos)) {
          setDropTarget({ key: item.key, pos })
        }
      }}
      onDrop={() => {
        if (dragKey && dropTarget) reorder(dragKey, dropTarget.key, dropTarget.pos)
        endDrag()
      }}
      onDragEnd={endDrag}
    />
  )

  const nothingToShow = shownPinned.length + shownRest.length === 0
  const sortLabel = SORTS.find((s) => s.id === layout.sort)?.label ?? "Type"

  const createButton = page ? (
    <Button
      onClick={handleCreatePlaylist}
      disabled={isCreating}
      className="h-12 shrink-0 gap-1.5 rounded-full px-5 font-semibold max-sm:w-12 max-sm:px-0"
    >
      <Plus className="!size-5" />
      <span className="max-sm:sr-only">Create playlist</span>
    </Button>
  ) : (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          size="icon"
          variant="ghost"
          className="h-8 w-8 rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
          onClick={handleCreatePlaylist}
          disabled={isCreating}
          aria-label="Create playlist"
        >
          <Plus className="!size-5" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Create playlist</TooltipContent>
    </Tooltip>
  )

  const sortMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Sort library: ${sortLabel}`}
          className={cn(
            "flex shrink-0 items-center gap-1.5 rounded-full text-muted-foreground transition-colors hover:text-foreground",
            page ? "h-11 px-3 text-sm font-medium" : "px-2 py-1 text-[0.8125rem]",
          )}
        >
          {sortLabel}
          <ArrowUpDown className="h-3.5 w-3.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel className="text-xs text-muted-foreground">Sort by</DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={layout.sort}
          onValueChange={(v) => {
            const sort = v as LibrarySort
            // Switching to custom keeps whatever order is on screen now.
            saveLayout(
              sort === "custom" && layout.sort !== "custom"
                ? { sort, order: sortedRest.map((it) => it.key) }
                : { sort },
            )
          }}
        >
          {SORTS.map((s) => (
            <DropdownMenuRadioItem key={s.id} value={s.id}>
              {s.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <p className="px-2 py-1.5 text-[0.6875rem] leading-snug text-muted-foreground">
          Drag items to reorder, or right-click one to pin it.
        </p>
      </DropdownMenuContent>
    </DropdownMenu>
  )

  const grid = rowLayout === "grid"
  const items$ = (
    <ul
      aria-label="Your Library"
      className={cn(
        grid
          ? "grid grid-cols-2 gap-x-2 gap-y-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6"
          : "space-y-0.5",
      )}
    >
      {shownPinned.map((item, i) => renderRow(item, shownPinned, i))}
      {shownPinned.length > 0 && shownRest.length > 0 && (
        <li aria-hidden className={cn("h-px bg-border/60", grid ? "col-span-full mx-2 my-2" : "mx-2 my-1")} />
      )}
      {shownRest.map((item, i) => renderRow(item, shownRest, i))}
    </ul>
  )

  const emptyHint = nothingToShow && (q || filter !== "all") && (
    <div className={cn("mt-2 rounded-2xl bg-foreground/[0.07] p-4", page ? "max-w-md" : "mx-2")}>
      <p className="text-sm font-semibold">
        {q
          ? `Nothing in Your Library matches "${query.trim()}"`
          : filter === "artists"
            ? "Follow your first artist"
            : filter === "albums"
              ? "Save your first album"
              : filter === "podcasts"
                ? "Follow your first podcast"
                : filter === "mixes"
                  ? "Your mixes are brewing"
                  : "Create your first playlist"}
      </p>
      <p className="mt-1 text-[0.8125rem] text-muted-foreground">
        {q
          ? "Try another word, or clear the search."
          : filter === "artists"
            ? "Tap follow on any artist page to keep them here."
            : filter === "albums"
              ? "Tap ⊕ on any album page to keep it here."
              : filter === "podcasts"
                ? "Follow a show on its podcast page to keep it here."
                : filter === "mixes"
                  ? "Listen to a few songs and daily mixes will appear."
                  : "It's easy, we'll help you."}
      </p>
      {!q && filter === "playlists" && (
        <Button
          size="sm"
          onClick={handleCreatePlaylist}
          disabled={isCreating}
          className="mt-3 rounded-full bg-foreground px-4 font-semibold text-background hover:bg-foreground/90"
        >
          Create playlist
        </Button>
      )}
    </div>
  )

  const chips = (
    <div className={cn("flex items-center gap-2 overflow-x-auto no-scrollbar", page ? "py-1" : "px-4 pb-2 pt-1")}>
      {filter !== "all" && (
        <button
          type="button"
          onClick={() => setFilter("all")}
          aria-label="Clear filter"
          className="chip w-8 justify-center px-0"
        >
          <X className="h-4 w-4" />
        </button>
      )}
      {FILTERS.map((f) => (
        <button
          key={f.id}
          type="button"
          className="chip"
          data-active={filter === f.id}
          aria-pressed={filter === f.id}
          onClick={() => setFilter(filter === f.id ? "all" : f.id)}
        >
          {f.label}
        </button>
      ))}
    </div>
  )

  if (page) {
    return (
      <div className={cn("space-y-5 pb-6 lg:space-y-6", className)}>
        <div className="flex items-end justify-between gap-3 pt-2 lg:pt-8">
          <h1 className="text-[2.125rem] font-black leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
            Your Library
          </h1>
          {createButton}
        </div>
        <Chips
          label="Show"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All" },
            ...FILTERS.map((f) => ({ value: f.id, label: f.label })),
          ]}
        />
        <div className="flex flex-wrap items-center gap-x-2 gap-y-3">
          <SearchField
            value={query}
            onChange={setQuery}
            label="Search in Your Library"
            className="sm:max-w-sm"
          />
          <div className="ml-auto flex items-center gap-1 max-sm:-ml-3 max-sm:w-[calc(100%+0.75rem)] max-sm:justify-between">
            {sortMenu}
            {/* biome-ignore lint/a11y/useSemanticElements: two toggle buttons, not a form */}
            <div
              role="group"
              aria-label="Layout"
              className="flex items-center rounded-full bg-foreground/[0.09]"
            >
              {(
                [
                  { id: "list", label: "List view", Icon: List },
                  { id: "grid", label: "Grid view", Icon: LayoutGrid },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-label={label}
                  aria-pressed={view === id}
                  onClick={() => chooseView(id)}
                  className={cn(
                    "flex size-11 items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
                    view === id
                      ? "bg-foreground text-background"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  <Icon className="size-5" />
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="-mx-2 md:-mx-3">{items$}</div>
        {emptyHint}
      </div>
    )
  }

  return (
    <div className={cn("app-panel flex flex-col rounded-xl", className)}>
      {/* Header */}
      <div className="flex items-center justify-between px-4 pb-2 pt-3">
        <Link
          href="/library"
          className="flex items-center gap-2.5 font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          <Library className="h-5 w-5" />
          <span>Your Library</span>
        </Link>
        {createButton}
      </div>

      {chips}

      <div className="flex justify-end px-3 pb-1">{sortMenu}</div>

      <ScrollArea className="min-h-0 flex-1 px-2 pb-2">
        <div className="pb-2">
          {items$}
          {emptyHint}
        </div>
      </ScrollArea>
    </div>
  )
}
