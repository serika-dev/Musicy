"use client";

import { Search, X } from "lucide-react";
import { useRef } from "react";
import { cn } from "@/lib/utils";

/** The one search box: searches as you type, and clears with a tap or Escape. */
export function SearchField({
  value,
  onChange,
  label,
  autoFocus = false,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  /** Shown as the hint and read out as the name. */
  label: string;
  autoFocus?: boolean;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const clear = () => {
    onChange("");
    input.current?.focus();
  };
  return (
    <div className={cn("relative w-full", className)}>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground"
      />
      <input
        ref={input}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value) {
            e.preventDefault();
            clear();
          }
        }}
        placeholder={label}
        aria-label={label}
        // biome-ignore lint/a11y/noAutofocus: only where searching is all the page is for
        autoFocus={autoFocus}
        enterKeyHint="search"
        className="h-12 w-full rounded-full bg-foreground/[0.08] pl-12 pr-12 text-base outline-none transition-colors placeholder:text-muted-foreground hover:bg-foreground/[0.11] focus:bg-foreground/[0.12] focus-visible:ring-2 focus-visible:ring-foreground/70 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={clear}
          aria-label="Clear search"
          className="absolute right-0.5 top-0.5 flex size-11 items-center justify-center rounded-full text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-foreground/70"
        >
          <X className="size-5" />
        </button>
      )}
    </div>
  );
}
