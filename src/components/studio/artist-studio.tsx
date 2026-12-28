"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheck,
  Disc3,
  ExternalLink,
  Eye,
  EyeOff,
  Heart,
  ImageUp,
  Loader2,
  Mic2,
  Music,
  Play,
  TrendingDown,
  TrendingUp,
  Upload,
  UserRound,
  Users,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { AlbumUploader } from "@/components/admin/album-uploader";
import { ArtPage } from "@/components/art-page";
import { Chips } from "@/components/shared/chips";
import { SingManager } from "@/components/sing/sing-manager";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { albumLabel } from "@/lib/album-label";
import { cn, formatDuration } from "@/lib/utils";

interface StudioArtist {
  id: string;
  name: string;
  bio: string | null;
  imageUrl: string | null;
  bannerUrl: string | null;
  website: string | null;
  verified: boolean;
}

interface StudioData {
  artists: { id: string; name: string; imageUrl: string | null }[];
  artist: StudioArtist | null;
  stats?: {
    followers: number;
    tracks: number;
    totalPlays: number;
    plays28: number;
    playsPrev28: number;
    listeners28: number;
    releases: number;
    looseTracks: number;
  };
  topTracks?: {
    id: string;
    title: string;
    duration: number;
    playCount: number;
    isPublic: boolean;
    coverImageUrl: string | null;
    album: { id: string; title: string; coverImageUrl: string | null } | null;
    _count: { likes: number };
  }[];
  albums?: {
    id: string;
    title: string;
    coverImageUrl: string | null;
    albumType: string;
    releaseDate: string | null;
    isPublic: boolean;
    createdAt: string;
    _count: { tracks: number };
  }[];
}

const nf = new Intl.NumberFormat();

function useStudio(artistId: string | null) {
  return useQuery<StudioData>({
    queryKey: ["studio", artistId],
    queryFn: async () => {
      const res = await fetch(
        `/api/studio${artistId ? `?artistId=${encodeURIComponent(artistId)}` : ""}`,
      );
      if (!res.ok) throw new Error("Couldn't load Artist Studio");
      return res.json();
    },
  });
}

const TABS = [
  { value: "overview", label: "Overview" },
  { value: "releases", label: "Releases" },
  { value: "sing", label: "Sing" },
  { value: "upload", label: "Upload" },
  { value: "profile", label: "Profile" },
] as const;
type StudioTab = (typeof TABS)[number]["value"];

