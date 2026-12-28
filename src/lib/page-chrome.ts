import { useEffect, useSyncExternalStore } from "react";
import type { MenuTarget } from "@/components/context-menu/types";
import type { ArtPalette } from "@/lib/art-palette";

/** What the page on screen asks of the controls floating over it. */
interface PageChrome {
  /** Colours to match; null keeps the plain theme. */
  palette: ArtPalette | null;
  /** What the "more" button is about; null hides it. */
  menu: MenuTarget | null;
  /** Full colour at the top only, nearly black below. */
  ambient: boolean;
}

const NONE: PageChrome = { palette: null, menu: null, ambient: false };
let current = NONE;
let owner: object | null = null;
const listeners = new Set<() => void>();

function set(next: PageChrome) {
  current = next;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const usePageChrome = () =>
  useSyncExternalStore(
    subscribe,
    () => current,
    () => NONE,
  );

/**
 * Dresses the floating controls for as long as the calling page is mounted.
 * The next page can mount before the last one leaves, so a page only clears
 * what it set itself.
 */
export function useClaimChrome(
  palette: ArtPalette | null,
  menu: MenuTarget | null,
  ambient = false,
) {
  const kind = menu?.kind;
  const id = menu && "id" in menu ? menu.id : undefined;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `menu` is a new object every render; its kind and id say when it changed
  useEffect(() => {
    const me = {};
    owner = me;
    set({ palette, menu, ambient });
    return () => {
      if (owner !== me) return;
      owner = null;
      set(NONE);
    };
  }, [palette, kind, id, ambient]);
}
