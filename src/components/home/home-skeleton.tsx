import { Skeleton } from "@/components/ui/skeleton";

/**
 * The signed-in home's shape, shown while the session is still being read,
 * so a signed-in listener never sees the logged-out landing flash by.
 */
export function HomeSkeleton() {
  return (
    <div className="space-y-9 pb-6 md:space-y-11" aria-busy="true">
      <output className="sr-only">Loading home</output>
      <Skeleton className="-mx-4 -mt-4 h-56 rounded-none md:-mx-6 md:-mt-6 lg:-mx-8 lg:-mt-6 lg:h-72" />
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <div className="grid grid-cols-2 gap-2 xl:grid-cols-4">
          {["a", "b", "c", "d", "e", "f", "g", "h"].map((k) => (
            <Skeleton key={k} className="h-14 rounded-md" />
          ))}
        </div>
      </div>
      {["jump", "mixes", "new"].map((row) => (
        <div key={row} className="space-y-4">
          <Skeleton className="h-6 w-48" />
          <div className="flex gap-4 overflow-hidden">
            {["1", "2", "3", "4", "5", "6"].map((k) => (
              <div key={k} className="w-36 shrink-0 space-y-2 md:w-44">
                <Skeleton className="aspect-square w-full rounded-md" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
