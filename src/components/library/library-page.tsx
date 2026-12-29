"use client";

import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  LayoutGrid,
  List,
  MoreHorizontal,
  Pin,
  PinOff,
  Plus,
  Volume2,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  targetFromHref,
  useContextMenu,
} from "@/components/context-menu/context-menu-provider";
import { Chips } from "@/components/shared/chips";
import { SearchField } from "@/components/shared/search-field";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMusicPlayer } from "@/contexts/music-player-context";
import {
  EMPTY_HINT,
  isPlayingFrom,
  type LibraryFilter,
  type LibraryItem,
  matchesQuery,
  SORTS,
  useLibrary,
  useReorder,
} from "@/hooks/useLibrary";
import { useNewPlaylist } from "@/hooks/usePlaylist";
import type { DropPosition, ItemKind } from "@/lib/library-items";
import type { LibrarySort } from "@/lib/settings-defaults";
import { cn } from "@/lib/utils";

const VIEW_KEY = "musicy:library-view";

const FILTERS: { id: ItemKind; label: string }[] = [
  { id: "playlists", label: "Playlists" },
  { id: "albums", label: "Albums" },
  { id: "podcasts", label: "Podcasts" },
  { id: "artists", label: "Artists" },
  { id: "mixes", label: "Mixes" },
];

interface LibraryRowProps {
  item: LibraryItem;
  layout: "list" | "grid";
  active: boolean;
  pinned: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onTogglePin: () => void;
  onMove: (dir: -1 | 1) => void;
  playing: boolean;
  dropIndicator: DropPosition | null;
  rowProps: ReturnType<ReturnType<typeof useReorder>["rowProps"]>;
}

function LibraryRow({
  item,
  layout,
  active,
  pinned,
  canMoveUp,
  canMoveDown,
  onTogglePin,
  onMove,
  playing,
  dropIndicator,
  rowProps,
}: LibraryRowProps) {
  const { openMenu } = useContextMenu();
  const grid = layout === "grid";
  const showMenu = (e: {
    clientX: number;
    clientY: number;
    preventDefault: () => void;
    stopPropagation: () => void;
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
    });

  const optionsButton = (
    <button
      type="button"
      aria-label={`Options for ${item.title}`}
      aria-haspopup="menu"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        showMenu({
          clientX: r.right,
          clientY: r.bottom + 4,
          preventDefault: () => e.preventDefault(),
          stopPropagation: () => e.stopPropagation(),
        });
      }}
      className={cn(
        "absolute flex items-center justify-center rounded-full text-muted-foreground opacity-0 transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover/row:opacity-100",
        grid
          ? "right-4 top-4 bg-black/60 text-white backdrop-blur-sm hover:bg-black/80"
          : "right-2 top-1/2 -translate-y-1/2 hover:bg-accent",
        "size-11 pointer-coarse:opacity-100",
        grid ? "right-3 top-3 md:right-4 md:top-4" : "right-0",
      )}
    >
      <MoreHorizontal className="h-4 w-4" />
    </button>
  );

  const pinBadge = pinned && (
    <Pin
      className="h-3 w-3 shrink-0 rotate-45 fill-primary text-primary"
      aria-label="Pinned"
    />
  );

  return (
    <li className="group/row relative" {...rowProps} onContextMenu={showMenu}>
      {dropIndicator && (
        <div
          aria-hidden
          className={cn(
            "pointer-events-none absolute z-10 rounded-full bg-primary",
            grid
              ? cn(
                  "inset-y-2 w-0.5",
                  dropIndicator === "before" ? "-left-1.5" : "-right-1.5",
                )
              : cn(
                  "inset-x-2 h-0.5",
                  dropIndicator === "before" ? "-top-px" : "-bottom-px",
                ),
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
            )}
          >
            {item.art("(max-width: 640px) 45vw, 200px", 384)}
          </div>
          <p
            className={cn(
              "mt-2.5 truncate text-[0.9375rem] font-semibold",
              playing ? "text-primary" : "text-foreground",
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
            "pr-12",
            active ? "bg-accent" : "hover:bg-foreground/[0.07]",
          )}
        >
          <div
            className={cn(
              "relative shrink-0 overflow-hidden",
              "size-16",
              item.round ? "rounded-full" : "rounded-xl",
            )}
          >
            {item.art("64px")}
          </div>
          <div className="min-w-0 flex-1">
            <p
              className={cn(
                "truncate leading-tight",
                "text-[1.0625rem] font-semibold",
                playing ? "text-primary" : "text-foreground",
              )}
            >
              {item.title}
            </p>
            <p className="mt-1 flex min-w-0 items-center gap-1 truncate text-[0.8125rem] text-muted-foreground">
              {pinBadge}
              <span className="truncate">{item.subtitle}</span>
            </p>
          </div>
          {playing && (
            <Volume2
              className="h-4 w-4 shrink-0 text-primary"
              aria-label="Now playing"
            />
          )}
        </Link>
      )}
      {optionsButton}
    </li>
  );
}

