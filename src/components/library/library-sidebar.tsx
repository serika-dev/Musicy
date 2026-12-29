"use client";

import {
  ArrowDown,
  ArrowUp,
  Blend,
  ChevronDown,
  Disc3,
  Library as LibraryIcon,
  ListMusic,
  LoaderCircle,
  Mic,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Pin,
  PinOff,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  UserRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { memo, type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  targetFromHref,
  useContextMenu,
} from "@/components/context-menu/context-menu-provider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useMusicPlayer } from "@/contexts/music-player-context";
import {
  EMPTY_HINT,
  isPlayingFrom,
  KIND_LABEL,
  type LibraryFilter,
  type LibraryItem,
  matchesQuery,
  SORTS,
  useLibrary,
  useReorder,
} from "@/hooks/useLibrary";
import { useLikeTrack } from "@/hooks/useLikedSongs";
import { usePlayLibraryItem } from "@/hooks/usePlayLibraryItem";
import { useAddToPlaylist, useNewPlaylist } from "@/hooks/usePlaylist";
import { groupByKind, type ItemKind } from "@/lib/library-items";
import type { LibrarySort } from "@/lib/settings-defaults";
import {
  clampWidth,
  DEFAULT_SIDEBAR,
  SIDEBAR_FOLD_AT,
  SIDEBAR_MAX,
  SIDEBAR_MIN,
  SIDEBAR_RAIL,
  type SidebarView,
  setSidebarPrefs,
  useSidebarPrefs,
} from "@/lib/sidebar-prefs";
import { carriesSong, droppedSong, useSongDragging } from "@/lib/song-drag";
import { cn } from "@/lib/utils";

const FILTERS = [
  { id: "all", label: "All", Icon: LibraryIcon },
  { id: "playlists", label: "Playlists", Icon: ListMusic },
  { id: "albums", label: "Albums", Icon: Disc3 },
  { id: "artists", label: "Artists", Icon: UserRound },
  { id: "mixes", label: "Mixes", Icon: Blend },
  { id: "podcasts", label: "Podcasts", Icon: Mic },
] as const;

const VIEWS: { id: SidebarView; label: string }[] = [
  { id: "list", label: "List" },
  { id: "compact", label: "Compact" },
  { id: "grid", label: "Covers" },
];

/** A section shows this many before "Show more". */
const FEW: Partial<Record<ItemKind, number>> = { mixes: 3 };
const SOME = 8;

const fold = () => setSidebarPrefs((now) => ({ collapsed: !now.collapsed }));

const shortcut = () => (/mac/i.test(navigator.platform) ? "⌘B" : "Ctrl+B");

const FOCUS =
  "outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-foreground/70";

/**
 * Your Library beside every page on a computer: drag its edge to resize it,
 * fold it to a strip of covers, or drop a song on a playlist.
 */
export function LibrarySidebar() {
  const { status } = useSession();
  const { currentTrack, playbackContext, isPlaying } = useMusicPlayer();
  const play = usePlayLibraryItem();
  if (status !== "authenticated") return null;
  // The player's clock ticks through here; the panel only hears of changes.
  return (
    <Panel
      play={play}
      isPlaying={isPlaying}
      fromType={currentTrack ? playbackContext?.type : null}
      fromId={playbackContext?.id}
      fromName={playbackContext?.name}
    />
  );
}

interface PanelProps {
  play: (item: LibraryItem) => unknown;
  isPlaying: boolean;
  fromType?: string | null;
  fromId?: string;
  fromName?: string;
}

const Panel = memo(function Panel({
  play,
  isPlaying,
  fromType,
  fromId,
  fromName,
}: PanelProps) {
  const from = { type: fromType, id: fromId, name: fromName };
  const pathname = usePathname();
  const prefs = useSidebarPrefs();
  const library = useLibrary(from);
  const { mark, rowProps } = useReorder(library.move);
  const { create, isCreating } = useNewPlaylist();
  const { openMenu } = useContextMenu();
  const songDragging = useSongDragging();
  const dropSong = useDropSong();

  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<ItemKind[]>([]);
  const frame = useRef<HTMLElement>(null);

  const rail = prefs.collapsed;

  // Ctrl/Cmd+B folds it, as in most apps with a sidebar.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "b" || !(e.metaKey || e.ctrlKey)) return;
      if (e.altKey || e.shiftKey || e.defaultPrevented) return;
      if ((e.target as HTMLElement | null)?.isContentEditable) return;
      e.preventDefault();
      fold();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const closeSearch = () => {
    setSearching(false);
    setQuery("");
  };

  const q = rail ? "" : query.trim();
  const shownFilter = rail || q ? "all" : filter;
  const visible = (it: LibraryItem) =>
    songDragging
      ? !!it.takesSongs
      : matchesQuery(it, q) &&
        (shownFilter === "all"
          ? !it.quiet || library.isPinned(it.key)
          : it.kind === shownFilter);
  const pinned = library.pinned.filter(visible);
  const rest = library.rest.filter(visible);
  const sectioned =
    library.sort === "type" && shownFilter === "all" && !q && !songDragging;

  // ---- One item, in whichever look
  const draw = (item: LibraryItem, look: Look, group: LibraryItem[]) => {
    const at = group.indexOf(item);
    const pinnedNow = library.isPinned(item.key);
    const step = (dir: -1 | 1) =>
      library.move(
        item.key,
        group[at + dir].key,
        dir === -1 ? "before" : "after",
      );
    return (
      <Item
        key={item.key}
        item={item}
        look={look}
        active={pathname === item.href}
        current={isPlayingFrom(item, from)}
        isPlaying={isPlaying}
        // Tiles already sit together at the top; no need to say it again.
        pinned={pinnedNow && look !== "tile"}
        dropping={songDragging}
        mark={mark(item.key)}
        rowProps={rowProps(
          item.key,
          look === "tile" || look === "cover" ? "x" : "y",
        )}
        onPlay={() => play(item)}
        onSong={(song) => dropSong(item, song)}
        onMenu={(e) =>
          openMenu(e, targetFromHref(item.href), {
            entries: [
              {
                type: "item",
                id: "pin",
                label: pinnedNow ? "Unpin" : "Pin to top",
                icon: pinnedNow ? PinOff : Pin,
                onSelect: () => library.togglePin(item.key),
              },
              {
                type: "item",
                id: "move-up",
                label: "Move up",
                icon: ArrowUp,
                disabled: at <= 0,
                onSelect: () => step(-1),
              },
              {
                type: "item",
                id: "move-down",
                label: "Move down",
                icon: ArrowDown,
                disabled: at >= group.length - 1,
                onSelect: () => step(1),
              },
            ],
          })
        }
      />
    );
  };

  const look: Look = songDragging
    ? "row"
    : prefs.view === "grid"
      ? "cover"
      : prefs.view === "compact"
        ? "line"
        : "row";
  const list = (items: LibraryItem[], group = items) => (
    <ul
      className={
        look === "cover"
          ? "grid grid-cols-[repeat(auto-fill,minmax(6.75rem,1fr))] gap-1"
          : "space-y-0.5"
      }
    >
      {items.map((it) => draw(it, look, group))}
    </ul>
  );

  const header = searching ? (
    <div className="side-in relative flex-1">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") closeSearch();
        }}
        // biome-ignore lint/a11y/noAutofocus: it opens because you asked to search
        autoFocus
        placeholder="Search in Your Library"
        aria-label="Search in Your Library"
        className="h-9 w-full rounded-full bg-foreground/[0.1] pl-9 pr-9 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-foreground/60 [&::-webkit-search-cancel-button]:hidden"
      />
      <button
        type="button"
        onClick={closeSearch}
        aria-label="Close search"
        className={cn(
          "absolute right-0.5 top-0.5 flex size-8 items-center justify-center rounded-full text-muted-foreground hover:text-foreground",
          FOCUS,
        )}
      >
        <X className="size-4" />
      </button>
    </div>
  ) : (
    <>
      <Link
        href="/library"
        className={cn(
          "min-w-0 flex-1 truncate rounded-md px-1 text-[1.0625rem] font-bold tracking-tight hover:underline",
          FOCUS,
        )}
      >
        Your Library
      </Link>
      <IconButton label="Search" onClick={() => setSearching(true)}>
        <Search />
      </IconButton>
      <ViewMenu
        sort={library.sort}
        onSort={library.setSort}
        view={prefs.view}
      />
      <IconButton
        label="Create playlist"
        onClick={create}
        disabled={isCreating}
      >
        <Plus className="!size-5" />
      </IconButton>
    </>
  );

  return (
    <aside
      ref={frame}
      aria-label="Your Library"
      className="side-frame relative hidden min-w-0 shrink-0 lg:block"
      style={{ width: rail ? `${SIDEBAR_RAIL}rem` : `${prefs.width}rem` }}
    >
      {/* Nothing in here may bleed into the page beside it. */}
      <div className="app-panel app-panel-side flex h-full flex-col overflow-hidden rounded-xl">
        {rail ? (
          <div className="side-in flex min-h-0 flex-1 flex-col items-center gap-1 pt-2.5">
            <IconButton
              label={`Open Your Library (${shortcut()})`}
              side="right"
              onClick={fold}
              className="size-11"
            >
              <PanelLeftOpen className="!size-5" />
            </IconButton>
            <IconButton
              label="Create playlist"
              side="right"
              onClick={create}
              disabled={isCreating}
              className="size-11"
            >
              <Plus className="!size-5" />
            </IconButton>
            <ScrollArea className="mt-1 min-h-0 w-full flex-1">
              <ul className="flex flex-col items-center gap-1 pb-3">
                {pinned.map((it) => draw(it, "rail", pinned))}
                {pinned.length > 0 && rest.length > 0 && (
                  <li
                    aria-hidden="true"
                    className="my-1.5 h-px w-8 bg-foreground/15"
                  />
                )}
                {rest.map((it) => draw(it, "rail", rest))}
              </ul>
            </ScrollArea>
          </div>
        ) : (
          // Full width from the start, so nothing is squashed while it opens.
          <div className="side-in flex min-h-0 min-w-[17rem] flex-1 flex-col">
            <div className="flex h-14 shrink-0 items-center gap-0.5 px-2.5">
              <IconButton label={`Fold (${shortcut()})`} onClick={fold}>
                <PanelLeftClose />
              </IconButton>
              {header}
            </div>

            {songDragging ? (
              <p className="side-in mx-3 mb-2 flex h-10 shrink-0 items-center px-1.5 text-[0.8125rem] font-semibold text-primary">
                Drop it on a playlist
              </p>
            ) : (
              !q && <FilterBar value={filter} onChange={setFilter} />
            )}

            <ScrollArea className="min-h-0 flex-1">
              <div
                key={`${shownFilter}-${look}-${library.sort}`}
                className="side-in space-y-3 px-2 pb-3 pt-1"
              >
                {library.loading ? (
                  <Waiting />
                ) : (
                  <>
                    {pinned.length > 0 &&
                      (songDragging || q ? (
                        list(pinned)
                      ) : (
                        <ul className="grid grid-cols-2 gap-1.5 px-1">
                          {pinned.map((it) => draw(it, "tile", pinned))}
                        </ul>
                      ))}
                    {sectioned
                      ? groupByKind(rest).map(({ kind, items }) => {
                          const few = FEW[kind] ?? SOME;
                          // A button for a single extra row would take its place.
                          const long = items.length > few + 1;
                          const limit =
                            !long || open.includes(kind) ? items.length : few;
                          const more = items.length - limit;
                          return (
                            <Section
                              key={kind}
                              label={KIND_LABEL[kind]}
                              count={items.length}
                              closed={prefs.closed.includes(kind)}
                              onToggle={() =>
                                setSidebarPrefs(({ closed }) => ({
                                  closed: closed.includes(kind)
                                    ? closed.filter((k) => k !== kind)
                                    : [...closed, kind],
                                }))
                              }
                            >
                              {list(items.slice(0, limit), items)}
                              {long && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpen(
                                      more > 0
                                        ? [...open, kind]
                                        : open.filter((k) => k !== kind),
                                    )
                                  }
                                  className={cn(
                                    "mt-0.5 h-8 rounded-full px-2 text-[0.8125rem] font-medium text-muted-foreground hover:text-foreground",
                                    FOCUS,
                                  )}
                                >
                                  {more > 0
                                    ? `Show ${more} more`
                                    : "Show fewer"}
                                </button>
                              )}
                            </Section>
                          );
                        })
                      : rest.length > 0 && list(rest)}
                    {pinned.length + rest.length === 0 && (
                      <Nothing
                        query={q}
                        filter={shownFilter}
                        onCreate={create}
                        creating={isCreating}
                      />
                    )}
                  </>
                )}
              </div>
            </ScrollArea>
          </div>
        )}
      </div>
      <Edge frame={frame} width={prefs.width} rail={rail} />
    </aside>
  );
});

