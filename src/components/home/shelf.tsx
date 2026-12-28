import type { ComponentProps, ReactNode } from "react";
import { Carousel, CarouselSlide } from "@/components/shared/carousel";
import { SectionHeader } from "@/components/shared/section-header";
import { MediaCardSkeleton } from "@/components/shared/skeletons";
import { cn } from "@/lib/utils";

/** One row of home: a heading and whatever it leads to. */
export function Shelf({
  children,
  ...header
}: { children: ReactNode } & ComponentProps<typeof SectionHeader>) {
  return (
    <section className="space-y-3 lg:space-y-4">
      <SectionHeader {...header} />
      {children}
    </section>
  );
}

/** Big enough to look at: one and a bit on a phone, four on a desktop. */
export const MIX_SLIDE =
  "basis-[72%] sm:basis-[calc((100%-2rem)/3)] md:basis-[calc((100%-3rem)/3)] lg:basis-[calc((100%-4.5rem)/4)] xl:basis-[calc((100%-4.5rem)/4)] 2xl:basis-[calc((100%-6rem)/5)]";

/** A row of cards while its songs are on their way: same size, so no jump. */
export function ShelfSkeleton({ mixes = false }: { mixes?: boolean }) {
  return (
    <div aria-hidden="true" className="space-y-3 lg:space-y-4">
      <div className="h-7 w-48 animate-pulse rounded-lg bg-foreground/10 sm:h-8" />
      <Carousel showArrows={false}>
        {Array.from({ length: 7 }, (_, i) => (
          <CarouselSlide
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed placeholders
            key={i}
            className={cn(mixes && MIX_SLIDE)}
          >
            {mixes ? (
              <div className="aspect-[4/5] animate-pulse rounded-[1.75rem] bg-foreground/[0.07]" />
            ) : (
              <MediaCardSkeleton />
            )}
          </CarouselSlide>
        ))}
      </Carousel>
    </div>
  );
}
