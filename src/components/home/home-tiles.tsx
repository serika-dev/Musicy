"use client";

import { ArrowDownToLine, Heart, ListMusic, Play, Search } from "lucide-react";
import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";
import { toast } from "sonner";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { artworkUrl } from "@/lib/image-url";
import { cn } from "@/lib/utils";

export interface RecentItem {
  key: string;
  href: string;
  title: string;
  imageUrl?: string | null;
  play: () => void;
  menu: (e: MouseEvent) => void;
}

function Tile({
  href,
  name,
  note,
  art,
  playOnArt = false,
  onPlay,
  onContextMenu,
}: {
  href: string;
  name: string;
  note?: string;
  art: ReactNode;
  /** Put the play button on the picture instead of at the end. */
  playOnArt?: boolean;
  onPlay?: () => void;
  onContextMenu?: (e: MouseEvent) => void;
}) {
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the menu is also on the page the tile opens
    <div
      onContextMenu={onContextMenu}
      className="group relative flex h-16 items-center overflow-hidden rounded-2xl bg-foreground/[0.09] transition-colors duration-200 hover:bg-foreground/[0.15]"
    >
      <Link
        href={href}
        className={cn(
          "flex h-full min-w-0 flex-1 items-center gap-3 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white",
          onPlay && !playOnArt ? "pr-3 sm:pr-1" : "pr-3",
        )}
      >
        <span className="flex aspect-square h-full shrink-0 items-center justify-center overflow-hidden text-white [&_svg]:size-6">
          {art}
        </span>
        <span className="min-w-0">
          {note && (
            <span className="block truncate text-xs text-muted-foreground">
              {note}
            </span>
          )}
          <span className="line-clamp-2 break-words text-[0.875rem] font-bold leading-tight lg:text-[0.9375rem]">
            {name}
          </span>
        </span>
      </Link>
      {onPlay && (
        <button
          type="button"
          onClick={onPlay}
          aria-label={`Play ${name}`}
          className={cn(
            "springy flex cursor-pointer items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white",
            playOnArt
              ? "absolute left-0 top-0 size-16 rounded-2xl bg-black/45 text-white"
              : "mr-1 size-11 shrink-0 rounded-full text-primary hover:bg-foreground/10 max-sm:hidden",
          )}
        >
          <Play className="ml-0.5 size-5 fill-current" />
        </button>
      )}
    </div>
  );
}

const Swatch = ({ from, children }: { from: string; children: ReactNode }) => (
  <span
    className={cn(
      "flex h-full w-full items-center justify-center bg-gradient-to-br",
      from,
    )}
  >
    {children}
  </span>
);

/** The four places people go most. The last thing played stands for "recent". */
export function HomeTiles({ last }: { last?: RecentItem }) {
  const { playTrack } = useMusicPlayer();

  // Fetched on the press: home shouldn't load fifty songs for a button.
  const playLiked = async () => {
    try {
      const res = await fetch("/api/user/liked-songs?limit=200");
      if (!res.ok) throw new Error(`Liked songs answered ${res.status}`);
      const { tracks } = await res.json();
      if (!tracks?.length) {
        toast.info("Songs you like will play from here");
        return;
      }
      playTrack(tracks[0], tracks, { type: "standalone", name: "Liked Songs" });
    } catch (error) {
      console.error("Could not play liked songs:", error);
      toast.error("Couldn't play your liked songs");
    }
  };

  return (
    <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3">
      <Tile
        href="/liked-songs"
        name="Liked Songs"
        art={
          <Swatch from="from-[#ff8fab] to-[#8a1f52]">
            <Heart className="fill-current" />
          </Swatch>
        }
        onPlay={playLiked}
      />
      {last ? (
        <Tile
          href={last.href}
          name={last.title}
          note="Last played"
          art={
            last.imageUrl ? (
              // biome-ignore lint/performance/noImgElement: already the optimizer's URL
              <img
                src={artworkUrl(last.imageUrl, 128)}
                alt=""
                className="h-full w-full object-cover"
              />
            ) : (
              <Swatch from="from-white/25 to-white/10">
                <Play className="fill-current" />
              </Swatch>
            )
          }
          playOnArt
          onPlay={last.play}
          onContextMenu={last.menu}
        />
      ) : (
        <Tile
          href="/search"
          name="Find something"
          art={
            <Swatch from="from-[#f5b04c] to-[#9a4a12]">
              <Search />
            </Swatch>
          }
        />
      )}
      <Tile
        href="/library"
        name="Playlists"
        art={
          <Swatch from="from-[#7cb7ff] to-[#1f4e9a]">
            <ListMusic />
          </Swatch>
        }
      />
      <Tile
        href="/downloads"
        name="Downloads"
        art={
          <Swatch from="from-[#6fdcb0] to-[#14664a]">
            <ArrowDownToLine />
          </Swatch>
        }
      />
    </div>
  );
}
