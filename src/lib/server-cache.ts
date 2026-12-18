/**
 * Tiny in-memory TTL cache for public catalogue reads that are the same for
 * everyone (artist pages, search). Per server instance; concurrent misses for
 * the same key share one database trip. Only cache data that doesn't depend
 * on who is asking — apply per-user bits (follow state, file paths) after.
 */
interface Entry {
  at: number;
  value: Promise<unknown>;
}

const store = new Map<string, Entry>();
const MAX_ENTRIES = 2000;

export function cached<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = store.get(key);
  if (hit && now - hit.at < ttlMs) return hit.value as Promise<T>;
  const value = load();
  store.set(key, { at: now, value });
  // A failed load isn't cached.
  value.catch(() => {
    if (store.get(key)?.value === value) store.delete(key);
  });
  if (store.size > MAX_ENTRIES) {
    // Drop the oldest tenth (Map keeps insertion order).
    let n = Math.ceil(MAX_ENTRIES / 10);
    for (const k of store.keys()) {
      store.delete(k);
      if (--n <= 0) break;
    }
  }
  return value;
}

/** Forget cached entries whose key starts with `prefix` (after an edit). */
export function forget(prefix: string) {
  for (const k of store.keys()) if (k.startsWith(prefix)) store.delete(k);
}