// ------------------------------------------------------------------ items

/** row: cover and two lines. line: one line. cover: big. tile: pinned. rail: folded. */
type Look = "row" | "line" | "cover" | "tile" | "rail";

const COVER: Record<Look, { box: string; sizes: string }> = {
  row: { box: "size-11 rounded-lg", sizes: "44px" },
  line: { box: "size-7 rounded-md", sizes: "28px" },
  cover: { box: "aspect-square w-full rounded-xl", sizes: "180px" },
  tile: { box: "size-12 rounded-l-xl", sizes: "48px" },
  rail: { box: "size-12 rounded-xl", sizes: "48px" },
};

type MenuPoint = Parameters<ReturnType<typeof useContextMenu>["openMenu"]>[0];

function Item({
  item,
  look,
  active,
  current,
  isPlaying,
  pinned,
  dropping,
  mark,
  rowProps,
  onPlay,
  onSong,
  onMenu,
}: {
  item: LibraryItem;
  look: Look;
  active: boolean;
  /** The queue was started from here. */
  current: boolean;
  isPlaying: boolean;
  pinned: boolean;
  /** A song is in the air: this row is a place to drop it. */
  dropping: boolean;
  mark: "before" | "after" | null;
  rowProps: ReturnType<ReturnType<typeof useReorder>["rowProps"]>;
  onPlay: () => unknown;
  onSong: (song: { id: string; title: string }) => void;
  onMenu: (e: MenuPoint) => void;
}) {
  const [starting, setStarting] = useState(false);
  const [hovered, setHovered] = useState(false);
  const sideways = look === "tile" || look === "cover";
  const tall = look === "cover";
  const playing = current && isPlaying;
  const { box, sizes } = COVER[look];

  const start = async () => {
    setStarting(true);
    try {
      await onPlay();
    } finally {
      setStarting(false);
    }
  };

  const picture = (
    <span
      className={cn(
        "relative block shrink-0 overflow-hidden bg-foreground/10",
        box,
        item.round && look !== "tile" && "rounded-full",
        tall && "shadow-md shadow-black/30",
        // The letter that stands in for an artist's picture.
        item.round &&
          !tall &&
          (look === "line" ? "[&_span]:text-xs" : "[&_span]:text-base"),
      )}
    >
      {item.art(sizes, tall ? 384 : 128)}
      {look === "rail" && current && (
        <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-white">
          <Bars paused={!isPlaying} />
        </span>
      )}
    </span>
  );

  const title = (
    <span
      className={cn(
        "block",
        look === "tile"
          ? "line-clamp-2 text-[0.8125rem] font-semibold leading-tight"
          : "truncate text-[0.875rem] font-medium leading-snug",
        current && "text-primary",
      )}
    >
      {item.title}
    </span>
  );

  const link = (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      aria-label={look === "rail" ? item.title : undefined}
      draggable={false}
      className={cn(
        "flex min-w-0 items-center transition-colors duration-150",
        FOCUS,
        look === "row" && "gap-3 rounded-xl p-1.5 pr-9",
        look === "line" && "gap-2.5 rounded-lg px-1.5 py-1 pr-9",
        look === "cover" && "flex-col items-stretch rounded-2xl p-1.5",
        look === "tile" &&
          "h-12 gap-2.5 overflow-hidden rounded-xl bg-foreground/[0.07] pr-2 hover:bg-foreground/[0.13]",
        look === "rail" && "rounded-2xl p-1",
        look !== "tile" && "hover:bg-foreground/[0.07]",
        active &&
          "bg-foreground/[0.11] hover:bg-foreground/[0.14] [[data-look=tile]_&]:bg-foreground/[0.17]",
        hovered && "bg-primary/25 ring-2 ring-inset ring-primary",
      )}
    >
      {picture}
      {look !== "rail" && (
        <span className={cn("min-w-0 flex-1", tall && "mt-1.5 px-0.5")}>
          {title}
          {(look === "row" || tall) && (
            <span className="mt-0.5 flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
              {pinned && (
                <Pin
                  className="size-3 shrink-0 rotate-45 fill-primary text-primary"
                  aria-label="Pinned"
                />
              )}
              <span className="truncate">{item.subtitle}</span>
            </span>
          )}
        </span>
      )}
    </Link>
  );

  const playIcon = starting ? (
    <LoaderCircle className="animate-spin" />
  ) : playing ? (
    <Pause className="fill-current" />
  ) : (
    <Play className="fill-current" />
  );

  return (
    <li
      data-look={look}
      {...rowProps}
      draggable={!dropping}
      onContextMenu={onMenu}
      // A song let go here is added, however fast it got here; anything else
      // is a row changing places.
      onDragOver={(e) => {
        if (!carriesSong(e)) return rowProps.onDragOver(e);
        if (!item.takesSongs) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        setHovered(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null))
          setHovered(false);
      }}
      onDrop={(e) => {
        if (!carriesSong(e)) return rowProps.onDrop(e);
        e.preventDefault();
        setHovered(false);
        const song = droppedSong(e);
        if (song && item.takesSongs) onSong(song);
      }}
      className={cn(
        "group/item relative min-w-0",
        // A tile left over at the end takes the whole line.
        look === "tile" && "last:odd:col-span-2",
        (look === "row" || look === "line") &&
          "[contain-intrinsic-size:auto_3.5rem] [content-visibility:auto]",
      )}
    >
      {mark && (
        <span
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute z-10 rounded-full bg-primary",
            sideways ? "inset-y-1 w-0.5" : "inset-x-1.5 h-0.5",
            sideways
              ? mark === "before"
                ? "-left-0.5"
                : "-right-0.5"
              : mark === "before"
                ? "top-0"
                : "bottom-0",
          )}
        />
      )}
      {look === "rail" ? (
        <Tooltip>
          <TooltipTrigger asChild>{link}</TooltipTrigger>
          <TooltipContent side="right">
            <span className="block font-semibold">{item.title}</span>
            <span className="block text-muted-foreground">
              {item.subtitleText}
            </span>
          </TooltipContent>
        </Tooltip>
      ) : (
        link
      )}

      {item.playable && look !== "rail" && !dropping && (
        <button
          type="button"
          onClick={start}
          aria-label={`${playing ? "Pause" : "Play"} ${item.title}`}
          className={cn(
            "group/play absolute flex items-center justify-center text-white transition-[opacity,transform] duration-200 focus-visible:opacity-100",
            FOCUS,
            current || starting
              ? "opacity-100"
              : "opacity-0 group-hover/item:opacity-100",
            tall
              ? "aspect-square w-9 rounded-full bg-primary text-primary-foreground shadow-lg shadow-black/40 hover:scale-110 [&_svg]:size-4"
              : "bg-black/55 [&_svg]:size-[1.125rem]",
            look === "row" && "left-1.5 top-1.5 size-11 rounded-lg",
            look === "line" &&
              "left-1.5 top-1 size-7 rounded-md [&_svg]:size-3.5",
            look === "tile" && "left-0 top-0 size-12 rounded-l-xl",
            tall && "right-3 top-3",
            item.round && !tall && look !== "tile" && "rounded-full",
          )}
        >
          {playing && !starting ? (
            <>
              <span className="group-hover/item:hidden group-focus-visible/play:hidden">
                <Bars />
              </span>
              <span className="hidden group-hover/item:block group-focus-visible/play:block">
                {playIcon}
              </span>
            </>
          ) : (
            playIcon
          )}
        </button>
      )}

      {(look === "row" || look === "line") && !dropping && (
        <button
          type="button"
          aria-label={`Options for ${item.title}`}
          aria-haspopup="menu"
          onClick={(e) => {
            const at = e.currentTarget.getBoundingClientRect();
            onMenu({
              clientX: at.right,
              clientY: at.bottom + 4,
              preventDefault: () => e.preventDefault(),
              stopPropagation: () => e.stopPropagation(),
            });
          }}
          className={cn(
            "absolute right-1.5 top-1/2 flex size-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground opacity-0 transition-opacity hover:bg-foreground/10 hover:text-foreground focus-visible:opacity-100 group-hover/item:opacity-100",
            FOCUS,
          )}
        >
          <MoreHorizontal className="size-4" />
        </button>
      )}
    </li>
  );
}

