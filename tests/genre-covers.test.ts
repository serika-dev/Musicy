import { describe, expect, test } from "bun:test";
import { shareOutCovers } from "../src/lib/genre-covers";

const from = (all: Record<string, string[]>) =>
  Object.entries(all).flatMap(([genreId, covers]) =>
    covers.map((cover) => ({ genreId, cover })),
  );

describe("shareOutCovers", () => {
  test("overlapping genres get different covers", () => {
    const shared = ["a", "b", "c", "d", "e", "f"];
    const got = shareOutCovers(from({ jpop: shared, japan: shared }), 3);
    const all = [...got.values()].flat();
    expect(all).toHaveLength(6);
    expect(new Set(all).size).toBe(6);
  });

  test("a genre with one cover keeps it", () => {
    const got = shareOutCovers(from({ pop: ["a", "b"], score: ["a"] }), 1);
    expect(got.get("score")).toEqual(["a"]);
    expect(got.get("pop")).toEqual(["b"]);
  });

  test("repeats a cover rather than leaving a genre bare", () => {
    const got = shareOutCovers(from({ asia: ["a"], japan: ["a"] }), 2);
    expect(got.get("asia")).toEqual(["a"]);
    expect(got.get("japan")).toEqual(["a"]);
  });

  test("the best cover goes first", () => {
    expect(
      shareOutCovers(from({ pop: ["a", "b", "c"] }), 2).get("pop"),
    ).toEqual(["a", "b"]);
  });
});
