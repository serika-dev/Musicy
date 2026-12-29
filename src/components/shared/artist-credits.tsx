"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, type MouseEvent } from "react";
import { type ArtistCredit, creditsFromLegacy } from "@/lib/artist-credits";
import { cn } from "@/lib/utils";

type MiniArtist = { id: string; name: string; imageUrl?: string | null; verified?: boolean };

export interface CreditSource {
  credits?: ArtistCredit[] | null;
  artist?: MiniArtist | null;
  featuredArtists?: MiniArtist[] | null;
}

/** Ordered credits for anything with credits, or the old artist + featured. */
export function creditsFor(src: CreditSource | null | undefined): ArtistCredit[] {
  if (!src) return [];
  if (src.credits && src.credits.length > 0) return src.credits;
  return creditsFromLegacy(src.artist ?? null, src.featuredArtists ?? []);
}

/** "A, B & C" as plain text (for titles, toasts, media metadata). */
export function creditsText(src: CreditSource | null | undefined): string {
  return creditsFor(src)
    .map((c) => `${c.artist.name}${c.joinPhrase}`)
    .join("")
    .trim();
}

interface ArtistCreditsProps {
  source: CreditSource | null | undefined;
  className?: string;
  linkClassName?: string;
  /**
   * Inside another link (a card): render links as role="link" spans that
   * navigate on click, since <a> inside <a> isn't allowed.
   */
  nested?: boolean;
  /** Stop clicks reaching a clickable row (track rows play on click). */
  stopPropagation?: boolean;
  /** An artist's page was opened. */
  onFollow?: (e: MouseEvent) => void;
}

/**
 * Every credited artist as its own link, joined exactly as credited:
 * "Snoop Dogg, Ado, Tori Kelly & Satoshi Fujihara", "A feat. B".
 */
export function ArtistCredits({
  source,
  className,
  linkClassName = "hover:text-foreground hover:underline",
  nested = false,
  stopPropagation = true,
  onFollow,
}: ArtistCreditsProps) {
  const router = useRouter();
  const credits = creditsFor(source);
  if (credits.length === 0) return null;
  return (
    <span className={cn("min-w-0", className)}>
      {credits.map((c, i) => (
        <Fragment key={`${c.artist.id}:${c.role}:${i}`}>
          {nested ? (
            // biome-ignore lint/a11y/useSemanticElements: a real <a> can't sit inside the card's link
            <span
              role="link"
              tabIndex={0}
              className={cn("cursor-pointer", linkClassName)}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                router.push(`/artists/${c.artist.id}`);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  e.stopPropagation();
                  router.push(`/artists/${c.artist.id}`);
                }
              }}
            >
              {c.artist.name}
            </span>
          ) : (
            <Link
              href={`/artists/${c.artist.id}`}
              className={linkClassName}
              onClick={(e) => {
                if (stopPropagation) e.stopPropagation();
                onFollow?.(e);
              }}
            >
              {c.artist.name}
            </Link>
          )}
          {c.joinPhrase && <span>{c.joinPhrase}</span>}
        </Fragment>
      ))}
    </span>
  );
}
