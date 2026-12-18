import type { LucideIcon } from "lucide-react";
import type { PodcastEpisodeItem } from "@/lib/podcast-track";
import type { Track } from "@/types/track";

/** What was right-clicked. */
export type MenuTarget =
  | {
      kind: "track";
      id: string;
      /** Pass it when known; otherwise the menu loads it. */
      track?: Track;
    }
  | { kind: "album"; id: string }
  | { kind: "artist"; id: string }
  | { kind: "playlist"; id: string }
  | { kind: "mix"; id: string }
  | { kind: "podcast"; id: string }
  | { kind: "episode"; episode: PodcastEpisodeItem }
  /** Any other link: open, open in new tab, copy. */
  | { kind: "link"; href: string }
  /** Empty space: navigation and the page link. */
  | { kind: "page"; selection?: string };

export interface MenuExtras {
  /** "album:<id>" / "track:<id>": adds "Remove from recently played". */
  recentKey?: string;
  /** Adds "Remove from Continue listening" for an episode. */
  continueListening?: boolean;
  /** Extra items placed in their own section (e.g. sidebar pin/move). */
  entries?: MenuEntry[];
}

export type MenuEntry =
  | {
      type: "item";
      id: string;
      label: string;
      icon?: LucideIcon;
      onSelect: () => unknown;
      disabled?: boolean;
      danger?: boolean;
      /** Shows a check (toggle state, e.g. the current sort). */
      checked?: boolean;
    }
  | {
      type: "submenu";
      id: string;
      label: string;
      icon?: LucideIcon;
      entries: MenuEntry[];
      /** Shown in place of entries while they load. */
      loading?: boolean;
      disabled?: boolean;
    }
  | { type: "separator"; id: string }
  | { type: "label"; id: string; label: string };
