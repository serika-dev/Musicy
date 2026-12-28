"use client";

import { Brush } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useState } from "react";
import type { SignInArt } from "@/app/api/sign-in-art/route";
import { Logo } from "@/components/ui/logo";
import { cn } from "@/lib/utils";

const NEXT_ART = "musicy:sign-in-art";

function readStored(): SignInArt | null {
  try {
    const art = JSON.parse(localStorage.getItem(NEXT_ART) || "null");
    return typeof art?.url === "string" &&
      art.url.startsWith("https://cdn.serika.art/")
      ? art
      : null;
  } catch {
    return null;
  }
}

async function fetchArt(): Promise<SignInArt | null> {
  try {
    const res = await fetch("/api/sign-in-art");
    return res.status === 200 ? await res.json() : null;
  } catch {
    return null;
  }
}

/**
 * Serika's signature sign-in, as on serika.art: an artwork credited to its
 * artist, with the form on a dark panel beside it. On phones the art fills the
 * screen behind a sheet. Without art (offline) it is simply dark.
 */
export function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const [art, setArt] = useState<SignInArt | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // Show the one lined up last time straight away, then line up the next.
    const stored = readStored();
    (stored ? Promise.resolve(stored) : fetchArt()).then(async (first) => {
      if (!first || cancelled) return;
      setArt(first);
      const next = await fetchArt();
      if (!next || next.url === first.url) return;
      try {
        localStorage.setItem(NEXT_ART, JSON.stringify(next));
      } catch {
        // storage unavailable: next time simply fetches one
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="relative flex min-h-dvh w-full bg-[#050505]">
      <div className="overflow-hidden bg-black max-md:pointer-events-none max-md:fixed max-md:inset-0 md:sticky md:top-0 md:h-dvh md:flex-1">
        {art && (
          <>
            {/* biome-ignore lint/performance/noImgElement: served resized-as-is by serika.art's own CDN */}
            <img
              src={art.thumbnailUrl}
              alt=""
              className="absolute inset-0 h-full w-full scale-110 object-cover blur-xl"
            />
            {/* biome-ignore lint/performance/noImgElement: as above */}
            <img
              src={art.url}
              alt={`Artwork by ${art.artist}`}
              onLoad={() => setLoaded(true)}
              className={cn(
                "absolute inset-0 h-full w-full object-cover object-top transition-opacity duration-700",
                loaded ? "opacity-100" : "opacity-0",
              )}
            />
            <div className="pointer-events-none absolute inset-0 hidden bg-gradient-to-r from-transparent via-transparent to-black/70 md:block" />
            <a
              href={art.pageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="glass-control pointer-events-auto !absolute left-1/2 top-[max(env(safe-area-inset-top),0.875rem)] inline-flex min-h-11 max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-full px-4 text-sm font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-white md:bottom-5 md:left-6 md:top-auto md:translate-x-0"
            >
              <Brush
                className="size-4 shrink-0 text-violet-300"
                aria-hidden="true"
              />
              <span className="truncate">Art by {art.artist}</span>
            </a>
          </>
        )}
      </div>

      <main className="relative z-10 flex w-full flex-col max-md:min-h-dvh max-md:justify-end md:w-[27.5rem] md:shrink-0 md:border-l md:border-white/[0.08] md:bg-[#0a0a0c] md:px-12 md:py-10 md:shadow-[-10px_0_40px_rgb(0_0_0/0.5)] lg:w-[32.5rem] lg:px-16">
        {/* Leaves room for the credit however tall the form gets. */}
        <div className="h-20 shrink-0 md:hidden" />
        <div className="mx-auto w-full md:my-auto md:max-w-[23.75rem] max-md:rounded-t-[1.75rem] max-md:border max-md:border-b-0 max-md:border-white/15 max-md:bg-[#0a0a0c] max-md:px-6 max-md:pb-[calc(1.75rem+env(safe-area-inset-bottom))] max-md:pt-7 max-md:shadow-[0_-10px_40px_rgb(0_0_0/0.35)]">
          <div className="mb-6 text-center">
            <Link
              href="/"
              aria-label="Musicy home"
              className="mb-6 hidden justify-center md:flex"
            >
              <Logo size="lg" className="items-center text-center" />
            </Link>
            <h1 className="text-3xl font-bold text-white">{title}</h1>
            <p className="mt-1.5 text-gray-400">{subtitle}</p>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
