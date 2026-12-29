"use client";

import { useSyncExternalStore } from "react";
import type { Track } from "@/types/track";

/**
 * Dragging a song onto a playlist in the sidebar. Rows spread `songDrag(track)`;
 * the sidebar listens with `useSongDragging()` and reads the drop.
 */
const MIME = "application/x-musicy-song";

let dragging = false;
const listeners = new Set<() => void>();
function setDragging(on: boolean) {
  if (dragging === on) return;
  dragging = on;
  for (const tell of listeners) tell();
}

/** The little label that follows the pointer. */
function ghost(title: string): HTMLElement {
  const el = document.createElement("div");
  el.textContent = title;
  el.style.cssText =
    "position:fixed;top:-100px;left:0;max-width:16rem;padding:.5rem .875rem;border-radius:999px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font:600 .8125rem var(--font-geist-sans),system-ui,sans-serif;color:#fff;background:#26262b";
  document.body.append(el);
  return el;
}

export function songDrag(track: Track) {
  return {
    // Mouse only: a long press on a touch screen opens the song's menu.
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      e.currentTarget.draggable = e.pointerType === "mouse" && !track.podcast;
    },
    onDragStart: (e: React.DragEvent<HTMLElement>) => {
      if (!e.currentTarget.draggable) return;
      e.dataTransfer.effectAllowed = "copy";
      e.dataTransfer.setData(
        MIME,
        JSON.stringify({ id: track.id, title: track.title }),
      );
      const label = ghost(track.title);
      e.dataTransfer.setDragImage(label, -12, -4);
      const done = () => {
        window.removeEventListener("dragend", done, true);
        window.removeEventListener("drop", done);
        setDragging(false);
      };
      window.addEventListener("dragend", done, true);
      window.addEventListener("drop", done);
      // The page must not change while the browser is still starting the drag.
      setTimeout(() => {
        label.remove();
        setDragging(true);
      });
    },
  };
}

export const carriesSong = (e: React.DragEvent) =>
  e.dataTransfer.types.includes(MIME);

export function droppedSong(
  e: React.DragEvent,
): { id: string; title: string } | null {
  try {
    const song = JSON.parse(e.dataTransfer.getData(MIME));
    return typeof song?.id === "string" ? song : null;
  } catch {
    return null;
  }
}

const subscribe = (onChange: () => void) => {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
};

/** True while a song is being dragged anywhere on the page. */
export const useSongDragging = () =>
  useSyncExternalStore(
    subscribe,
    () => dragging,
    () => false,
  );