/** Your Library as a full page: search, sort, and a list or grid. */
export function LibraryPage() {
  const pathname = usePathname();
  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"list" | "grid">("list");
  // Remembered per browser; phones start on the list.
  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(VIEW_KEY);
    } catch {}
    if (saved === "list" || saved === "grid") setView(saved);
    else if (window.matchMedia("(min-width: 768px)").matches) setView("grid");
  }, []);
  const chooseView = (v: "list" | "grid") => {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {}
  };
  const { create, isCreating } = useNewPlaylist();
  const { playbackContext, currentTrack } = useMusicPlayer();
  const from = {
    type: currentTrack ? playbackContext?.type : null,
    id: playbackContext?.id,
    name: playbackContext?.name,
  };
  const library = useLibrary(from);
  const { mark, rowProps } = useReorder(library.move);

  const q = query.trim();
  const visible = (it: LibraryItem) =>
    matchesQuery(it, q) &&
    (filter === "all"
      ? !it.quiet || library.isPinned(it.key)
      : it.kind === filter);
  const pinned = library.pinned.filter(visible);
  const rest = library.rest.filter(visible);
  const grid = view === "grid";

  const renderRow = (
    item: LibraryItem,
    index: number,
    group: LibraryItem[],
  ) => (
    <LibraryRow
      key={item.key}
      item={item}
      layout={view}
      active={pathname === item.href}
      playing={isPlayingFrom(item, from)}
      pinned={library.isPinned(item.key)}
      canMoveUp={index > 0}
      canMoveDown={index < group.length - 1}
      onTogglePin={() => library.togglePin(item.key)}
      onMove={(dir) =>
        library.move(
          item.key,
          group[index + dir].key,
          dir === -1 ? "before" : "after",
        )
      }
      dropIndicator={mark(item.key)}
      rowProps={rowProps(item.key, grid ? "x" : "y")}
    />
  );

  const sortLabel = SORTS.find((s) => s.id === library.sort)?.label ?? "Type";
  const sortMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Sort library: ${sortLabel}`}
          className="flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          {sortLabel}
          <ArrowUpDown className="h-3.5 w-3.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          Sort by
        </DropdownMenuLabel>
        <DropdownMenuRadioGroup
          value={library.sort}
          onValueChange={(v) => library.setSort(v as LibrarySort)}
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
  );

  const hint = q
    ? {
        title: `Nothing in Your Library matches "${q}"`,
        text: "Try another word, or clear the search.",
      }
    : filter !== "all" && EMPTY_HINT[filter];

  return (
    <div className={"space-y-5 pb-6 lg:space-y-6"}>
      <div className="flex items-end justify-between gap-3 pt-2 lg:pt-8">
        <h1 className="text-[2.125rem] font-black leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
          Your Library
        </h1>
        <Button
          onClick={create}
          disabled={isCreating}
          className="h-12 shrink-0 gap-1.5 rounded-full px-5 font-semibold max-sm:w-12 max-sm:px-0"
        >
          <Plus className="!size-5" />
          <span className="max-sm:sr-only">Create playlist</span>
        </Button>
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
      <div className="-mx-2 md:-mx-3">
        <ul
          aria-label="Your Library"
          className={
            grid
              ? "grid grid-cols-2 gap-x-2 gap-y-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6"
              : "space-y-0.5"
          }
        >
          {pinned.map(renderRow)}
          {pinned.length > 0 && rest.length > 0 && (
            <li
              aria-hidden
              className={cn(
                "h-px bg-border/60",
                grid ? "col-span-full mx-2 my-2" : "mx-2 my-1",
              )}
            />
          )}
          {rest.map(renderRow)}
        </ul>
      </div>
      {pinned.length + rest.length === 0 && hint && !library.loading && (
        <div className="mt-2 max-w-md rounded-2xl bg-foreground/[0.07] p-4">
          <p className="text-sm font-semibold">{hint.title}</p>
          <p className="mt-1 text-[0.8125rem] text-muted-foreground">
            {hint.text}
          </p>
          {!q && filter === "playlists" && (
            <Button
              size="sm"
              onClick={create}
              disabled={isCreating}
              className="mt-3 rounded-full bg-foreground px-4 font-semibold text-background hover:bg-foreground/90"
            >
              Create playlist
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
