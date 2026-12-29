"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef } from "react";

/**
 * A page settles into place when it opens. Spread the ref on what holds the
 * page. Not on phones, where covers run to the top of the screen.
 */
export function usePageEnter<T extends HTMLElement>() {
  const holder = useRef<T>(null);
  const pathname = usePathname();
  const before = useRef(pathname);
  useLayoutEffect(() => {
    if (before.current === pathname) return;
    before.current = pathname;
    if (
      !window.matchMedia(
        "(min-width: 64rem) and (prefers-reduced-motion: no-preference)",
      ).matches ||
      document.documentElement.hasAttribute("data-calm")
    )
      return;
    holder.current?.animate(
      [
        { opacity: 0, transform: "translateY(0.875rem)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 380, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
  }, [pathname]);
  return holder;
}
