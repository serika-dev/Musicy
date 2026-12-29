"use client";

import { useSyncExternalStore } from "react";
import { type ItemKind, KIND_ORDER } from "@/lib/library-items";

/**
 * How the desktop sidebar looks. Kept per device in localStorage, like the
 * interface size: a laptop and a big screen want different widths.
 */
export type SidebarView = "list" | "compact" | "grid";

export interface SidebarPrefs {
  /** Width in rem, so it follows the interface size. */
  width: number;
  /** Folded to a strip of covers. */
  collapsed: boolean;
  view: SidebarView;
  /** Sections folded shut. */
  closed: ItemKind[];
}

const KEY = "musicy:sidebar";
export const SIDEBAR_MIN = 17;
export const SIDEBAR_MAX = 28;
export const SIDEBAR_RAIL = 4.75;
/** Dragged narrower than this, it folds. */
export const SIDEBAR_FOLD_AT = 12;

export const DEFAULT_SIDEBAR: SidebarPrefs = {
  width: 19.5,
  collapsed: false,
  view: "list",
  closed: [],
};

const VIEWS: SidebarView[] = ["list", "compact", "grid"];

export const clampWidth = (rem: number) =>
  Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, Math.round(rem * 100) / 100));

/** Whatever was stored, as something usable. */
export function parseSidebarPrefs(raw: string | null): SidebarPrefs {
  let stored: Partial<SidebarPrefs> | null = null;
  try {
    stored = raw ? JSON.parse(raw) : null;
  } catch {}
  if (!stored || typeof stored !== "object") return DEFAULT_SIDEBAR;
  return {
    width: Number.isFinite(stored.width)
      ? clampWidth(stored.width as number)
      : DEFAULT_SIDEBAR.width,
    collapsed: stored.collapsed === true,
    view: VIEWS.includes(stored.view as SidebarView)
      ? (stored.view as SidebarView)
      : DEFAULT_SIDEBAR.view,
    closed: Array.isArray(stored.closed)
      ? KIND_ORDER.filter((k) => stored.closed?.includes(k))
      : [],
  };
}

let current: SidebarPrefs | null = null;
const listeners = new Set<() => void>();

function read(): SidebarPrefs {
  if (!current) {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(KEY);
    } catch {}
    current = parseSidebarPrefs(raw);
  }
  return current;
}

export function setSidebarPrefs(
  patch: Partial<SidebarPrefs> | ((now: SidebarPrefs) => Partial<SidebarPrefs>),
) {
  const now = read();
  const next = {
    ...now,
    ...(typeof patch === "function" ? patch(now) : patch),
  };
  if (
    (Object.keys(next) as (keyof SidebarPrefs)[]).every(
      (k) => next[k] === now[k],
    )
  )
    return;
  current = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Private mode etc.: still applies for this page view.
  }
  for (const tell of listeners) tell();
}

function subscribe(onChange: () => void) {
  // Another tab changed it.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    current = null;
    onChange();
  };
  listeners.add(onChange);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onStorage);
  };
}

export const useSidebarPrefs = () =>
  useSyncExternalStore(subscribe, read, () => DEFAULT_SIDEBAR);
