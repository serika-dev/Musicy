"use client";

import { Check, ChevronRight, Loader2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { MenuEntry } from "./types";

export type MenuAnchor = { x: number; y: number } | { rect: DOMRect };

const EDGE = 8;
const HOVER_DELAY = 140;

function actionable(e: MenuEntry): boolean {
  return (e.type === "item" || e.type === "submenu") && !e.disabled;
}

/** Drop separators left leading, trailing or doubled by optional sections. */
export function tidy(entries: MenuEntry[]): MenuEntry[] {
  const out: MenuEntry[] = [];
  for (const e of entries) {
    if (
      e.type === "separator" &&
      (out.length === 0 || out[out.length - 1].type === "separator")
    )
      continue;
    out.push(e);
  }
  while (out.length > 0 && out[out.length - 1].type === "separator") out.pop();
  return out;
}

interface MenuSurfaceProps {
  entries: MenuEntry[];
  anchor: MenuAnchor;
  label: string;
  /** Close the whole menu. */
  onClose: () => void;
  /** Submenus: hand keyboard focus back to the parent. */
  onBack?: () => void;
  /** Opened from the keyboard: highlight the first item straight away. */
  focusFirst?: boolean;
}

interface OpenSub {
  index: number;
  rect: DOMRect;
  viaKeyboard: boolean;
}

/**
 * One level of the custom context menu. Submenus render as siblings (not
 * children) so they are never clipped by this level's scroll area.
 */
export function MenuSurface({
  entries,
  anchor,
  label,
  onClose,
  onBack,
  focusFirst = false,
}: MenuSurfaceProps) {
  const ref = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const hoverTimer = useRef<number | undefined>(undefined);
  const [pos, setPos] = useState<{
    left: number;
    top: number;
    origin: string;
  } | null>(null);
  const [active, setActive] = useState(-1);
  const [sub, setSub] = useState<OpenSub | null>(null);

  // Place the menu at the pointer (or beside its parent item), flipping it
  // to stay on screen. Re-measured when the entries change (e.g. loaded).
  // biome-ignore lint/correctness/useExhaustiveDependencies: entries change the size
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width: w, height: h } = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left: number;
    let top: number;
    let ox = "left";
    let oy = "top";
    if ("rect" in anchor) {
      left = anchor.rect.right - 2;
      if (left + w > vw - EDGE) {
        left = anchor.rect.left - w + 2;
        ox = "right";
      }
      top = anchor.rect.top - 4;
    } else {
      left = anchor.x;
      top = anchor.y;
      if (left + w > vw - EDGE) {
        left = anchor.x - w;
        ox = "right";
      }
      if (top + h > vh - EDGE) {
        top = anchor.y - h;
        oy = "bottom";
      }
    }
    left = Math.max(EDGE, Math.min(left, vw - w - EDGE));
    top = Math.max(EDGE, Math.min(top, vh - h - EDGE));
    setPos({ left, top, origin: `${oy} ${ox}` });
  }, [anchor, entries]);

  // Focus once placed. Only the first time: later entry updates must not
  // steal focus or move the highlight. (Placement runs in a layout effect,
  // before paint, so the unplaced first frame is never seen.)
  const focused = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: first placement only
  useEffect(() => {
    if (!pos || focused.current) return;
    focused.current = true;
    ref.current?.focus({ preventScroll: true });
    if (focusFirst) {
      const first = entries.findIndex(actionable);
      if (first >= 0) setActive(first);
    }
  }, [pos]);

  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);

  const openSubmenu = (index: number, viaKeyboard: boolean) => {
    const el = itemRefs.current[index];
    if (!el) return;
    setSub({ index, rect: el.getBoundingClientRect(), viaKeyboard });
  };

  const select = (index: number, viaKeyboard: boolean) => {
    const entry = entries[index];
    if (!entry || !actionable(entry)) return;
    if (entry.type === "submenu") {
      openSubmenu(index, viaKeyboard);
      return;
    }
    if (entry.type !== "item") return;
    onClose();
    try {
      const result = entry.onSelect();
      if (result instanceof Promise) {
        result.catch((e: unknown) =>
          toast.error(e instanceof Error ? e.message : "Something went wrong"),
        );
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong");
    }
  };

  const move = (dir: 1 | -1 | "first" | "last") => {
    const indices = entries.flatMap((e, i) => (actionable(e) ? [i] : []));
    if (indices.length === 0) return;
    let next: number;
    if (dir === "first") next = indices[0];
    else if (dir === "last") next = indices[indices.length - 1];
    else {
      const at = indices.indexOf(active);
      next =
        at < 0
          ? dir > 0
            ? indices[0]
            : indices[indices.length - 1]
          : indices[(at + dir + indices.length) % indices.length];
    }
    setActive(next);
    setSub(null);
    itemRefs.current[next]?.scrollIntoView({ block: "nearest" });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    switch (e.key) {
      case "ArrowDown":
        move(1);
        break;
      case "ArrowUp":
        move(-1);
        break;
      case "Home":
        move("first");
        break;
      case "End":
        move("last");
        break;
      case "ArrowRight":
        if (entries[active]?.type === "submenu") openSubmenu(active, true);
        break;
      case "ArrowLeft":
        if (onBack) onBack();
        break;
      case "Escape":
        if (onBack) onBack();
        else onClose();
        break;
      case "Enter":
      case " ":
        if (active >= 0) select(active, true);
        break;
      case "Tab":
        onClose();
        break;
      default:
        return;
    }
    e.preventDefault();
    e.stopPropagation();
  };

  const subEntry = sub ? entries[sub.index] : undefined;

  return (
    <>
      <div
        ref={ref}
        role="menu"
        aria-label={label}
        tabIndex={-1}
        data-ctx-menu=""
        onKeyDown={onKeyDown}
        onMouseLeave={() => {
          window.clearTimeout(hoverTimer.current);
          if (!sub) setActive(-1);
        }}
        style={{
          left: pos?.left ?? 0,
          top: pos?.top ?? 0,
          transformOrigin: pos?.origin,
          // The global :focus-visible ring is unlayered, so it beats utilities.
          outline: "none",
        }}
        className={cn(
          "fixed z-[200] min-w-[13.5rem] max-w-[20rem] overflow-y-auto overscroll-contain rounded-md border border-white/[0.06] bg-popover p-1 text-popover-foreground outline-none",
          "max-h-[calc(100dvh-16px)] shadow-[0_16px_24px_rgba(0,0,0,0.3),0_6px_8px_rgba(0,0,0,0.2)]",
          "animate-in fade-in-0 zoom-in-95 duration-100",
        )}
      >
        {entries.map((entry, i) => {
          if (entry.type === "separator")
            return (
              <hr
                key={entry.id}
                className="mx-1 my-1 h-px border-0 bg-white/10"
              />
            );
          if (entry.type === "label")
            return (
              <div
                key={entry.id}
                className="truncate px-3 pb-1 pt-2 text-[0.6875rem] font-semibold uppercase tracking-wider text-muted-foreground"
              >
                {entry.label}
              </div>
            );
          const Icon = entry.icon;
          const isActive = active === i;
          const isOpen = sub?.index === i;
          return (
            <button
              key={entry.id}
              ref={(el) => {
                itemRefs.current[i] = el;
              }}
              type="button"
              role="menuitem"
              tabIndex={-1}
              aria-disabled={entry.disabled || undefined}
              aria-haspopup={entry.type === "submenu" ? "menu" : undefined}
              aria-expanded={entry.type === "submenu" ? isOpen : undefined}
              data-active={isActive || isOpen || undefined}
              onMouseEnter={() => {
                setActive(i);
                window.clearTimeout(hoverTimer.current);
                hoverTimer.current = window.setTimeout(() => {
                  if (entry.type === "submenu" && !entry.disabled)
                    openSubmenu(i, false);
                  else setSub(null);
                }, HOVER_DELAY);
              }}
              onClick={() => select(i, false)}
              className={cn(
                "flex h-10 w-full items-center gap-3 rounded-sm px-3 text-left text-sm outline-none transition-colors",
                "data-[active]:bg-white/10",
                entry.disabled
                  ? "cursor-default text-muted-foreground/60"
                  : entry.type === "item" && entry.danger
                    ? "text-foreground data-[active]:text-red-300"
                    : "text-foreground",
              )}
            >
              {Icon ? (
                <Icon
                  className={cn(
                    "h-4 w-4 shrink-0",
                    entry.disabled
                      ? "text-muted-foreground/50"
                      : "text-muted-foreground",
                  )}
                  aria-hidden
                />
              ) : null}
              <span className="min-w-0 flex-1 truncate">{entry.label}</span>
              {entry.type === "item" && entry.checked && (
                <Check className="h-4 w-4 shrink-0 text-primary" aria-hidden />
              )}
              {entry.type === "submenu" && (
                <ChevronRight
                  className="-mr-1 h-4 w-4 shrink-0 text-muted-foreground"
                  aria-hidden
                />
              )}
            </button>
          );
        })}
      </div>

      {sub && subEntry?.type === "submenu" && (
        <MenuSurface
          key={subEntry.id}
          label={subEntry.label}
          anchor={{ rect: sub.rect }}
          focusFirst={sub.viaKeyboard}
          onClose={onClose}
          onBack={() => {
            setSub(null);
            ref.current?.focus({ preventScroll: true });
          }}
          entries={
            subEntry.loading
              ? [
                  {
                    type: "item",
                    id: "loading",
                    label: "Loading…",
                    icon: Loader2,
                    disabled: true,
                    onSelect: () => {},
                  },
                ]
              : subEntry.entries.length > 0
                ? subEntry.entries
                : [
                    {
                      type: "item",
                      id: "empty",
                      label: "Nothing here yet",
                      disabled: true,
                      onSelect: () => {},
                    },
                  ]
          }
        />
      )}
    </>
  );
}
