"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { MenuSurface, tidy } from "./menu-surface";
import {
  linkMenu,
  pageMenu,
  useAlbumMenu,
  useArtistMenu,
  useEpisodeMenu,
  useMixMenu,
  usePlaylistMenu,
  usePodcastMenu,
  useTrackMenu,
} from "./menus";
import type { MenuEntry, MenuExtras, MenuTarget } from "./types";

interface OpenState {
  x: number;
  y: number;
  target: MenuTarget;
  extras?: MenuExtras;
  /** Remounts the menu for each right-click, even on the same target. */
  key: number;
}

type PointerLike = {
  clientX: number;
  clientY: number;
  preventDefault: () => void;
  stopPropagation?: () => void;
};

interface ContextMenuApi {
  /** Open the menu for `target` at the pointer (use in onContextMenu). */
  openMenu: (e: PointerLike, target: MenuTarget, extras?: MenuExtras) => void;
  closeMenu: () => void;
}

const ContextMenuContext = createContext<ContextMenuApi | null>(null);

/** No-op outside the provider (e.g. embeds), so components stay reusable. */
export function useContextMenu(): ContextMenuApi {
  return (
    useContext(ContextMenuContext) ?? {
      openMenu: () => {},
      closeMenu: () => {},
    }
  );
}

const ID = "([\\w-]{1,64})";
const ROUTES: [RegExp, (id: string) => MenuTarget][] = [
  [new RegExp(`^/tracks/${ID}/?$`), (id) => ({ kind: "track", id })],
  [new RegExp(`^/albums/${ID}/?$`), (id) => ({ kind: "album", id })],
  [new RegExp(`^/artists/${ID}/?$`), (id) => ({ kind: "artist", id })],
  [new RegExp(`^/playlists/${ID}/?$`), (id) => ({ kind: "playlist", id })],
  [new RegExp(`^/daily-mixes/${ID}/?$`), (id) => ({ kind: "mix", id })],
  [new RegExp(`^/podcasts/${ID}/?$`), (id) => ({ kind: "podcast", id })],
];

/** What a link points at, so any card or link gets the right menu. */
export function targetFromHref(href: string): MenuTarget {
  try {
    const url = new URL(href, window.location.href);
    if (url.origin === window.location.origin) {
      for (const [re, make] of ROUTES) {
        const m = url.pathname.match(re);
        if (m) return make(m[1]);
      }
    }
  } catch {
    // Unparseable href: treat it as a plain link below.
  }
  return { kind: "link", href };
}

/** Places where the browser's own menu is more useful than ours. */
const NATIVE =
  'input, textarea, select, [contenteditable=""], [contenteditable="true"], [data-native-contextmenu], video, iframe';

export function ContextMenuProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState<OpenState | null>(null);
  const pathname = usePathname();

  const closeMenu = useCallback(() => setOpen(null), []);

  const openMenu = useCallback<ContextMenuApi["openMenu"]>(
    (e, target, extras) => {
      e.preventDefault();
      e.stopPropagation?.();
      setOpen({ x: e.clientX, y: e.clientY, target, extras, key: Date.now() });
    },
    [],
  );

  // Navigating away closes it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: run on route change
  useEffect(() => {
    setOpen(null);
  }, [pathname]);

  // Every right-click in the app gets our menu. Components that know more
  // (a track row, a recently played card) call openMenu themselves, which
  // prevents the default, so this only handles the rest. Shift+right-click
  // still opens the browser's menu (e.g. for Inspect).
  useEffect(() => {
    const onContextMenu = (e: MouseEvent) => {
      if (e.defaultPrevented || e.shiftKey) return;
      const el = e.target instanceof Element ? e.target : null;
      if (!el) return;
      if (el.closest("[data-ctx-menu]")) {
        e.preventDefault();
        return;
      }
      if (el.closest(NATIVE)) return;
      e.preventDefault();
      const selection = window.getSelection()?.toString().trim();
      const link = el.closest("a[href]")?.getAttribute("href");
      const target: MenuTarget = selection
        ? { kind: "page", selection }
        : link && !link.startsWith("#")
          ? targetFromHref(link)
          : { kind: "page" };
      setOpen({ x: e.clientX, y: e.clientY, target, key: Date.now() });
    };
    document.addEventListener("contextmenu", onContextMenu);
    return () => document.removeEventListener("contextmenu", onContextMenu);
  }, []);

  // Close on any press outside, scrolling, resizing or leaving the window.
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) =>
      !(e.target instanceof Element && e.target.closest("[data-ctx-menu]"));
    const onPointerDown = (e: PointerEvent) => {
      if (outside(e)) setOpen(null);
    };
    const onScroll = (e: Event) => {
      if (outside(e)) setOpen(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
    };
    const close = () => setOpen(null);
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", close);
    window.addEventListener("blur", close);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", close);
      window.removeEventListener("blur", close);
    };
  }, [open]);

  const api = useMemo(() => ({ openMenu, closeMenu }), [openMenu, closeMenu]);

  return (
    <ContextMenuContext.Provider value={api}>
      {children}
      {open &&
        createPortal(
          <TargetMenu key={open.key} state={open} onClose={closeMenu} />,
          document.body,
        )}
    </ContextMenuContext.Provider>
  );
}

