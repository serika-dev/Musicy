"use client";

import { useLyrics } from "@/hooks/useLyrics";

/** Whether there is anything to show, for enabling the lyrics button. */
export function useHasLyrics(trackId: string | undefined): boolean {
  const { data } = useLyrics(trackId);
  return Boolean(data?.plainLyrics || data?.syncedLyrics);
}
