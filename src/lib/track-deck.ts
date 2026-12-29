/**
 * The previous, current and next song lying side by side, as the phone player
 * swipes through them. Pure logic; the hook in components/player draws it. The
 * Android app does the same in TrackDeck.kt.
 */
export interface DeckCard<T extends { id: string }> {
  id: string;
  track: T;
  /** 0 is the song that is playing, 1 the next, -1 the previous. */
  slot: number;
}

export interface DeckSongs<T extends { id: string }> {
  current: T;
  previous?: T;
  next?: T;
}

/** Lays out the deck, keeping cards that are there already so covers don't reload. */
export function dealCards<T extends { id: string }>(
  old: DeckCard<T>[],
  songs: DeckSongs<T>,
): DeckCard<T>[] {
  const taken = new Set<string>();
  const card = (slot: number, track: T): DeckCard<T> => {
    const kept = old.find(
      (c) => c.slot === slot && c.track.id === track.id && !taken.has(c.id),
    );
    let id = kept?.id ?? `${slot}:${track.id}`;
    while (taken.has(id) || (!kept && old.some((c) => c.id === id))) id += "'";
    taken.add(id);
    return { id, track, slot };
  };
  // The playing song first: it has the strongest claim to its own card.
  const middle = card(0, songs.current);
  return [
    ...(songs.previous ? [card(-1, songs.previous)] : []),
    middle,
    ...(songs.next ? [card(1, songs.next)] : []),
  ];
}

/**
 * The deck just after the song changed in `direction`: everything moved up a
 * place, and the song that was playing is still there to be seen leaving.
 */
export function advanceCards<T extends { id: string }>(
  old: DeckCard<T>[],
  songs: DeckSongs<T>,
  direction: 1 | -1,
): DeckCard<T>[] {
  const moved = old
    .map((c) => ({ ...c, slot: c.slot - direction }))
    .filter((c) => Math.abs(c.slot) <= 3);
  const arriving = dealCards(moved, songs).filter(
    (c) => c.slot === 0 || c.slot === direction,
  );
  const ids = new Set(arriving.map((c) => c.id));
  return [
    ...moved.filter((c) => c.slot * direction < 0 && !ids.has(c.id)),
    ...arriving,
  ].sort((a, b) => a.slot - b.slot);
}

/**
 * Whether a swipe that ends at `offset` pages with `speed` pages a second means
 * the next song (1), the previous (-1) or neither. A flick counts however short
 * it is; a slow drag has to cover some ground; turning back cancels.
 */
export function swipeDirection(offset: number, speed: number): 1 | -1 | 0 {
  const lands = offset + speed * 0.14;
  if (
    offset < 0 &&
    speed < 0.5 &&
    (lands < -0.38 || (speed < -0.9 && offset < -0.015))
  )
    return 1;
  if (
    offset > 0 &&
    speed > -0.5 &&
    (lands > 0.38 || (speed > 0.9 && offset > 0.015))
  )
    return -1;
  return 0;
}

/** Where there is no song, the deck gives way less and less. */
export const resist = (pull: number) =>
  (Math.sign(pull) * 0.28 * Math.abs(pull)) / (1 + Math.abs(pull));

const STIFFNESS = 300;
const DAMPING = 2 * 0.92 * Math.sqrt(STIFFNESS);

/** One frame of a spring towards `target`, in steps small enough to stay stable. */
export function spring(
  at: number,
  speed: number,
  target: number,
  seconds: number,
) {
  let position = at;
  let velocity = speed;
  // After a stall, carry on instead of leaping to the end.
  for (let left = Math.min(seconds, 0.064); left > 0; left -= 0.004) {
    const step = Math.min(left, 0.004);
    velocity += (-STIFFNESS * (position - target) - DAMPING * velocity) * step;
    position += velocity * step;
  }
  const done =
    Math.abs(position - target) < 0.0008 && Math.abs(velocity) < 0.02;
  return { at: done ? target : position, speed: done ? 0 : velocity, done };
}
