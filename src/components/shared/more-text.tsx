"use client";

import { useEffect, useRef, useState } from "react";

/** A few lines of text, with a button for the rest only when there is a rest. */
export function MoreText({ children }: { children: string }) {
  const text = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);

  useEffect(() => {
    const el = text.current;
    if (!el || open) return;
    const measure = () => setLong(el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [open]);

  return (
    <div className="max-w-3xl">
      <p
        ref={text}
        className={`whitespace-pre-line break-words text-[0.9375rem] leading-relaxed text-muted-foreground ${open ? "" : "line-clamp-4"}`}
      >
        {children}
      </p>
      {(long || open) && (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="min-h-11 rounded text-sm font-semibold text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-foreground/70"
        >
          {open ? "Show less" : "Show more"}
        </button>
      )}
    </div>
  );
}