export function ArtistStudio() {
  const [tab, setTab] = useState<StudioTab>("overview");
  const [artistId, setArtistId] = useState<string | null>(null);
  const { data, isLoading, error, refetch } = useStudio(artistId);

  if (isLoading)
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  if (error || !data)
    return (
      <div className="mx-auto max-w-md py-20 text-center">
        <p className="font-semibold">Couldn&apos;t load Artist Studio</p>
        <Button className="mt-4 rounded-full" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  if (!data.artist) return <NoArtistYet />;

  const { artist, stats, topTracks = [], albums = [] } = data;

  return (
    <ArtPage
      artwork={artist.imageUrl}
      menu={{ kind: "artist", id: artist.id }}
      ambient
      className="space-y-6 pb-6 lg:space-y-8"
    >
      <StudioHeader
        artist={artist}
        artists={data.artists}
        onSwitch={(id) => setArtistId(id)}
      />

      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as StudioTab)}
        className="space-y-6"
      >
        <Chips
          label="Artist Studio sections"
          value={tab}
          onChange={setTab}
          options={TABS}
        />

        <TabsContent value="overview" className="mt-0 space-y-8">
          {stats && <StatGrid stats={stats} />}
          <section className="space-y-3">
            <h2 className="text-[1.375rem] font-extrabold tracking-tight sm:text-[1.625rem]">
              Top songs
            </h2>
            {topTracks.length === 0 ? (
              <EmptyHint
                icon={<Music />}
                text="No songs yet. Upload your first release to start seeing plays here."
              />
            ) : (
              <ol className="overflow-hidden rounded-3xl bg-foreground/[0.06] p-2">
                {topTracks.map((t, i) => {
                  const art = t.coverImageUrl || t.album?.coverImageUrl;
                  return (
                    <li
                      key={t.id}
                      className="flex items-center gap-3 px-3 py-2.5 sm:gap-4"
                    >
                      <span className="w-5 text-right text-sm tabular-nums text-muted-foreground">
                        {i + 1}
                      </span>
                      <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-secondary">
                        {art ? (
                          <Image
                            src={art}
                            alt=""
                            fill
                            sizes="40px"
                            className="object-cover"
                          />
                        ) : (
                          <Music className="m-2.5 h-5 w-5 text-muted-foreground" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/tracks/${t.id}`}
                          className="block truncate text-sm font-medium hover:underline"
                        >
                          {t.title}
                        </Link>
                        <p className="truncate text-xs text-muted-foreground">
                          {t.album?.title ?? "Single"}
                          {!t.isPublic && " · Hidden"}
                        </p>
                      </div>
                      <span className="hidden items-center gap-1 text-xs text-muted-foreground sm:flex">
                        <Heart className="h-3.5 w-3.5" />
                        {nf.format(t._count.likes)}
                      </span>
                      <span className="w-20 text-right text-sm tabular-nums">
                        {nf.format(t.playCount)}
                        <span className="ml-1 text-xs text-muted-foreground">
                          plays
                        </span>
                      </span>
                      <span className="hidden w-12 text-right text-xs tabular-nums text-muted-foreground sm:block">
                        {formatDuration(t.duration)}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </TabsContent>

        <TabsContent value="releases" className="mt-0">
          <Releases albums={albums} />
        </TabsContent>

        <TabsContent value="sing" className="mt-0 space-y-4">
          <p className="text-sm text-muted-foreground">
            Sing mode plays a song without its vocals. Link or upload your own
            instrumentals here; we remove the vocals from songs that don&rsquo;t
            have one.
          </p>
          <SingManager
            key={artist.id}
            endpoint={`/api/studio/artists/${artist.id}/instrumentals`}
          />
        </TabsContent>

        <TabsContent value="upload" className="mt-0 space-y-4">
          <div className="rounded-2xl bg-foreground/[0.06] p-4 text-sm text-muted-foreground">
            Upload lossless files (FLAC or WAV) where you can. Everything you
            upload here is released as{" "}
            <span className="font-medium text-foreground">{artist.name}</span>.
            Tags, track numbers and cover art are read from your files. Turn off
            &ldquo;Public&rdquo; to upload a release without publishing it yet,
            then publish it from Releases.
          </div>
          <AlbumUploader
            endpoint={`/api/studio/artists/${artist.id}/upload`}
            lockedArtistName={artist.name}
            title="Upload a release"
            description="Drop an album, EP or single: a folder or a few audio files, plus a cover image."
            onUploaded={() => refetch()}
          />
        </TabsContent>

        <TabsContent value="profile" className="mt-0">
          <ProfileEditor key={artist.id} artist={artist} />
        </TabsContent>
      </Tabs>
    </ArtPage>
  );
}

function StudioHeader({
  artist,
  artists,
  onSwitch,
}: {
  artist: StudioArtist;
  artists: StudioData["artists"];
  onSwitch: (id: string) => void;
}) {
  return (
    <header className="relative -mx-4 -mt-4 overflow-hidden md:-mx-6 md:-mt-6 lg:-mx-8">
      {artist.bannerUrl && (
        <Image
          src={artist.bannerUrl}
          alt=""
          fill
          sizes="100vw"
          className="object-cover opacity-50 [mask-image:linear-gradient(180deg,#000_40%,transparent)]"
        />
      )}
      <div className="absolute inset-0 bg-[radial-gradient(90%_110%_at_20%_0%,color-mix(in_srgb,var(--art-accent)_30%,transparent),transparent)] [mask-image:linear-gradient(180deg,#000_45%,transparent)]" />
      <div className="relative flex flex-col gap-5 px-4 pt-6 sm:flex-row sm:items-end md:px-6 md:pt-14 lg:px-8 lg:pt-20">
        <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-full bg-secondary shadow-2xl shadow-black/50 sm:h-36 sm:w-36">
          {artist.imageUrl ? (
            <Image
              src={artist.imageUrl}
              alt=""
              fill
              sizes="144px"
              className="object-cover"
            />
          ) : (
            <UserRound className="m-8 h-12 w-12 text-muted-foreground sm:m-10 sm:h-16 sm:w-16" />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-sm font-semibold text-[var(--art-soft)]">
            Artist Studio
          </p>
          <h1 className="flex items-center gap-2 text-[2.125rem] font-black leading-[1.1] tracking-tight text-white sm:text-5xl lg:text-6xl">
            <span className="truncate">{artist.name}</span>
            {artist.verified && (
              <BadgeCheck
                className="h-6 w-6 shrink-0 text-primary sm:h-8 sm:w-8"
                aria-label="Verified"
              />
            )}
          </h1>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button
              asChild
              variant="secondary"
              className="h-11 rounded-full bg-foreground/[0.14] px-5 hover:bg-foreground/[0.2]"
            >
              <Link href={`/artists/${artist.id}`}>
                <ExternalLink className="h-4 w-4" />
                View public page
              </Link>
            </Button>
            {artists.length > 1 && (
              <select
                aria-label="Switch artist"
                value={artist.id}
                onChange={(e) => onSwitch(e.target.value)}
                className="h-11 rounded-full border-0 bg-black/45 px-4 text-sm text-white"
              >
                {artists.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

function StatGrid({ stats }: { stats: NonNullable<StudioData["stats"]> }) {
  const change =
    stats.playsPrev28 > 0
      ? Math.round(
          ((stats.plays28 - stats.playsPrev28) / stats.playsPrev28) * 100,
        )
      : null;
  const tiles = [
    {
      label: "Listeners",
      sub: "Last 28 days",
      value: stats.listeners28,
      icon: Users,
    },
    {
      label: "Plays",
      sub:
        change === null
          ? "Last 28 days"
          : `${change >= 0 ? "+" : ""}${change}% vs previous 28 days`,
      value: stats.plays28,
      icon: Play,
      trend: change,
    },
    {
      label: "Followers",
      sub: "All time",
      value: stats.followers,
      icon: Heart,
    },
    {
      label: "All-time plays",
      sub: `${nf.format(stats.tracks)} songs · ${nf.format(stats.releases)} releases`,
      value: stats.totalPlays,
      icon: Mic2,
    },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tiles.map((t) => (
        <div key={t.label} className="rounded-2xl bg-foreground/[0.07] p-4">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-xs font-medium">{t.label}</span>
            <t.icon className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-bold tabular-nums sm:text-3xl">
            {nf.format(t.value)}
          </p>
          <p
            className={cn(
              "mt-1 flex items-center gap-1 text-xs",
              t.trend == null
                ? "text-muted-foreground"
                : t.trend >= 0
                  ? "text-emerald-400"
                  : "text-rose-400",
            )}
          >
            {t.trend != null &&
              (t.trend >= 0 ? (
                <TrendingUp className="h-3.5 w-3.5" />
              ) : (
                <TrendingDown className="h-3.5 w-3.5" />
              ))}
            {t.sub}
          </p>
        </div>
      ))}
    </div>
  );
}

function Releases({ albums }: { albums: NonNullable<StudioData["albums"]> }) {
  const qc = useQueryClient();
  const toggle = useMutation({
    mutationFn: async ({ id, isPublic }: { id: string; isPublic: boolean }) => {
      const res = await fetch(`/api/studio/albums/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPublic }),
      });
      if (!res.ok)
        throw new Error(
          (await res.json().catch(() => ({}))).message ||
            "Couldn't update release",
        );
      return res.json();
    },
    onSuccess: (_d, v) => {
      toast.success(v.isPublic ? "Release published" : "Release hidden");
      qc.invalidateQueries({ queryKey: ["studio"] });
    },
    onError: (e) =>
      toast.error(e instanceof Error ? e.message : "Couldn't update release"),
  });

  if (albums.length === 0)
    return (
      <EmptyHint
        icon={<Disc3 />}
        text="No releases yet. Head to Upload to put out your first one."
      />
    );

  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {albums.map((a) => {
        const year = a.releaseDate
          ? new Date(a.releaseDate).getFullYear()
          : null;
        return (
          <li
            key={a.id}
            className="flex items-center gap-3 rounded-2xl bg-foreground/[0.07] p-3"
          >
            <Link
              href={`/albums/${a.id}`}
              className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-secondary"
            >
              {a.coverImageUrl ? (
                <Image
                  src={a.coverImageUrl}
                  alt=""
                  fill
                  sizes="64px"
                  className="object-cover"
                />
              ) : (
                <Disc3 className="m-4 h-8 w-8 text-muted-foreground" />
              )}
            </Link>
            <div className="min-w-0 flex-1">
              <Link
                href={`/albums/${a.id}`}
                className="block truncate font-medium hover:underline"
              >
                {a.title}
              </Link>
              <p className="truncate text-xs text-muted-foreground">
                {[albumLabel(a.albumType), year, `${a._count.tracks} songs`]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <p
                className={cn(
                  "mt-1 inline-flex items-center gap-1 text-xs font-medium",
                  a.isPublic ? "text-emerald-400" : "text-amber-300",
                )}
              >
                {a.isPublic ? (
                  <Eye className="h-3.5 w-3.5" />
                ) : (
                  <EyeOff className="h-3.5 w-3.5" />
                )}
                {a.isPublic ? "Public" : "Hidden"}
              </p>
            </div>
            <Switch
              checked={a.isPublic}
              disabled={toggle.isPending && toggle.variables?.id === a.id}
              onCheckedChange={(v) => toggle.mutate({ id: a.id, isPublic: v })}
              aria-label={a.isPublic ? `Hide ${a.title}` : `Publish ${a.title}`}
            />
          </li>
        );
      })}
    </ul>
  );
}

async function uploadImage(file: File, artistId: string): Promise<string> {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("type", "artists");
  fd.append("entityId", artistId);
  const res = await fetch("/api/upload/image", { method: "POST", body: fd });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.url)
    throw new Error(data.message || "Image upload failed");
  return data.url;
}

