import type { LibraryLayout } from "@/lib/settings-defaults";

/** How Your Library is put in order. Pure, so tests can check it. */

export type ItemKind =
  | "playlists"
  | "mixes"
  | "albums"
  | "artists"
  | "podcasts";

/** Sections, top to bottom. */
export const KIND_ORDER: ItemKind[] = [
  "playlists",
  "mixes",
  "albums",
  "artists",
  "podcasts",
];

export interface ArrangeItem {
  /** "playlist:<id>", "album:<id>", "special:liked"… */
  key: string;
  kind: ItemKind;
  title: string;
  /** Sort key for "Creator". */
  creator: string;
  /** When it was added, for "Recent" until it has been played. */
  addedAt?: number;
}

export type DropPosition = "before" | "after";

/** Move `key` next to `target` within `list`; `key` may be new to it. */
export function moveKey(
  list: string[],
  key: string,
  target: string,
  pos: DropPosition,
): string[] {
  const without = list.filter((k) => k !== key);
  const at = without.indexOf(target);
  if (at < 0) return list;
  without.splice(pos === "before" ? at : at + 1, 0, key);
  return without;
}

const compareText = (a: string, b: string) =>
  a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });

/**
 * Pinned items first (in pin order), then the rest by the chosen sort. `items`
 * come in their natural order, which breaks ties.
 */
export function arrangeLibrary<T extends ArrangeItem>(
  items: T[],
  layout: LibraryLayout,
  /** When each was last played, by key. */
  played: Record<string, number> = {},
): { pinned: T[]; rest: T[] } {
  const byKey = new Map(items.map((it) => [it.key, it]));
  const pinned = layout.pinned.flatMap((k) => byKey.get(k) ?? []);
  const pinnedKeys = new Set(pinned.map((it) => it.key));
  const rest = items.filter((it) => !pinnedKeys.has(it.key));

  switch (layout.sort) {
    case "alphabetical":
      rest.sort((a, b) => compareText(a.title, b.title));
      break;
    case "creator":
      rest.sort(
        (a, b) =>
          // No creator goes last.
          Number(!a.creator) - Number(!b.creator) ||
          compareText(a.creator, b.creator) ||
          compareText(a.title, b.title),
      );
      break;
    case "recent": {
      const at = (it: T) => Math.max(played[it.key] ?? 0, it.addedAt ?? 0);
      rest.sort((a, b) => at(b) - at(a));
      break;
    }
    case "custom": {
      // Anything new since the order was saved goes on top.
      const position = new Map(layout.order.map((k, i) => [k, i]));
      const at = (it: T) => position.get(it.key) ?? -1;
      rest.sort((a, b) => at(a) - at(b));
      break;
    }
    default:
      rest.sort(
        (a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind),
      );
  }
  return { pinned, rest };
}

/**
 * What to save when `key` is dropped next to `target`: a new pin order, or a
 * custom order for the rest. Crossing between the two pins or unpins it.
 *
 * Keys that aren't on screen (still loading, or past what was fetched) are
 * kept, so a pin is never lost to a slow connection.
 */
export function planMove(
  layout: LibraryLayout,
  /** Unpinned keys as shown now. */
  shown: string[],
  key: string,
  target: string,
  pos: DropPosition,
): Partial<LibraryLayout> {
  if (key === target) return {};
  if (layout.pinned.includes(target)) {
    return { pinned: moveKey(layout.pinned, key, target, pos) };
  }
  const known = new Set([...shown, key]);
  const order = [
    ...moveKey(shown, key, target, pos),
    ...layout.order.filter((k) => !known.has(k)),
  ];
  return layout.pinned.includes(key)
    ? { pinned: layout.pinned.filter((k) => k !== key), order, sort: "custom" }
    : { order, sort: "custom" };
}

/** Consecutive sections for the "by type" view; empty kinds are left out. */
export function groupByKind<T extends ArrangeItem>(
  items: T[],
): { kind: ItemKind; items: T[] }[] {
  return KIND_ORDER.map((kind) => ({
    kind,
    items: items.filter((it) => it.kind === kind),
  })).filter((group) => group.items.length > 0);
}
