"use client";

import { useSyncExternalStore } from "react";

/**
 * What is being searched for. The desktop top bar and the search page show the
 * same words, so typing in either gives results straight away.
 */
let query = "";
const listeners = new Set<() => void>();

export function setSearchQuery(next: string) {
  if (next === query) return;
  query = next;
  for (const tell of listeners) tell();
}

export const useSearchQuery = () =>
  useSyncExternalStore(
    (tell) => {
      listeners.add(tell);
      return () => listeners.delete(tell);
    },
    () => query,
    () => "",
  );