function ProfileEditor({ artist }: { artist: StudioArtist }) {
  const qc = useQueryClient();
  const [bio, setBio] = useState(artist.bio ?? "");
  const [website, setWebsite] = useState(artist.website ?? "");
  const [imageUrl, setImageUrl] = useState(artist.imageUrl);
  const [bannerUrl, setBannerUrl] = useState(artist.bannerUrl);
  const [busy, setBusy] = useState<null | "image" | "banner" | "save">(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const bannerInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setBio(artist.bio ?? "");
    setWebsite(artist.website ?? "");
    setImageUrl(artist.imageUrl);
    setBannerUrl(artist.bannerUrl);
  }, [artist]);

  const save = async (
    patch: Record<string, unknown>,
    what: "save" | "image" | "banner",
  ) => {
    setBusy(what);
    try {
      const res = await fetch(`/api/studio/artists/${artist.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Couldn't save");
      toast.success(what === "save" ? "Profile saved" : "Image updated");
      qc.invalidateQueries({ queryKey: ["studio"] });
      qc.invalidateQueries({ queryKey: ["artist", artist.id] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't save");
    } finally {
      setBusy(null);
    }
  };

  const pick = async (file: File | undefined, kind: "image" | "banner") => {
    if (!file) return;
    setBusy(kind);
    try {
      const url = await uploadImage(file, artist.id);
      if (kind === "image") setImageUrl(url);
      else setBannerUrl(url);
      await save(
        kind === "image" ? { imageUrl: url } : { bannerUrl: url },
        kind,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Image upload failed");
      setBusy(null);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
      <section className="space-y-4">
        <h2 className="text-[1.375rem] font-extrabold tracking-tight">
          Images
        </h2>
        <div className="flex items-center gap-4">
          <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-full bg-secondary">
            {imageUrl ? (
              <Image
                src={imageUrl}
                alt=""
                fill
                sizes="96px"
                className="object-cover"
              />
            ) : (
              <UserRound className="m-6 h-12 w-12 text-muted-foreground" />
            )}
          </div>
          <div className="space-y-1">
            <p className="text-sm font-medium">Profile picture</p>
            <p className="text-xs text-muted-foreground">
              Square, at least 750×750.
            </p>
            <Button
              size="sm"
              variant="secondary"
              className="mt-1 h-11 rounded-full px-5"
              disabled={!!busy}
              onClick={() => imageInput.current?.click()}
            >
              {busy === "image" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ImageUp className="h-4 w-4" />
              )}
              Change
            </Button>
          </div>
        </div>
        <div className="space-y-2">
          <div className="relative aspect-[3/1] overflow-hidden rounded-xl bg-secondary">
            {bannerUrl ? (
              <Image
                src={bannerUrl}
                alt=""
                fill
                sizes="(max-width: 1024px) 100vw, 40vw"
                className="object-cover"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                No banner
              </div>
            )}
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Banner: wide, at least 2000×700.
            </p>
            <Button
              size="sm"
              variant="secondary"
              className="rounded-full"
              disabled={!!busy}
              onClick={() => bannerInput.current?.click()}
            >
              {busy === "banner" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              Change banner
            </Button>
          </div>
        </div>
        <input
          ref={imageInput}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => pick(e.target.files?.[0], "image")}
        />
        <input
          ref={bannerInput}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => pick(e.target.files?.[0], "banner")}
        />
      </section>

      <section className="space-y-4">
        <h2 className="text-[1.375rem] font-extrabold tracking-tight">About</h2>
        <div className="space-y-1.5">
          <label htmlFor="studio-bio" className="text-sm font-medium">
            Bio
          </label>
          <Textarea
            id="studio-bio"
            value={bio}
            onChange={(e) => setBio(e.target.value.slice(0, 2000))}
            rows={8}
            placeholder="Tell listeners who you are and what you make."
            className="bg-secondary/40"
          />
          <p className="text-right text-xs text-muted-foreground">
            {bio.length}/2000
          </p>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="studio-website" className="text-sm font-medium">
            Website
          </label>
          <Input
            id="studio-website"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            placeholder="https://"
            className="bg-secondary/40"
          />
        </div>
        <p className="text-xs text-muted-foreground">
          Need to change your artist name?{" "}
          <Link href="/contact" className="underline">
            Contact us
          </Link>
          .
        </p>
        <Button
          className="h-12 rounded-full px-7 font-bold"
          disabled={!!busy}
          onClick={() => save({ bio, website }, "save")}
        >
          {busy === "save" && <Loader2 className="h-4 w-4 animate-spin" />}
          Save profile
        </Button>
      </section>
    </div>
  );
}

function EmptyHint({ icon, text }: { icon: React.ReactNode; text: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-foreground/[0.07] p-5 text-sm text-muted-foreground [&_svg]:h-5 [&_svg]:w-5 [&_svg]:shrink-0">
      {icon}
      {text}
    </div>
  );
}

function NoArtistYet() {
  return (
    <div className="mx-auto max-w-lg py-16 text-center">
      <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-primary/15 text-primary">
        <Mic2 className="h-8 w-8" />
      </div>
      <h1 className="text-[2.125rem] font-black tracking-tight">
        Artist Studio
      </h1>
      <p className="mt-2 text-muted-foreground">
        This is where artists upload releases, see who&apos;s listening and edit
        their profile. Apply to join and we&apos;ll set you up.
      </p>
      <Button asChild className="mt-6 h-12 rounded-full px-7 font-bold">
        <Link href="/join-artist#apply">Apply as an artist</Link>
      </Button>
    </div>
  );
}
