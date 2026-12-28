"use client";

import { Crown, Pencil, Shield } from "lucide-react";
import type { ReactNode } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { artworkUrl } from "@/lib/image-url";

interface ProfileHeaderProps {
  displayName: string;
  username?: string;
  avatarUrl?: string;
  bannerUrl?: string;
  isAdmin?: boolean;
  isPremium?: boolean;
  /** Short facts under the name ("12 playlists", "3 followers"…). */
  meta: ReactNode[];
  /** Buttons under the name. */
  actions?: ReactNode;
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
 * The top of a profile: a round picture and a big name, on the picture's own
 * colours (or the banner). Goes inside an ArtPage, which supplies them.
 */
export function ProfileHeader({
  displayName,
  username,
  avatarUrl,
  bannerUrl,
  isAdmin,
  isPremium,
  meta,
  actions,
  onAvatarClick,
}: ProfileHeaderProps) {
  const avatar = (
    <Avatar className="h-36 w-36 shadow-[0_8px_40px_rgba(0,0,0,0.55)] sm:h-44 sm:w-44 lg:h-56 lg:w-56">
      <AvatarImage
        src={artworkUrl(avatarUrl, 640) ?? ""}
        alt=""
        className="object-cover"
      />
      <AvatarFallback className="bg-[var(--art-glass)] text-5xl font-black text-[var(--art-accent)] lg:text-7xl">
        {initialsFor(displayName, username)}
      </AvatarFallback>
    </Avatar>
  );

  return (
    <section className="relative -mx-4 -mt-4 overflow-hidden md:-mx-6 md:-mt-6 lg:-mx-8">
      {bannerUrl ? (
        <div
          aria-hidden="true"
          className="absolute inset-0 [mask-image:linear-gradient(180deg,#000_45%,transparent)]"
        >
          {/* biome-ignore lint/performance/noImgElement: user-uploaded banner from arbitrary hosts */}
          <img
            src={bannerUrl}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(0_0_0/0.35),color-mix(in_srgb,var(--art-bg)_72%,transparent)_70%)]" />
        </div>
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(90%_110%_at_20%_0%,color-mix(in_srgb,var(--art-accent)_36%,transparent),transparent)] [mask-image:linear-gradient(180deg,#000_45%,transparent)]"
        />
      )}

      <div className="relative px-4 pt-[calc(3.5rem+env(safe-area-inset-top))] md:px-6 md:pt-20 lg:px-8 lg:pt-28">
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
            <h1 className="break-words text-art mx-auto w-fit max-w-full pb-1 text-[2.5rem] font-black leading-[1.05] tracking-tight [overflow-wrap:anywhere] sm:mx-0 sm:text-6xl lg:text-[clamp(3rem,5.6vw,6rem)]">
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
            {actions && (
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2 sm:justify-start">
                {actions}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/** Holds the header's shape while the profile loads. */
export function ProfileHeaderSkeleton() {
  return (
    <div
      aria-busy="true"
      className="flex animate-pulse flex-col items-center gap-5 pt-[calc(2.5rem+env(safe-area-inset-top))] sm:flex-row sm:items-end sm:gap-7 md:pt-14 lg:pt-22"
    >
      <span className="sr-only">Loading profile</span>
      <div className="h-36 w-36 shrink-0 rounded-full bg-foreground/10 sm:h-44 sm:w-44 lg:h-56 lg:w-56" />
      <div className="flex w-full flex-col items-center gap-3 sm:items-start">
        <div className="h-12 w-3/4 max-w-md rounded-xl bg-foreground/10 lg:h-20" />
        <div className="h-4 w-52 rounded bg-foreground/10" />
        <div className="h-12 w-40 rounded-full bg-foreground/10" />
      </div>
    </div>
  );
}
