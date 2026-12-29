/**
 * The full player on a computer grows out of the docked one and shrinks back
 * into it, while the cover flies between its two places.
 */
const OPEN_MS = 520;
const CLOSE_MS = 480;
const EASE = "cubic-bezier(0.32, 0.72, 0, 1)";
/** Leaving, it is seen to go: a softer start than arriving. */
const EASE_OUT = "cubic-bezier(0.5, 0.05, 0.1, 1)";

const still = () =>
  document.documentElement.hasAttribute("data-calm") ||
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Everything but the docked player, as a clip of the full one. */
function dockClip(): string {
  const dock = document
    .querySelector("[data-player-dock]")
    ?.getBoundingClientRect();
  if (!dock?.width) return "inset(100% 0 0 0 round 0.75rem)";
  return `inset(${dock.top}px ${window.innerWidth - dock.right}px ${window.innerHeight - dock.bottom}px ${dock.left}px round 0.75rem)`;
}

/** A square cover flying between the big one and the one in the dock. */
function fly(page: HTMLElement, closing: boolean) {
  const big = page.querySelector<HTMLElement>("[data-player-cover]");
  const small = document.querySelector<HTMLElement>("[data-dock-cover]");
  const src = small?.querySelector("img")?.src;
  const to = small?.getBoundingClientRect();
  const from = big?.getBoundingClientRect();
  if (!src || !to?.width || !from?.width) return;

  const side = Math.min(from.width, from.height) * 0.8;
  const cover = document.createElement("img");
  // The big picture is on screen already, so it costs nothing to show again.
  // The songs beside it are in there too, out of sight.
  const shown = big?.querySelector<HTMLImageElement>(
    ".deck-card:not([inert]) img",
  );
  cover.src = shown?.currentSrc || src;
  cover.alt = "";
  cover.setAttribute("aria-hidden", "true");
  cover.style.cssText = `position:fixed;left:0;top:0;width:${side}px;height:${side}px;object-fit:cover;z-index:60;pointer-events:none;transform-origin:0 0;will-change:transform,opacity`;
  document.body.append(cover);

  const scale = to.width / side;
  const large = {
    transform: `translate(${from.left + (from.width - side) / 2}px, ${from.top + (from.height - side) / 2}px)`,
    borderRadius: "1.5rem",
  };
  const docked = {
    transform: `translate(${to.left}px, ${to.top}px) scale(${scale})`,
    borderRadius: `${8 / scale}px`,
  };
  const duration = closing ? CLOSE_MS : OPEN_MS;
  cover.animate(closing ? [large, docked] : [docked, large], {
    duration,
    easing: closing ? EASE_OUT : EASE,
    fill: "both",
  });
  // By the clock, apart from the movement, or the easing would rush it.
  cover.animate(
    closing
      ? [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1 }]
      : [{ opacity: 1 }, { opacity: 1, offset: 0.35 }, { opacity: 0 }],
    { duration, fill: "both" },
  );
  // Not left to the animation's own end, which never comes in a hidden tab.
  setTimeout(() => cover.remove(), closing ? CLOSE_MS : OPEN_MS);
}

export function growPlayer(page: HTMLElement) {
  if (still()) return;
  page.animate(
    [{ clipPath: dockClip() }, { clipPath: "inset(0 0 0 0 round 0)" }],
    { duration: OPEN_MS, easing: EASE },
  );
  page.firstElementChild?.animate(
    [{ opacity: 0 }, { opacity: 0, offset: 0.15 }, { opacity: 1 }],
    { duration: OPEN_MS, easing: "ease-out" },
  );
  fly(page, false);
}

/** Resolves when the full player can be taken away. */
export function shrinkPlayer(page: HTMLElement): Promise<void> {
  if (still()) return Promise.resolve();
  page.animate(
    [{ clipPath: "inset(0 0 0 0 round 0)" }, { clipPath: dockClip() }],
    { duration: CLOSE_MS, easing: EASE_OUT, fill: "forwards" },
  );
  // Over the docked player at the end, which then takes its place.
  page.animate([{ opacity: 1 }, { opacity: 1, offset: 0.65 }, { opacity: 0 }], {
    duration: CLOSE_MS,
    fill: "forwards",
  });
  page.firstElementChild?.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: CLOSE_MS * 0.6,
    easing: "ease-out",
    fill: "forwards",
  });
  fly(page, true);
  return new Promise((done) => setTimeout(done, CLOSE_MS));
}
