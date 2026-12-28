"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

class RequestError extends Error {
  constructor(readonly status: number) {
    super(`The library answered ${status}`);
  }
}

export interface Catalogue<Item = unknown> {
  search: string;
  setSearch: (words: string) => void;
  /** The words the results on screen are for. */
  settled: string;
  page: number;
  setPage: (page: number) => void;
  items: Item[];
  total: number;
  totalPages: number;
  isLoading: boolean;
  isError: boolean;
  needsSignIn: boolean;
  retry: () => unknown;
}

/** Searching and paging through one part of the library. */
export function useCatalogue<Field extends string, Item>({
  url,
  field,
  pageSize = 30,
  params = "",
  enabled = true,
}: {
  url: string;
  field: Field;
  pageSize?: number;
  /** Extra query string, such as "userOnly=true". */
  params?: string;
  enabled?: boolean;
}): Catalogue<Item> {
  const [search, setSearch] = useState("");
  const [settled, setSettled] = useState("");
  const [page, setPage] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSettled(search.trim());
      setPage(0);
    }, 220);
    return () => clearTimeout(timer);
  }, [search]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: another filter starts at its first page
  useEffect(() => setPage(0), [params]);

  const query = useQuery({
    queryKey: [url, settled, params, page, pageSize],
    queryFn: async ({ signal }) => {
      const q = new URLSearchParams(params);
      q.set("limit", String(pageSize));
      q.set("offset", String(page * pageSize));
      if (settled) q.set("search", settled);
      const res = await fetch(`${url}?${q}`, { signal });
      if (!res.ok) throw new RequestError(res.status);
      return res.json() as Promise<Record<Field, Item[]> & { total: number }>;
    },
    enabled,
    // The page stays put while the next one loads.
    placeholderData: keepPreviousData,
    retry: (count, error) =>
      !(error instanceof RequestError && error.status === 401) && count < 2,
  });

  const total = query.data?.total ?? 0;
  return {
    search,
    setSearch,
    settled,
    page,
    setPage,
    items: (query.data?.[field] ?? []) as Item[],
    total,
    totalPages: Math.ceil(total / pageSize),
    isLoading: query.isLoading || !enabled,
    isError: query.isError,
    needsSignIn:
      query.error instanceof RequestError && query.error.status === 401,
    retry: () => query.refetch(),
  };
}
