import { QuickAccessSkeleton } from "@/components/quick-access";
import { Skeleton } from "@/components/ui/skeleton";
import { ShelfSkeleton } from "./home-shelf";

/**
 * The signed-in home's shape, shown while the session is still being read.
 * Never the landing page: a signed-in listener shouldn't see it flash by.
 */
export function HomeSkeleton() {
  return (
    <div className="space-y-8 pb-6 md:space-y-10" aria-busy="true">
      <output className="sr-only">Loading home</output>
      <div className="space-y-4 md:space-y-5">
        <div className="flex gap-2">
          <Skeleton className="h-8 w-11 rounded-full" />
          <Skeleton className="h-8 w-16 rounded-full" />
          <Skeleton className="h-8 w-[5.5rem] rounded-full" />
        </div>
        <div className="flex h-8 items-center md:h-9">
          <Skeleton className="h-6 w-56 md:h-7" />
        </div>
        <QuickAccessSkeleton />
      </div>
      <ShelfSkeleton />
      <ShelfSkeleton subtitle />
      <ShelfSkeleton rounded />
    </div>
  );
}
