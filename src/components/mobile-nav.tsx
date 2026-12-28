"use client";

import { ChevronLeft, Ellipsis, Home, Library, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useContextMenu } from "@/components/context-menu/context-menu-provider";
import { GlassButton } from "@/components/glass-button";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { usePageChrome } from "@/lib/page-chrome";
import { cn } from "@/lib/utils";

// Downloads lives at the top of Your Library, so it needs no tab of its own.
const TABS = [
  { label: "Home", icon: Home, href: "/" },
  { label: "Your Library", icon: Library, href: "/library" },
  { label: "Search", icon: Search, href: "/search" },
];

/**
 * Phones and tablets: back and "more" on the left, the tabs on the right, both
 * floating over the page. On a tab's own page the left pair folds away and the
 * tabs take the full width.
 */
export function MobileNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { menu } = usePageChrome();
  const { openMenu } = useContextMenu();
  const { currentTrack, adBreak } = useMusicPlayer();

  const root = TABS.findIndex((t) => t.href === pathname);
  const isRoot = root >= 0;
  // A page keeps the tab it was opened from lit.
  const [lastTab, setLastTab] = useState(0);
  useEffect(() => {
    if (isRoot) setLastTab(root);
  }, [isRoot, root]);
  const lit = isRoot ? root : lastTab;

  const goBack = () => {
    // Opened from a shared link there is nothing to go back to.
    if (window.history.length > 1) router.back();
    else router.push("/");
  };

  return (
    <nav
      aria-label="Primary"
      data-mobile-nav=""
      className={cn(
        "pointer-events-none fixed inset-x-0 z-40 mx-auto flex h-[var(--mobile-nav-h)] max-w-[35rem] items-center px-4 transition-[bottom] duration-300 lg:hidden",
        currentTrack || adBreak ? "bottom-[var(--nav-above-player)]" : "bottom-[var(--chrome-bottom)]",
      )}
    >
      <div
        className={cn(
          "absolute left-4 flex gap-2.5 transition-[opacity,transform,visibility] duration-300",
          isRoot ? "invisible -translate-x-4 opacity-0" : "pointer-events-auto",
        )}
      >
        <GlassButton aria-label="Back" onClick={goBack} className="size-[var(--mobile-nav-h)]">
          <ChevronLeft strokeWidth={2.6} />
        </GlassButton>
        {menu && (
          <GlassButton
            aria-label="More options"
            aria-haspopup="menu"
            onClick={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              openMenu(
                {
                  clientX: box.left,
                  clientY: box.top,
                  preventDefault: () => e.preventDefault(),
                  stopPropagation: () => e.stopPropagation(),
                },
                menu,
              );
            }}
            className="size-[var(--mobile-nav-h)]"
          >
            <Ellipsis strokeWidth={2.6} />
          </GlassButton>
        )}
      </div>

      <div
        className={cn(
          "glass-control pointer-events-auto ml-auto h-full rounded-full p-[0.3125rem] transition-[width] duration-300 ease-out",
          isRoot ? "w-full" : "w-[12.25rem]",
        )}
      >
        <div className="relative flex h-full">
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 w-1/3 rounded-full bg-black/40 transition-transform duration-500 ease-[cubic-bezier(0.34,1.4,0.64,1)]"
            style={{ transform: `translateX(${lit * 100}%)` }}
          />
          {TABS.map((tab, i) => (
            <Link
              key={tab.href}
              href={tab.href}
              aria-label={tab.label}
              aria-current={i === root ? "page" : undefined}
              className={cn(
                "springy relative flex flex-1 items-center justify-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white",
                i === lit ? "text-[var(--art-accent)]" : "text-white/65",
              )}
            >
              <tab.icon className="size-6" strokeWidth={i === lit ? 2.5 : 2} aria-hidden="true" />
            </Link>
          ))}
        </div>
      </div>
    </nav>
  );
}
