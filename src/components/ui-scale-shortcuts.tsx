"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { applyScale, readScale, stepScale } from "@/lib/ui-scale";

/**
 * Ctrl/Cmd + "+" / "-" / "0" resize the interface, like the Spotify app.
 * Our own size replaces the browser's zoom here, so the layout (sidebar,
 * player, menus) is laid out for the new size rather than just magnified.
 */
export function UiScaleShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      let next: number | null = null;
      const current = readScale();
      if (e.key === "=" || e.key === "+" || e.code === "NumpadAdd")
        next = stepScale(current, 1);
      else if (e.key === "-" || e.key === "_" || e.code === "NumpadSubtract")
        next = stepScale(current, -1);
      else if (e.key === "0" || e.code === "Numpad0") next = 1;
      if (next === null) return;
      e.preventDefault();
      applyScale(next);
      toast(`Interface size ${Math.round(next * 100)}%`, {
        id: "ui-scale",
        duration: 1200,
      });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return null;
}
