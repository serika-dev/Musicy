/** A cover that could stand for a genre, best first within each genre. */
export interface CoverCandidate {
  genreId: string;
  cover: string;
}

/**
 * Up to [perGenre] covers for each genre, without two genres sharing one.
 * Tags overlap a lot (a J-Pop hit is also Rock, Asia and Japan), so taking each
 * genre's own top album would put the same cover on half the tiles.
 *
 * Genres with the fewest covers choose first, one cover per round, and a genre
 * only repeats a taken cover when it has nothing else.
 */
export function shareOutCovers(
  candidates: CoverCandidate[],
  perGenre = 3,
): Map<string, string[]> {
  const options = new Map<string, string[]>();
  for (const { genreId, cover } of candidates) {
    const list = options.get(genreId) ?? [];
    if (!list.includes(cover)) list.push(cover);
    options.set(genreId, list);
  }

  const taken = new Set<string>();
  const result = new Map<string, string[]>();
  const order = [...options].sort((a, b) => a[1].length - b[1].length);
  for (let round = 0; round < perGenre; round++) {
    for (const [genreId, covers] of order) {
      const mine = result.get(genreId) ?? [];
      const pick =
        covers.find((c) => !taken.has(c)) ??
        (mine.length === 0 ? covers[0] : undefined);
      if (!pick) continue;
      taken.add(pick);
      result.set(genreId, [...mine, pick]);
    }
  }
  return result;
}
