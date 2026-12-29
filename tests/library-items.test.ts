import { describe, expect, test } from "bun:test";
import {
  type ArrangeItem,
  arrangeLibrary,
  groupByKind,
  planMove,
} from "@/lib/library-items";
import {
  DEFAULT_LIBRARY_LAYOUT,
  type LibraryLayout,
  sanitizeLibraryLayout,
} from "@/lib/settings-defaults";
import { DEFAULT_SIDEBAR, parseSidebarPrefs } from "@/lib/sidebar-prefs";

const item = (
  key: string,
  kind: ArrangeItem["kind"],
  title: string,
  more: Partial<ArrangeItem> = {},
): ArrangeItem => ({ key, kind, title, creator: "", ...more });
const items = [
  item("playlist:a", "playlists", "Night", { addedAt: 10 }),
  item("album:b", "albums", "Echo", { creator: "Zed", addedAt: 30 }),
  item("artist:c", "artists", "aki", { creator: "aki", addedAt: 20 }),
  item("mix:d", "mixes", "Mix 1"),
];
const layout = (patch: Partial<LibraryLayout> = {}): LibraryLayout => ({
  sort: "type",
  pinned: [],
  order: [],
  ...patch,
});
const keys = (list: ArrangeItem[]) => list.map((it) => it.key.at(-1)).join("");
const rest = (l: LibraryLayout, played?: Record<string, number>) =>
  keys(arrangeLibrary(items, l, played).rest);

describe("Your Library's order", () => {
  test("each sort", () => {
    expect(rest(layout())).toBe("adbc");
    expect(rest(layout({ sort: "alphabetical" }))).toBe("cbda");
    expect(rest(layout({ sort: "creator" }))).toBe("cbda");
    expect(
      rest(
        layout({ sort: "custom", order: ["mix:d", "playlist:a", "album:b"] }),
      ),
    ).toBe("cdab");
  });

  test("recent goes by the last play, or by when it was added", () => {
    expect(rest(layout({ sort: "recent" }))).toBe("bcad");
    expect(
      rest(layout({ sort: "recent" }), { "mix:d": 99, "playlist:a": 25 }),
    ).toBe("dbac");
  });

  test("pins come first in their own order", () => {
    const { pinned, rest } = arrangeLibrary(
      items,
      layout({ pinned: ["mix:d", "gone:x", "playlist:a"] }),
    );
    expect([keys(pinned), keys(rest)]).toEqual(["da", "bc"]);
  });

  test("empty sections are left out", () => {
    expect(groupByKind(items.slice(0, 2)).map((g) => g.kind)).toEqual([
      "playlists",
      "albums",
    ]);
  });
});

describe("dropping a row", () => {
  const shown = ["playlist:a", "album:b", "artist:c"];

  test("among the rest makes a custom order", () => {
    expect(
      planMove(layout(), shown, "artist:c", "playlist:a", "before"),
    ).toEqual({ sort: "custom", order: ["artist:c", "playlist:a", "album:b"] });
  });

  test("next to a pin pins it, and away from them unpins it", () => {
    const l = layout({ pinned: ["mix:d"] });
    expect(planMove(l, shown, "album:b", "mix:d", "after")).toEqual({
      pinned: ["mix:d", "album:b"],
    });
    expect(planMove(l, shown, "mix:d", "album:b", "before")).toEqual({
      pinned: [],
      sort: "custom",
      order: ["playlist:a", "mix:d", "album:b", "artist:c"],
    });
  });

  test("never forgets what hasn't loaded yet", () => {
    const l = layout({
      pinned: ["album:later", "mix:d"],
      order: ["album:slow", "album:b"],
    });
    expect(planMove(l, shown, "album:b", "mix:d", "before").pinned).toEqual([
      "album:later",
      "album:b",
      "mix:d",
    ]);
    expect(planMove(l, shown, "album:b", "playlist:a", "before").order).toEqual(
      ["album:b", "playlist:a", "artist:c", "album:slow"],
    );
  });
});

test("the new sort is kept by the settings API", () => {
  expect(
    sanitizeLibraryLayout({ ...DEFAULT_LIBRARY_LAYOUT, sort: "recent" }).sort,
  ).toBe("recent");
  expect(sanitizeLibraryLayout({ sort: "nonsense" }).sort).toBe("type");
});

test("stored sidebar settings are made usable", () => {
  expect(parseSidebarPrefs(null)).toEqual(DEFAULT_SIDEBAR);
  expect(parseSidebarPrefs("{oops")).toEqual(DEFAULT_SIDEBAR);
  expect(parseSidebarPrefs("null")).toEqual(DEFAULT_SIDEBAR);
  expect(
    parseSidebarPrefs(
      '{"width":900,"collapsed":1,"view":"x","closed":["albums","y"]}',
    ),
  ).toEqual({ width: 28, collapsed: false, view: "list", closed: ["albums"] });
});
