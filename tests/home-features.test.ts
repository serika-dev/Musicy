import { expect, test } from "bun:test";
import type { FeedAlbum } from "../src/hooks/useUserFeed";
import { pickFeatures } from "../src/lib/home-features";

const album = (id: string, artist: string, over: Partial<FeedAlbum> = {}) =>
  ({
    id,
    title: id,
    coverImageUrl: "cover.jpg",
    albumType: "ALBUM",
    artist: { id: artist, name: artist, verified: false },
    _count: { tracks: 3 },
    ...over,
  }) as FeedAlbum;
const ids = (f: ReturnType<typeof pickFeatures>) => f.map((x) => x.album.id);

test("one record per artist, followed ones first and at most three", () => {
  const followed = ["a", "a", "b", "c", "d"].map((x, i) => album(`f${i}`, x));
  const newest = ["a", "e", "e", "f", "g"].map((x, i) => album(`n${i}`, x));
  expect(ids(pickFeatures(followed, newest))).toEqual([
    "f0",
    "f2",
    "f3",
    "n1",
    "n3",
  ]);
});

test("records without a cover can't lead the page", () => {
  const bare = album("bare", "a", { coverImageUrl: undefined });
  expect(ids(pickFeatures([bare], [album("n", "b")]))).toEqual(["n"]);
  expect(pickFeatures([], [])).toEqual([]);
});

test("only recent records are called new", () => {
  const now = new Date().toISOString();
  const reason = (releaseDate?: string) =>
    pickFeatures([], [album("x", "a", { releaseDate })])[0].reason;
  expect(reason(now)).toBe("New release");
  expect(reason("2019-01-01")).not.toContain("New");
  expect(reason(undefined)).not.toContain("New");
});
