import { expect, test } from "bun:test";
import { shuffled } from "../src/lib/shuffle";

const tracks = Array.from({ length: 12 }, (_, i) => ({ id: `t${i}` }));

test("keeps every song once and leaves the original alone", () => {
  const before = tracks.map((t) => t.id);
  const after = shuffled(tracks).map((t) => t.id);
  expect([...after].sort()).toEqual([...before].sort());
  expect(tracks.map((t) => t.id)).toEqual(before);
});

test("the song playing now never comes first", () => {
  for (let i = 0; i < 300; i++)
    expect(shuffled(tracks, "t3")[0].id).not.toBe("t3");
});

test("really changes the order", () => {
  const seen = new Set(
    Array.from({ length: 50 }, () => shuffled(tracks).map((t) => t.id).join()),
  );
  expect(seen.size).toBeGreaterThan(40);
});

test("copes with one song and none", () => {
  expect(shuffled([{ id: "a" }], "a")).toEqual([{ id: "a" }]);
  expect(shuffled([], "a")).toEqual([]);
});
