"use client";

import { Crown, Pencil, Shield } from "lucide-react";
import type { ReactNode } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useArtworkColor } from "@/hooks/useArtworkColor";

interface ProfileHeaderProps {
  displayName: string;
  username?: string;
  avatarUrl?: string;
  bannerUrl?: string;
  isAdmin?: boolean;
  isPremium?: boolean;
  /** Short facts under the name ("12 playlists", "3 followers"…). */
  meta: ReactNode[];
  /** Makes the avatar a button (e.g. to open the edit dialog). */
  onAvatarClick?: () => void;
}

export function initialsFor(name?: string, fallback?: string) {
  if (name?.trim()) {
    return name
      .trim()
      .split(/\s+/)
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  }
  return fallback?.[0]?.toUpperCase() || "?";
}

/**
 * Spotify-style profile hero: banner (or a wash tinted from the avatar),
 * a large round avatar and the name set big, fading into the page.
 */
export function ProfileHeader({
  displayName,
  username,
  avatarUrl,
  bannerUrl,
  isAdmin,
  isPremium,
  meta,
  onAvatarClick,
}: ProfileHeaderProps) {
  const tint = useArtworkColor(avatarUrl || bannerUrl);
  const wash = tint
    ? `color-mix(in srgb, ${tint} 60%, transparent)`
    : "hsl(var(--primary) / 0.35)";

  const avatar = (
    <Avatar className="h-36 w-36 shadow-[0_8px_40px_rgba(0,0,0,0.55)] sm:h-44 sm:w-44 lg:h-56 lg:w-56">
      <AvatarImage src={avatarUrl || ""} alt="" className="object-cover" />
      <AvatarFallback className="bg-secondary text-5xl font-black text-muted-foreground lg:text-7xl">
        {initialsFor(displayName, username)}
      </AvatarFallback>
    </Avatar>
  );

  return (
    <section
      className="relative -mx-4 -mt-4 overflow-hidden md:-mx-6 md:-mt-6 lg:-mx-8"
      style={{
        background: `linear-gradient(180deg, ${wash} 0%, transparent 100%)`,
      }}
    >
      {bannerUrl && (
        <>
          {/* biome-ignore lint/performance/noImgElement: user-uploaded banner from arbitrary hosts */}
          <img
            src={bannerUrl}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-background via-background/55 to-background/5"
          />
        </>
      )}

      <div className="relative px-4 pb-6 pt-14 md:px-6 md:pt-20 lg:px-8 lg:pt-28">
        <div className="flex flex-col items-center gap-5 text-center sm:flex-row sm:items-end sm:gap-7 sm:text-left">
          {onAvatarClick ? (
            <button
              type="button"
              onClick={onAvatarClick}
              className="group relative shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              aria-label="Choose photo"
            >
              {avatar}
              <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 rounded-full bg-black/60 text-sm font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
                <Pencil
                  className="h-8 w-8 lg:h-12 lg:w-12"
                  aria-hidden="true"
                />
                Choose photo
              </span>
            </button>
          ) : (
            <div className="shrink-0">{avatar}</div>
          )}

          <div className="min-w-0 max-w-full flex-1 space-y-2 sm:space-y-3">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <span className="text-sm font-medium text-foreground/85">
                Profile
              </span>
              {isAdmin && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/20 px-2 py-0.5 text-[0.6875rem] font-bold uppercase tracking-wide text-primary">
                  <Shield className="h-3 w-3" aria-hidden="true" />
                  Admin
                </span>
              )}
              {isPremium && (
                <span className="inline-flex items-center gap-1 rounded-full bg-yellow-500/15 px-2 py-0.5 text-[0.6875rem] font-bold uppercase tracking-wide text-yellow-500">
                  <Crown className="h-3 w-3" aria-hidden="true" />
                  Premium
                </span>
              )}
            </div>
            <h1 className="break-words text-4xl font-black leading-[1.02] tracking-tight [overflow-wrap:anywhere] sm:text-6xl lg:text-8xl">
              {displayName}
            </h1>
            <p className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-sm text-foreground/75 sm:justify-start">
              {username && (
                <span className="font-semibold text-foreground">
                  @{username}
                </span>
              )}
              {meta.map((m, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: static ordered facts
                <span key={i} className="inline-flex items-center gap-1.5">
                  {(username || i > 0) && (
                    <span aria-hidden="true" className="text-foreground/50">
                      •
                    </span>
                  )}
                  {m}
                </span>
              ))}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
