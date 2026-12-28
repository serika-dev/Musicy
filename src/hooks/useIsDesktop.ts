"use client";

import { useSyncExternalStore } from "react";

// Tailwind's `lg`, where the layout changes from phone and tablet to desktop.
const QUERY = "(min-width: 64rem)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

/** For choosing between two whole layouts. Use CSS for anything smaller. */
export const useIsDesktop = () =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
