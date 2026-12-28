"use client";

import { useQuery } from "@tanstack/react-query";

export interface Genre {
  name: string;
  count: number;
  covers: string[];
}

/** The library's biggest categories, largest first. */
export function useGenres() {
  return useQuery({
    queryKey: ["genres"],
    queryFn: async (): Promise<Genre[]> => {
      const res = await fetch("/api/genres");
      if (!res.ok) throw new Error(`/api/genres answered ${res.status}`);
      return (await res.json()).genres ?? [];
    },
    staleTime: 10 * 60 * 1000,
  });
}

export const genreHref = (name: string) =>
  `/genres/${encodeURIComponent(name)}`;
