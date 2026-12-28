import { HomeHeroSkeleton } from "./home-hero";
import { ShelfSkeleton } from "./shelf";

/** The signed-in home's shape, while the session is still being read. */
export function HomeSkeleton() {
  return (
    <div className="space-y-9 pb-6 lg:space-y-12" aria-busy="true">
      <output className="sr-only">Loading home</output>
      <HomeHeroSkeleton />
      <div className="space-y-3.5 lg:space-y-4">
        <div className="h-8 lg:h-9" />
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
          {["a", "b", "c", "d"].map((k) => (
            <div
              key={k}
              className="h-16 animate-pulse rounded-2xl bg-foreground/[0.07]"
            />
          ))}
        </div>
      </div>
      <ShelfSkeleton />
      <ShelfSkeleton mixes />
    </div>
  );
}
