"use client";

import { useQuery } from "@tanstack/react-query";
import { ListMusic, Settings, User } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { ArtPage } from "@/components/art-page";
import {
  ProfileHeader,
  ProfileHeaderSkeleton,
} from "@/components/profile/profile-header";
import { EmptyState } from "@/components/shared/empty-state";
import { MediaCard } from "@/components/shared/media-card";
import { SectionHeader } from "@/components/shared/section-header";
import { MEDIA_GRID, MediaGridSkeleton } from "@/components/shared/skeletons";
import { Button } from "@/components/ui/button";
import { usePlayPlaylist } from "@/hooks/usePlayPlaylist";

interface PublicProfile {
  id: string;
  username?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  isPremium: boolean;
  role: string;
  createdAt: string;
  _count: { playlists: number };
}

interface PublicPlaylist {
  id: string;
  name: string;
  coverImageUrl?: string | null;
  _count: { tracks: number };
}

function useJson<T>(url: string) {
  return useQuery<T>({
    queryKey: [url],
    queryFn: async () => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`${url} answered ${res.status}`);
      return res.json();
    },
  });
}

export default function UserProfilePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: session } = useSession();
  const {
    data: profile,
    isLoading,
    error,
  } = useJson<PublicProfile>(`/api/users/${id}`);
  const lists = useJson<{ playlists: PublicPlaylist[] }>(
    `/api/users/${id}/playlists?limit=50`,
  );
  const play = usePlayPlaylist();
  const own = session?.user?.id === id;

  if (isLoading) return <ProfileHeaderSkeleton />;

  if (error || !profile) {
    return (
      <EmptyState
        icon={<User />}
        title="Profile not found"
        description="This person isn't on Musicy, or their account is gone."
        action={<Button onClick={() => router.back()}>Go back</Button>}
      />
    );
  }

  const name = profile.displayName || profile.username || "Listener";
  const playlists = lists.data?.playlists ?? [];
  const count = profile._count.playlists;

  return (
    <ArtPage
      artwork={profile.avatarUrl}
      menu={{ kind: "page" }}
      className="space-y-8 pb-6 lg:space-y-12"
    >
      <ProfileHeader
        displayName={name}
        username={profile.username ?? undefined}
        avatarUrl={profile.avatarUrl ?? undefined}
        isAdmin={profile.role === "ADMIN"}
        isPremium={profile.isPremium}
        meta={[
          `${count.toLocaleString()} public ${count === 1 ? "playlist" : "playlists"}`,
          `Joined ${new Date(profile.createdAt).toLocaleDateString(undefined, { month: "long", year: "numeric" })}`,
        ]}
        actions={
          own && (
            <Button
              asChild
              variant="secondary"
              className="h-12 rounded-full px-6 font-bold"
            >
              <Link href="/profile">
                <Settings className="!size-5" />
                Your profile and account
              </Link>
            </Button>
          )
        }
      />

      <section className="space-y-4">
        <SectionHeader title="Public playlists" />
        {lists.isLoading ? (
          <MediaGridSkeleton count={6} />
        ) : playlists.length > 0 ? (
          <div className={MEDIA_GRID}>
            {playlists.map((p) => (
              <MediaCard
                key={p.id}
                href={`/playlists/${p.id}`}
                title={p.name}
                subtitle={`${p._count.tracks} ${p._count.tracks === 1 ? "song" : "songs"}`}
                imageUrl={p.coverImageUrl}
                onPlay={
                  p._count.tracks > 0 ? () => play(p.id, p.name) : undefined
                }
              />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<ListMusic />}
            title="No public playlists yet"
            description={
              own
                ? "Playlists you make public show up here."
                : `${name} hasn't shared any playlists.`
            }
            className="py-10"
          />
        )}
      </section>
    </ArtPage>
  );
}
