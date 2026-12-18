"use client";

import { Minus, Plus, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import {
  applyScale,
  readScale,
  stepScale,
  UI_SCALE_EVENT,
  UI_SCALES,
} from "@/lib/ui-scale";

/** Settings → Appearance: interface size, with the same steps as the shortcuts. */
export function InterfaceSizeControl() {
  const [scale, setScale] = useState(1);
  const [mod, setMod] = useState("Ctrl");

  useEffect(() => {
    setScale(readScale());
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setMod("⌘");
    const onChange = (e: Event) =>
      setScale((e as CustomEvent<number>).detail ?? readScale());
    window.addEventListener(UI_SCALE_EVENT, onChange);
    return () => window.removeEventListener(UI_SCALE_EVENT, onChange);
  }, []);

  const set = (s: number) => {
    setScale(s);
    applyScale(s);
  };
  const index = Math.max(
    0,
    UI_SCALES.findIndex((s) => Math.abs(s - scale) < 0.001),
  );

  return (
    <div className="space-y-3 py-4 first:pt-0">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium">Interface size</p>
          <p className="text-[0.8125rem] text-muted-foreground">
            Make everything bigger or smaller on this device. Shortcut:{" "}
            <kbd className="rounded bg-secondary px-1 text-xs">{mod} +</kbd>{" "}
            <kbd className="rounded bg-secondary px-1 text-xs">{mod} −</kbd>{" "}
            <kbd className="rounded bg-secondary px-1 text-xs">{mod} 0</kbd>
          </p>
        </div>
        <span className="shrink-0 text-sm font-semibold tabular-nums">
          {Math.round(scale * 100)}%
        </span>
      </div>
      <div className="flex items-center gap-3">
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-8 w-8 shrink-0 rounded-full"
          aria-label="Smaller"
          disabled={scale <= UI_SCALES[0]}
          onClick={() => set(stepScale(scale, -1))}
        >
          <Minus className="h-4 w-4" />
        </Button>
        <Slider
          min={0}
          max={UI_SCALES.length - 1}
          step={1}
          value={[index]}
          onValueChange={([i]) => set(UI_SCALES[i] ?? 1)}
          aria-label="Interface size"
          className="flex-1"
        />
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="h-8 w-8 shrink-0 rounded-full"
          aria-label="Bigger"
          disabled={scale >= UI_SCALES[UI_SCALES.length - 1]}
          onClick={() => set(stepScale(scale, 1))}
        >
          <Plus className="h-4 w-4" />
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="shrink-0 rounded-full"
          disabled={scale === 1}
          onClick={() => set(1)}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset
        </Button>
      </div>
    </div>
  );
}
