"use client";

import type { ReactNode } from "react";
import { Carousel, CarouselSlide } from "@/components/shared/carousel";
import { SectionHeader } from "@/components/shared/section-header";
import { MediaCardSkeleton } from "@/components/shared/skeletons";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { slots } from "./labels";

interface HomeShelfProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** "Show all" target; only pass it when a full page exists. */
  href?: string;
  children: ReactNode;
  className?: string;
  "aria-label"?: string;
}

/** One home section: a header and a horizontally scrolling row of cards. */
export function HomeShelf({
  title,
  subtitle,
  href,
  children,
  className,
  ...rest
}: HomeShelfProps) {
  return (
    <section
      className={cn("space-y-3 md:space-y-4", className)}
      aria-label={rest["aria-label"]}
    >
      <SectionHeader title={title} subtitle={subtitle} href={href} />
      <Carousel>{children}</Carousel>
    </section>
  );
}

/**
 * Placeholder for a shelf whose data is loading. Uses the same slide sizes
 * and spacing as the real carousel, so nothing jumps when cards arrive.
 */
export function ShelfSkeleton({
  rounded = false,
  subtitle = false,
  className,
}: {
  rounded?: boolean;
  subtitle?: boolean;
  className?: string;
}) {
  return (
    <section className={cn("space-y-3 md:space-y-4", className)} aria-hidden>
      <div className="flex items-end justify-between gap-4">
        {/* Line boxes match SectionHeader's text so the swap doesn't shift. */}
        <div className="min-w-0">
          <div className="flex h-7 items-center sm:h-8">
            <Skeleton className="h-5 w-44 sm:h-6 sm:w-56" />
          </div>
          {subtitle && (
            <div className="mt-0.5 flex h-5 items-center">
              <Skeleton className="h-3.5 w-36" />
            </div>
          )}
        </div>
        <Skeleton className="mb-1.5 h-3.5 w-14" />
      </div>
      <div className="-m-2 overflow-hidden p-2 md:-m-3 md:p-3">
        <div className="flex gap-4 md:gap-6">
          {slots(8, "shelf").map((key) => (
            <CarouselSlide key={key}>
              <MediaCardSkeleton rounded={rounded} />
            </CarouselSlide>
          ))}
        </div>
      </div>
    </section>
  );
}
