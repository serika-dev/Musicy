import { describe, expect, test } from "bun:test";
import { advanceCards, dealCards, type DeckCard, spring, swipeDirection } from "@/lib/track-deck";

const songs = Array.from({ length: 6 }, (_, i) => ({ id: `s${i}` }));
const at = (i: number) => ({ current: songs[i], previous: songs[i - 1], next: songs[i + 1] });
const slots = (cards: DeckCard<{ id: string }>[]) => cards.map((c) => [c.slot, c.track.id]);
const id = (cards: DeckCard<{ id: string }>[], slot: number) => cards.find((c) => c.slot === slot)?.id;

describe("the song deck", () => {
  test("the next card becomes the current one without being rebuilt", () => {
    const before = dealCards([], at(2));
    const after = advanceCards(before, at(3), 1);
    expect(id(after, 0)).toBe(id(before, 1));
    expect(id(after, -1)).toBe(id(before, 0));
    expect(slots(after)).toEqual([[-2, "s1"], [-1, "s2"], [0, "s3"], [1, "s4"]]);
    expect(slots(dealCards(after, at(3)))).toEqual([[-1, "s2"], [0, "s3"], [1, "s4"]]);
  });

  test("going back mirrors going forward", () => {
    expect(slots(advanceCards(dealCards([], at(2)), at(1), -1))).toEqual([[-1, "s0"], [0, "s1"], [1, "s2"], [2, "s3"]]);
  });

  test("a jump shows the song you leave, not the one beside it", () => {
    expect(slots(advanceCards(dealCards([], at(0)), at(4), 1))).toEqual([[-1, "s0"], [0, "s4"], [1, "s5"]]);
  });

  test("two songs on repeat never share a card", () => {
    let cards = dealCards([], { current: songs[0], previous: songs[1], next: songs[1] });
    for (let turn = 0; turn < 8; turn++) {
      const [now, other] = turn % 2 ? [songs[0], songs[1]] : [songs[1], songs[0]];
      cards = advanceCards(cards, { current: now, previous: other, next: other }, 1);
      expect(new Set(cards.map((c) => c.id)).size).toBe(cards.length);
    }
  });

  test("what a swipe means", () => {
    expect(swipeDirection(-0.5, 0)).toBe(1);
    expect(swipeDirection(-0.06, -2)).toBe(1);
    expect(swipeDirection(-0.2, 0)).toBe(0);
    expect(swipeDirection(-0.5, 2)).toBe(0);
    expect(swipeDirection(0.5, 0)).toBe(-1);
    expect(swipeDirection(0, 0)).toBe(0);
  });

  test("the spring arrives within half a second, also from a flick", () => {
    for (const start of [1, -1]) for (const speed of [0, 6, -6]) {
      let s = { at: start, speed, done: false };
      let frames = 0;
      while (!s.done && frames++ < 200) s = spring(s.at, s.speed, 0, 1 / 60);
      expect(s.at).toBe(0);
      expect(frames).toBeLessThan(45);
    }
  });
});
