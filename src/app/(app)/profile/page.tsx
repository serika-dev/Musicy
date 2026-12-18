"use client";

import {
  Calendar,
  Crown,
  ExternalLink,
  Heart,
  KeyRound,
  Link2,
  ListMusic,
  Mail,
  MoreHorizontal,
  Pencil,
  Settings,
  Shield,
  User,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ChangePasswordDialog } from "@/components/profile/change-password-dialog";
import { EditProfileDialog } from "@/components/profile/edit-profile-dialog";
import { ProfileHeader } from "@/components/profile/profile-header";
import { ArtistCard } from "@/components/shared/artist-card";
import { Carousel, CarouselSlide } from "@/components/shared/carousel";
import { EmptyState } from "@/components/shared/empty-state";
import { MediaCard } from "@/components/shared/media-card";
import { SectionHeader } from "@/components/shared/section-header";
import { TrackListItem } from "@/components/track-list-item";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { useFollowedArtists } from "@/hooks/useFollowedArtists";
import { type Playlist, usePlaylists } from "@/hooks/usePlaylist";
import { useProfile } from "@/hooks/useProfile";
import { useUserFeed } from "@/hooks/useUserFeed";
import type { Track } from "@/types/track";

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString()} ${n === 1 ? one : many}`;

export default function ProfilePage() {
  const { data: session, status, update: updateSession } = useSession();
  const router = useRouter();
  const [editOpen, setEditOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [showAllRecent, setShowAllRecent] = useState(false);

  const signedIn = status === "authenticated";
  const { data: profile, isLoading, error } = useProfile();
  const { data: feed } = useUserFeed();
  const { data: followed } = useFollowedArtists(20, 0);
  const { data: playlistsData } = usePlaylists(true, 50, 0, signedIn);
  const { playTrack, currentTrack, isPlaying } = useMusicPlayer();

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login");
    }
  }, [status, router]);

  const recentTracks: Track[] = feed?.recentlyPlayed ?? [];

  // The feed's top artists come from recent plays (backfilled with followed
  // artists); rank them by how often they show up in what was just played.
  const topArtists = useMemo(() => {
    const list = feed?.topArtists ?? [];
    const plays = new Map<string, number>();
    for (const t of feed?.recentlyPlayed ?? []) {
      if (t.artist?.id)
        plays.set(t.artist.id, (plays.get(t.artist.id) ?? 0) + 1);
    }
    return [...list].sort(
      (a, b) => (plays.get(b.id) ?? 0) - (plays.get(a.id) ?? 0),
    );
  }, [feed]);

  const publicPlaylists = (playlistsData?.playlists ?? []).filter(
    (p) => p.isPublic,
  );
  const followedArtists = followed?.artists ?? [];
  const followedCount = followed?.total ?? followedArtists.length;

  if (status === "loading" || (isLoading && !profile)) {
    return <ProfileSkeleton />;
  }

  if (error) {
    return (
      <EmptyState
        icon={<User />}
        title="Failed to load profile"
        description="Something went wrong while loading your profile."
        action={
          <Button onClick={() => window.location.reload()}>Try again</Button>
        }
      />
    );
  }

  if (!session || !profile) {
    return null;
  }

  const displayName = profile.displayName || profile.username || "User";
  const isAdmin = profile.role === "ADMIN";
  const memberSince = profile.createdAt
    ? new Date(profile.createdAt).toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      })
    : "—";
  const memberSinceShort = profile.createdAt
    ? new Date(profile.createdAt).toLocaleDateString("en-US", {
        month: "short",
        year: "numeric",
      })
    : "—";
  const publicUrl = `/profile/${profile.id}`;

  const copyProfileLink = async () => {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}${publicUrl}`,
      );
      toast.success("Profile link copied");
    } catch {
      toast.error("Couldn't copy the link");
    }
  };

  const playPlaylist = async (e: React.MouseEvent, playlist: Playlist) => {
    e.preventDefault();
    e.stopPropagation();
    const res = await fetch(`/api/playlists/${playlist.id}`);
    if (!res.ok) return;
    const data = await res.json();
    const tracks: Track[] = (data.tracks ?? [])
      .map((pt: { track?: Track }) => pt.track)
      .filter(Boolean);
    if (tracks.length === 0) return;
    playTrack(tracks[0], tracks, {
      type: "playlist",
      id: playlist.id,
      name: playlist.name,
    });
  };

  const visibleRecent = recentTracks.slice(0, showAllRecent ? 10 : 5);

  return (
    <div className="space-y-10 pb-12 md:space-y-12">
      <div>
        <ProfileHeader
          displayName={displayName}
          username={profile.username}
          avatarUrl={profile.avatarUrl}
          bannerUrl={profile.bannerUrl}
          isAdmin={isAdmin}
          isPremium={profile.isPremium}
          onAvatarClick={() => setEditOpen(true)}
          meta={[
            plural(profile._count.playlists, "playlist"),
            plural(profile._count.followers, "follower"),
            `${profile._count.following.toLocaleString()} following`,
          ]}
        />

        {/* Action bar */}
        <div className="flex items-center justify-center gap-3 pt-2 sm:justify-start">
          <Button
            variant="outline"
            className="h-10 rounded-full border-foreground/25 px-5 font-semibold hover:scale-[1.03] hover:border-foreground/60"
            onClick={() => setEditOpen(true)}
          >
            <Pencil className="mr-2 h-4 w-4" />
            Edit profile
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-10 w-10 rounded-full text-muted-foreground hover:text-foreground"
                aria-label="More options"
              >
                <MoreHorizontal className="h-6 w-6" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <DropdownMenuItem onSelect={() => setEditOpen(true)}>
                <Pencil className="mr-2 h-4 w-4" />
                Edit profile
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setPasswordOpen(true)}>
                <KeyRound className="mr-2 h-4 w-4" />
                Change password
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={copyProfileLink}>
                <Link2 className="mr-2 h-4 w-4" />
                Copy link to profile
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={publicUrl}>
                  <ExternalLink className="mr-2 h-4 w-4" />
                  View public profile
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/settings">
                  <Settings className="mr-2 h-4 w-4" />
                  Settings
                </Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* At a glance */}
      <section aria-label="Your library at a glance">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <GlanceTile
            href="/liked-songs"
            icon={<Heart className="h-5 w-5 fill-current" />}
            iconClassName="bg-gradient-to-br from-primary to-primary/40 text-primary-foreground"
            value={profile._count.likedTracks.toLocaleString()}
            label="Liked songs"
          />
          <GlanceTile
            href="/library"
            icon={<ListMusic className="h-5 w-5" />}
            value={profile._count.playlists.toLocaleString()}
            label="Playlists"
          />
          <GlanceTile
            href="/library"
            icon={<Users className="h-5 w-5" />}
            value={followed ? followedCount.toLocaleString() : "—"}
            label="Artists followed"
          />
          <GlanceTile
            icon={<Calendar className="h-5 w-5" />}
            value={memberSinceShort}
            label="Member since"
            small
          />
        </div>
      </section>

      {/* Top artists */}
      {topArtists.length > 0 && (
        <section className="space-y-4 md:space-y-6">
          <SectionHeader
            title="Top artists"
            subtitle="From your recent listening · Only visible to you"
          />
          <Carousel>
            {topArtists.map((artist) => (
              <CarouselSlide key={artist.id}>
                <ArtistCard
                  id={artist.id}
                  name={artist.name}
                  imageUrl={artist.imageUrl}
                />
              </CarouselSlide>
            ))}
          </Carousel>
        </section>
      )}

      {/* Recently played */}
      {recentTracks.length > 0 && (
        <section className="space-y-4">
          <SectionHeader
            title="Recently played"
            subtitle="Only visible to you"
            action={
              recentTracks.length > 5 ? (
                <button
                  type="button"
                  onClick={() => setShowAllRecent((v) => !v)}
                  className="shrink-0 pb-1 text-sm font-semibold text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
                >
                  {showAllRecent ? "Show less" : "Show more"}
                </button>
              ) : undefined
            }
          />
          <div className="-mx-2 sm:-mx-3">
            {visibleRecent.map((track, index) => (
              <TrackListItem
                key={track.id}
                track={track}
                index={index}
                isCurrentTrack={currentTrack?.id === track.id}
                isPlaying={currentTrack?.id === track.id && isPlaying}
                onPlay={() => playTrack(track, recentTracks)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Public playlists */}
      <section className="space-y-4 md:space-y-6">
        <SectionHeader
          title="Public playlists"
          href={publicPlaylists.length > 0 ? "/library" : undefined}
          actionLabel="Your library"
        />
        {publicPlaylists.length > 0 ? (
          <Carousel>
            {publicPlaylists.map((playlist) => (
              <CarouselSlide key={playlist.id}>
                <MediaCard
                  href={`/playlists/${playlist.id}`}
                  title={playlist.name}
                  subtitle={plural(playlist._count?.tracks ?? 0, "song")}
                  imageUrl={playlist.coverImageUrl}
                  onPlay={
                    (playlist._count?.tracks ?? 0) > 0
                      ? (e) => playPlaylist(e, playlist)
                      : undefined
                  }
                />
              </CarouselSlide>
            ))}
          </Carousel>
        ) : (
          <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-border/60 p-5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              {profile._count.playlists > 0
                ? "Your playlists are all private. Make one public to show it here."
                : "Playlists you make public will show up here."}
            </p>
            <Button
              asChild
              variant="secondary"
              size="sm"
              className="rounded-full"
            >
              <Link href="/library">Go to your library</Link>
            </Button>
          </div>
        )}
      </section>

      {/* Following */}
      {followedArtists.length > 0 && (
        <section className="space-y-4 md:space-y-6">
          <SectionHeader
            title="Following"
            subtitle={plural(followedCount, "artist")}
            href="/library"
          />
          <Carousel>
            {followedArtists.map((artist) => (
              <CarouselSlide key={artist.id}>
                <ArtistCard
                  id={artist.id}
                  name={artist.name}
                  imageUrl={artist.imageUrl}
                />
              </CarouselSlide>
            ))}
          </Carousel>
        </section>
      )}

      {/* Account (private) */}
      <section className="space-y-4">
        <SectionHeader title="Account" subtitle="Only visible to you" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <AccountRow icon={<Mail />} label="Email" value={profile.email} />
          <AccountRow
            icon={<User />}
            label="Username"
            value={profile.username ? `@${profile.username}` : "—"}
          />
          <AccountRow
            icon={<Shield />}
            label="Role"
            value={isAdmin ? "Administrator" : "Listener"}
          />
          <AccountRow
            icon={<Crown />}
            label="Plan"
            value={profile.isPremium ? "Premium" : "Free"}
            action={
              <Link
                href="/settings?section=account"
                className="text-xs font-semibold text-primary underline-offset-4 hover:underline"
              >
                {profile.isPremium ? "Manage" : "Upgrade"}
              </Link>
            }
          />
          <AccountRow
            icon={<KeyRound />}
            label="Password"
            value="••••••••"
            action={
              <button
                type="button"
                onClick={() => setPasswordOpen(true)}
                className="text-xs font-semibold text-primary underline-offset-4 hover:underline"
              >
                Change
              </button>
            }
          />
          <AccountRow
            icon={<Calendar />}
            label="Member since"
            value={memberSince}
          />
        </div>
      </section>

      <EditProfileDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        profile={profile}
        onSaved={() => updateSession()}
      />
      <ChangePasswordDialog
        open={passwordOpen}
        onOpenChange={setPasswordOpen}
      />
    </div>
  );
}

function GlanceTile({
  href,
  icon,
  iconClassName,
  value,
  label,
  small = false,
}: {
  href?: string;
  icon: ReactNode;
  iconClassName?: string;
  value: string;
  label: string;
  small?: boolean;
}) {
  const body = (
    <>
      <div
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${
          iconClassName ?? "bg-foreground/[0.08] text-foreground/80"
        }`}
      >
        {icon}
      </div>
      <div className="min-w-0 max-w-full">
        <div
          className={`truncate font-black tabular-nums tracking-tight ${
            small ? "text-base sm:text-lg" : "text-xl sm:text-2xl"
          }`}
        >
          {value}
        </div>
        <div className="truncate text-xs text-muted-foreground">{label}</div>
      </div>
    </>
  );
  const className =
    "flex flex-col items-start gap-3 rounded-xl bg-foreground/[0.05] p-3 sm:flex-row sm:items-center sm:p-4";
  return href ? (
    <Link
      href={href}
      className={`${className} transition-colors hover:bg-foreground/[0.09] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
    >
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

function AccountRow({
  icon,
  label,
  value,
  action,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border/60 p-4">
      <div className="text-muted-foreground [&_svg]:h-4 [&_svg]:w-4">
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="truncate text-sm font-medium">{value}</div>
      </div>
      {action}
    </div>
  );
}

function ProfileSkeleton() {
  return (
    <div className="space-y-10" aria-busy="true">
      <span className="sr-only">Loading profile</span>
      <div className="-mx-4 -mt-4 bg-gradient-to-b from-primary/20 to-transparent px-4 pb-6 pt-14 md:-mx-6 md:-mt-6 md:px-6 md:pt-20 lg:-mx-8 lg:px-8 lg:pt-28">
        <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-end sm:gap-7">
          <div className="h-36 w-36 shrink-0 animate-pulse rounded-full bg-foreground/10 sm:h-44 sm:w-44 lg:h-56 lg:w-56" />
          <div className="flex w-full flex-col items-center gap-3 sm:items-start">
            <div className="h-4 w-16 animate-pulse rounded bg-foreground/10" />
            <div className="h-12 w-3/4 max-w-md animate-pulse rounded bg-foreground/10 lg:h-20" />
            <div className="h-4 w-52 animate-pulse rounded bg-foreground/10" />
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {["a", "b", "c", "d"].map((k) => (
          <div
            key={k}
            className="h-[4.75rem] animate-pulse rounded-xl bg-foreground/[0.05]"
          />
        ))}
      </div>
    </div>
  );
}
