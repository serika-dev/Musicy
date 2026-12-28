"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { SearchField } from "@/components/shared/search-field";
import { Button } from "@/components/ui/button";
import type { Catalogue } from "@/hooks/useCatalogue";

/** The frame around every "all albums", "all artists"… page. */
export function CataloguePage({
  title,
  noun,
  icon,
  catalogue,
  action,
  filters,
  empty,
  skeleton,
  children,
}: {
  title: string;
  /** "album": used for the count, the search box and the messages. */
  noun: string;
  icon: ReactNode;
  catalogue: Catalogue;
  /** The page's one main button. */
  action?: ReactNode;
  filters?: ReactNode;
  /** Shown when there is nothing and nothing was searched for. */
  empty?: { title: string; description?: string; action?: ReactNode };
  skeleton: ReactNode;
  children: ReactNode;
}) {
  const c = catalogue;
  const plural = `${noun}s`;
  return (
    <div className="space-y-6 pb-6 lg:space-y-8">
      <PageHeader
        title={title}
        description={
          // Holds its line while loading, so the list below doesn't jump.
          <span aria-live="polite">
            {c.isLoading || c.isError
              ? "\u00a0"
              : `${c.total.toLocaleString()} ${c.total === 1 ? noun : plural}`}
          </span>
        }
        actions={action}
      />
      {!c.needsSignIn && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <SearchField
            value={c.search}
            onChange={c.setSearch}
            label={`Search ${plural}`}
            className="sm:max-w-sm"
          />
          {filters}
        </div>
      )}

      {c.isLoading ? (
        skeleton
      ) : c.needsSignIn ? (
        <EmptyState
          icon={icon}
          title={`Sign in to see all ${plural}`}
          description="It's free, and your library comes with you to every device."
          action={
            <Button asChild className="h-12 rounded-full px-6">
              <Link href="/login">Sign in to Musicy</Link>
            </Button>
          }
        />
      ) : c.isError ? (
        <EmptyState
          icon={icon}
          title={`Couldn't load ${plural}`}
          description="Check your connection and try again."
          action={<Button onClick={c.retry}>Try again</Button>}
        />
      ) : c.items.length === 0 ? (
        c.settled ? (
          <EmptyState
            icon={icon}
            title={`No ${plural} for “${c.settled}”`}
            description="Check the spelling, or try fewer words."
            action={
              <Button variant="secondary" onClick={() => c.setSearch("")}>
                Clear search
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={icon}
            {...(empty ?? { title: `No ${plural} yet` })}
          />
        )
      ) : (
        <>
          {children}
          <Pagination
            page={c.page}
            totalPages={c.totalPages}
            onPageChange={c.setPage}
          />
        </>
      )}
    </div>
  );
}
