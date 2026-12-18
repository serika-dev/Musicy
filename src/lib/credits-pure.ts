/** Optimistic-concurrency helpers (pure, so they can be unit-tested). */

/**
 * An edit made from data loaded at `expected` is stale if the row changed
 * since. Compared to the millisecond; no `expected` (old clients) never is.
 */
export function isStale(
  updatedAt: Date,
  expected: string | number | Date | null | undefined,
): boolean {
  if (expected == null || expected === "") return false;
  const t = expected instanceof Date ? expected.getTime() : new Date(expected).getTime();
  if (!Number.isFinite(t)) return true;
  return updatedAt.getTime() !== t;
}

/** Thrown when a save was based on an older version of the row (HTTP 409). */
export class ConflictError extends Error {
  status = 409;
  current: { updatedAt: string };
  constructor(what: string, updatedAt: Date) {
    super(
      `This ${what} was changed by someone else (now at ${updatedAt.toISOString()}). Reload it and try again.`,
    );
    this.current = { updatedAt: updatedAt.toISOString() };
  }
}
