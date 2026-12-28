/**
 * The songs in a random order. `avoidFirst` (what is playing now) never comes
 * first: starting the song that is already on would pause it instead.
 */
export function shuffled<T extends { id: string }>(
  tracks: T[],
  avoidFirst?: string,
): T[] {
  const order = [...tracks];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const other = order.findIndex((t) => t.id !== avoidFirst);
  if (other > 0) [order[0], order[other]] = [order[other], order[0]];
  return order;
}
