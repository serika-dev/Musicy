/**
 * Interface size ("zoom"), like Spotify's: the whole UI is sized in rem, so
 * scaling the root font size scales everything evenly without breaking menu
 * or popover positioning the way CSS zoom does. Kept per device (a laptop
 * and a TV want different sizes), in localStorage.
 */

export const UI_SCALE_KEY = "musicy:ui-scale";
export const UI_SCALES = [0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2] as const;
export const UI_SCALE_EVENT = "musicy:ui-scale";

export function clampScale(n: number): number {
  if (!Number.isFinite(n)) return 1;
  return Math.min(2, Math.max(0.7, Math.round(n * 100) / 100));
}

export function readScale(): number {
  try {
    const raw = localStorage.getItem(UI_SCALE_KEY);
    return raw ? clampScale(Number(raw)) : 1;
  } catch {
    return 1;
  }
}

export function applyScale(scale: number) {
  const s = clampScale(scale);
  // A percentage keeps the visitor's own browser font-size preference.
  document.documentElement.style.fontSize = s === 1 ? "" : `${s * 100}%`;
  try {
    if (s === 1) localStorage.removeItem(UI_SCALE_KEY);
    else localStorage.setItem(UI_SCALE_KEY, String(s));
  } catch {
    // Private mode etc.: still applies for this page view.
  }
  window.dispatchEvent(new CustomEvent(UI_SCALE_EVENT, { detail: s }));
}

/** The next preset up or down from `current`. */
export function stepScale(current: number, dir: 1 | -1): number {
  if (dir > 0) return UI_SCALES.find((s) => s > current + 0.001) ?? 2;
  return [...UI_SCALES].reverse().find((s) => s < current - 0.001) ?? 0.7;
}

/** Runs in <head> before first paint so the page never jumps size. */
export const UI_SCALE_BOOT_SCRIPT = `try{var s=parseFloat(localStorage.getItem(${JSON.stringify(
  UI_SCALE_KEY,
)}));if(s>=0.7&&s<=2&&s!==1)document.documentElement.style.fontSize=s*100+"%"}catch(e){}`;
