"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/** A row of filters, one on at a time; scrolls sideways when it must. */
export function Chips<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  const row = useRef<HTMLDivElement>(null);
  // The chosen one may start, or end up, past the edge of a phone.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the choice changes
  useEffect(() => {
    const box = row.current;
    const on = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!box || !on) return;
    const { left, width } = on.getBoundingClientRect();
    const edge = box.getBoundingClientRect().left;
    box.scrollBy({ left: left - edge - (box.clientWidth - width) / 2 });
  }, [value]);

  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset can't scroll sideways everywhere
    <div
      ref={row}
      role="group"
      aria-label={label}
      className={cn(
        "no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 md:-mx-6 md:px-6 lg:mx-0 lg:px-0.5",
        className,
      )}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "springy h-11 shrink-0 cursor-pointer whitespace-nowrap rounded-full px-5 text-[0.9375rem] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
            o.value === value
              ? "bg-foreground text-background"
              : "bg-foreground/[0.09] text-foreground hover:bg-foreground/[0.15]",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