const Bars = ({ paused = false }: { paused?: boolean }) => (
  <span className="eq-bars" data-paused={paused} aria-hidden="true">
    <span />
    <span />
    <span />
  </span>
);

/** Adds a dropped song to a playlist, or likes it. */
function useDropSong() {
  const add = useAddToPlaylist();
  const like = useLikeTrack();
  return async (item: LibraryItem, song: { id: string; title: string }) => {
    try {
      if (item.key === "special:liked") await like.mutateAsync(song.id);
      else
        await add.mutateAsync({
          playlistId: item.key.slice("playlist:".length),
          trackId: song.id,
        });
      toast.success(`Added ${song.title} to ${item.title}`);
    } catch (error) {
      toast.error(
        error instanceof Error && error.message
          ? error.message
          : `Couldn't add it to ${item.title}`,
      );
    }
  };
}

// ------------------------------------------------------------------ parts

function IconButton({
  label,
  side,
  className,
  children,
  ...props
}: React.ComponentProps<"button"> & {
  label: string;
  side?: "right";
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={label}
          {...props}
          className={cn(
            "springy flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground disabled:opacity-50 [&_svg]:size-[1.125rem]",
            FOCUS,
            className,
          )}
        >
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  );
}

/** One pill of icons; the chosen one opens up to show its name. */
function FilterBar({
  value,
  onChange,
}: {
  value: LibraryFilter;
  onChange: (value: LibraryFilter) => void;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: toggle buttons, not a form
    <div
      role="group"
      aria-label="Show"
      className="mx-3 mb-2 flex shrink-0 rounded-full bg-foreground/[0.07] p-1"
    >
      {FILTERS.map(({ id, label, Icon }) => {
        const on = id === value;
        return (
          <button
            key={id}
            type="button"
            aria-label={label}
            aria-pressed={on}
            title={on ? undefined : label}
            onClick={() => onChange(on ? "all" : id)}
            style={{ flexGrow: on ? 3.2 : 1 }}
            className={cn(
              "flex h-8 min-w-0 basis-0 cursor-pointer items-center justify-center gap-1.5 overflow-hidden rounded-full text-[0.8125rem] font-semibold transition-[flex-grow,background-color,color] duration-300 ease-out",
              FOCUS,
              on
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden="true" />
            {on && <span className="side-in truncate">{label}</span>}
          </button>
        );
      })}
    </div>
  );
}

function ViewMenu({
  sort,
  onSort,
  view,
}: {
  sort: LibrarySort;
  onSort: (sort: LibrarySort) => void;
  view: SidebarView;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Sort and view"
          title="Sort and view"
          className={cn(
            "springy flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground data-[state=open]:bg-foreground/10 data-[state=open]:text-foreground",
            FOCUS,
          )}
        >
          <SlidersHorizontal className="size-[1.125rem]" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56 rounded-xl p-1.5">
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          Sort by
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={sort}
          onValueChange={(v) => onSort(v as LibrarySort)}
        >
          {SORTS.map((s) => (
            <DropdownMenuRadioItem key={s.id} value={s.id}>
              {s.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          View as
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={view}
          onValueChange={(v) => setSidebarPrefs({ view: v as SidebarView })}
        >
          {VIEWS.map((v) => (
            <DropdownMenuRadioItem key={v.id} value={v.id}>
              {v.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={fold}>
          Fold sidebar
          <DropdownMenuShortcut>{shortcut()}</DropdownMenuShortcut>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Section({
  label,
  count,
  closed,
  onToggle,
  children,
}: {
  label: string;
  count: number;
  closed: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <section>
      <h2>
        <button
          type="button"
          aria-expanded={!closed}
          onClick={onToggle}
          className={cn(
            "group/head flex h-8 w-full items-center gap-1.5 rounded-lg px-2 text-left text-[0.8125rem] font-bold",
            FOCUS,
          )}
        >
          {label}
          <span className="font-medium tabular-nums text-muted-foreground">
            {count}
          </span>
          <ChevronDown
            aria-hidden="true"
            className={cn(
              "ml-auto size-4 text-muted-foreground transition-transform duration-300 group-hover/head:text-foreground",
              closed && "-rotate-90",
            )}
          />
        </button>
      </h2>
      <div
        inert={closed}
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-300 ease-out",
          closed ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr]",
        )}
      >
        <div className="min-h-0 overflow-hidden">{children}</div>
      </div>
    </section>
  );
}

function Nothing({
  query,
  filter,
  onCreate,
  creating,
}: {
  query: string;
  filter: LibraryFilter;
  onCreate: () => void;
  creating: boolean;
}) {
  const hint = query
    ? {
        title: `Nothing matches "${query}"`,
        text: "Try another word, or close the search.",
      }
    : EMPTY_HINT[filter === "all" ? "playlists" : filter];
  return (
    <div className="mx-1 rounded-2xl bg-foreground/[0.07] p-4">
      <p className="break-words text-sm font-semibold">{hint.title}</p>
      <p className="mt-1 text-[0.8125rem] text-muted-foreground">{hint.text}</p>
      {!query && (filter === "playlists" || filter === "all") && (
        <button
          type="button"
          onClick={onCreate}
          disabled={creating}
          className="springy mt-3 h-9 rounded-full bg-foreground px-4 text-sm font-semibold text-background outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          Create playlist
        </button>
      )}
    </div>
  );
}

const Waiting = () => (
  <div aria-hidden="true" className="animate-pulse space-y-2 px-1">
    {["a", "b", "c", "d", "e", "f"].map((k) => (
      <div key={k} className="flex items-center gap-3">
        <div className="size-11 rounded-lg bg-foreground/[0.08]" />
        <div className="h-3 w-1/2 rounded-full bg-foreground/[0.08]" />
      </div>
    ))}
  </div>
);

/** The edge you drag. Arrow keys work too, and a double click resets it. */
function Edge({
  frame,
  width,
  rail,
}: {
  frame: React.RefObject<HTMLElement | null>;
  width: number;
  rail: boolean;
}) {
  // The width under the pointer; written straight to the frame, so dragging
  // doesn't draw the list again on every move.
  const live = useRef<number | null>(null);

  const drag = (e: React.PointerEvent) => {
    const box = frame.current;
    if (live.current === null || !box) return;
    const rem = Number.parseFloat(
      getComputedStyle(document.documentElement).fontSize,
    );
    const wanted = (e.clientX - box.getBoundingClientRect().left) / rem;
    const folded = wanted < SIDEBAR_FOLD_AT;
    setSidebarPrefs((now) =>
      now.collapsed === folded ? now : { collapsed: folded },
    );
    if (folded) return;
    live.current = clampWidth(wanted);
    box.style.width = `${live.current}rem`;
  };
  const stop = () => {
    if (live.current === null) return;
    const to = live.current;
    live.current = null;
    frame.current?.removeAttribute("data-dragging");
    setSidebarPrefs({ width: to });
  };

  return (
    // biome-ignore lint/a11y/useSemanticElements: a splitter you can drag, not a rule
    <div
      role="separator"
      aria-label="Resize Your Library"
      aria-orientation="vertical"
      aria-valuemin={SIDEBAR_MIN}
      aria-valuemax={SIDEBAR_MAX}
      aria-valuenow={rail ? SIDEBAR_MIN : width}
      aria-valuetext={rail ? "Folded" : undefined}
      tabIndex={0}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        live.current = width;
        frame.current?.setAttribute("data-dragging", "");
      }}
      onPointerMove={drag}
      onPointerUp={stop}
      onPointerCancel={stop}
      onDoubleClick={() =>
        setSidebarPrefs({ width: DEFAULT_SIDEBAR.width, collapsed: false })
      }
      onKeyDown={(e) => {
        const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!dir) return;
        e.preventDefault();
        if (rail) setSidebarPrefs({ collapsed: dir < 0 });
        else if (dir < 0 && width <= SIDEBAR_MIN)
          setSidebarPrefs({ collapsed: true });
        else setSidebarPrefs({ width: clampWidth(width + dir) });
      }}
      className="group/edge absolute inset-y-0 -right-2 z-10 flex w-2 cursor-col-resize touch-none items-center justify-center outline-none"
    >
      <span className="h-12 w-1 rounded-full bg-foreground/50 opacity-0 transition-opacity duration-200 group-hover/edge:opacity-100 group-focus-visible/edge:bg-primary group-focus-visible/edge:opacity-100" />
    </div>
  );
}