interface TargetMenuProps {
  state: OpenState;
  onClose: () => void;
}

function TargetMenu({ state, onClose }: TargetMenuProps) {
  const { target } = state;
  switch (target.kind) {
    case "track":
      return <TrackMenu state={state} target={target} onClose={onClose} />;
    case "album":
      return <AlbumMenu state={state} id={target.id} onClose={onClose} />;
    case "artist":
      return <ArtistMenu state={state} id={target.id} onClose={onClose} />;
    case "playlist":
      return <PlaylistMenu state={state} id={target.id} onClose={onClose} />;
    case "mix":
      return <MixMenu state={state} id={target.id} onClose={onClose} />;
    case "podcast":
      return <PodcastMenu state={state} id={target.id} onClose={onClose} />;
    case "episode":
      return (
        <EpisodeMenu state={state} episode={target.episode} onClose={onClose} />
      );
    case "link":
      return <LinkMenu state={state} href={target.href} onClose={onClose} />;
    default:
      return (
        <PageMenu
          state={state}
          selection={target.selection}
          onClose={onClose}
        />
      );
  }
}

function Surface({
  state,
  entries,
  label,
  onClose,
}: {
  state: OpenState;
  entries: MenuEntry[];
  label: string;
  onClose: () => void;
}) {
  const anchor = useMemo(
    () => ({ x: state.x, y: state.y }),
    [state.x, state.y],
  );
  return (
    <MenuSurface
      entries={tidy(entries)}
      anchor={anchor}
      label={label}
      onClose={onClose}
    />
  );
}

type WithId = { state: OpenState; id: string; onClose: () => void };

function TrackMenu({
  state,
  target,
  onClose,
}: {
  state: OpenState;
  target: Extract<MenuTarget, { kind: "track" }>;
  onClose: () => void;
}) {
  const entries = useTrackMenu(target, state.extras);
  return (
    <Surface
      state={state}
      entries={entries}
      label="Song options"
      onClose={onClose}
    />
  );
}

function AlbumMenu({ state, id, onClose }: WithId) {
  const entries = useAlbumMenu(id, state.extras);
  return (
    <Surface
      state={state}
      entries={entries}
      label="Album options"
      onClose={onClose}
    />
  );
}

function ArtistMenu({ state, id, onClose }: WithId) {
  const entries = useArtistMenu(id, state.extras);
  return (
    <Surface
      state={state}
      entries={entries}
      label="Artist options"
      onClose={onClose}
    />
  );
}

function PlaylistMenu({ state, id, onClose }: WithId) {
  const entries = usePlaylistMenu(id, state.extras);
  return (
    <Surface
      state={state}
      entries={entries}
      label="Playlist options"
      onClose={onClose}
    />
  );
}

function MixMenu({ state, id, onClose }: WithId) {
  const entries = useMixMenu(id, state.extras);
  return (
    <Surface
      state={state}
      entries={entries}
      label="Mix options"
      onClose={onClose}
    />
  );
}

function PodcastMenu({ state, id, onClose }: WithId) {
  const entries = usePodcastMenu(id, state.extras);
  return (
    <Surface
      state={state}
      entries={entries}
      label="Show options"
      onClose={onClose}
    />
  );
}

function EpisodeMenu({
  state,
  episode,
  onClose,
}: {
  state: OpenState;
  episode: Extract<MenuTarget, { kind: "episode" }>["episode"];
  onClose: () => void;
}) {
  const entries = useEpisodeMenu(episode, state.extras);
  return (
    <Surface
      state={state}
      entries={entries}
      label="Episode options"
      onClose={onClose}
    />
  );
}

function LinkMenu({
  state,
  href,
  onClose,
}: {
  state: OpenState;
  href: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const entries = useMemo(
    () => linkMenu(href, router, state.extras),
    [href, router, state.extras],
  );
  return (
    <Surface
      state={state}
      entries={entries}
      label="Link options"
      onClose={onClose}
    />
  );
}

function PageMenu({
  state,
  selection,
  onClose,
}: {
  state: OpenState;
  selection?: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const entries = useMemo(
    () => pageMenu(router, selection),
    [router, selection],
  );
  return (
    <Surface
      state={state}
      entries={entries}
      label="Page options"
      onClose={onClose}
    />
  );
}
