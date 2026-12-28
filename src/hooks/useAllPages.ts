"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { useEffect } from "react";

const PAGE = 200;

/**
 * A whole list from a paged endpoint. The first page shows at once and the
 * rest follow by themselves, so "play" covers everything, not just page one.
 */
export function useAllPages<Field extends string, Item>(
  queryKey: unknown[],
  url: string | null,
  field: Field,
) {
  const query = useInfiniteQuery({
    queryKey: [...queryKey, "all"],
    queryFn: async ({ pageParam }) => {
      const res = await fetch(`${url}?limit=${PAGE}&offset=${pageParam}`);
      if (!res.ok) throw new Error(`${url} answered ${res.status}`);
      return res.json() as Promise<
        Record<Field, Item[]> & { total: number; hasMore: boolean }
      >;
    },
    initialPageParam: 0,
    getNextPageParam: (last, pages) =>
      last.hasMore ? pages.length * PAGE : undefined,
    enabled: !!url,
  });

  const { hasNextPage, isFetching, isError, fetchNextPage } = query;
  useEffect(() => {
    if (hasNextPage && !isFetching && !isError) fetchNextPage();
  }, [hasNextPage, isFetching, isError, fetchNextPage]);

  const pages = query.data?.pages;
  return {
    items: pages?.flatMap((p) => p[field]) ?? [],
    total: pages?.[0]?.total ?? 0,
    isLoading: query.isLoading,
    /** Only when there is nothing to show at all. */
    failed: isError && !pages,
    retry: () => query.refetch(),
  };
}
