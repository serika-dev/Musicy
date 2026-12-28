import type { Track } from "@/types/track";

/** Best available artwork URL for a track (track art > album art). */
export function getTrackArtwork(
  track: Track | null | undefined,
): string | null {
  if (!track) return null;
  return track.coverImageUrl || track.album?.coverImageUrl || null;
}

/** A button in the phone player's dock. Shared with the Sing and Devices buttons, which open their own panels. */
export const dockItem =
  "flex h-auto min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full p-0 text-[0.6875rem] font-semibold text-white outline-none transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-white disabled:opacity-35 [&_svg]:!size-[1.375rem]";
