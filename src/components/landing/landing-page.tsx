"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  AudioWaveform,
  Check,
  Download,
  Languages,
  Mic,
  MonitorSmartphone,
  Play,
  Sparkles,
  X,
} from "lucide-react";
import Link from "next/link";
import { creditsText } from "@/components/shared/artist-credits";
import type { ArtistCredit } from "@/lib/artist-credits";
import { artworkUrl } from "@/lib/image-url";
import { cn } from "@/lib/utils";

interface ShowcaseAlbum {
  id: string;
  title: string;
  coverImageUrl: string | null;
  artist: { id: string; name: string };
  credits?: ArtistCredit[];
}

/** The newest albums with artwork, for the cover wall (public endpoint). */
function useShowcase() {
  return useQuery<{ albums: ShowcaseAlbum[]; total: number }>({
    queryKey: ["landing-showcase"],
    queryFn: async () => {
      const res = await fetch("/api/albums?limit=48");
      if (!res.ok) throw new Error("Failed to load albums");
      return res.json();
    },
    staleTime: 10 * 60 * 1000,
  });
}

const FEATURES = [
  {
    icon: AudioWaveform,
    title: "Lossless, for everyone",
    body: "Up to 24-bit FLAC on the free plan. Pick a lighter quality on mobile data whenever you like.",
  },
  {
    icon: Languages,
    title: "Lyrics that keep time",
    body: "Synced lyrics highlight as the song plays, with romanization for Japanese, Korean and Hindi.",
  },
  {
    icon: Sparkles,
    title: "Mixes that know you",
    body: "Daily mixes and recommendations built from what you actually play, fresh every day.",
  },
  {
    icon: MonitorSmartphone,
    title: "One session, every device",
    body: "Start on your laptop, carry on from your phone, hand playback between them in a tap.",
  },
  {
    icon: Download,
    title: "Offline and native apps",
    body: "Download music for flights and dead zones, on the web and in the Android and iPhone apps.",
  },
  {
    icon: Mic,
    title: "Podcasts too",
    body: "Follow shows and pick up every episode where you left off, right next to your music.",
  },
];

const PLANS = [
  {
    name: "Free",
    price: "€0",
    note: "forever",
    highlight: false,
    rows: [
      ["Lossless FLAC streaming", true],
      ["Synced and romanized lyrics", true],
      ["Daily mixes, playlists, podcasts", true],
      ["Every device, offline downloads", true],
      ["A short ad after about 15 minutes of music", true],
    ] as const,
    cta: { label: "Start listening", href: "/register" },
  },
  {
    name: "Premium",
    price: "Ad-free",
    note: "with Serika Premium, via your Serika Account",
    highlight: true,
    rows: [
      ["Everything in Free", true],
      ["No ads, ever", true],
      ["Premium across Serika products", true],
    ] as const,
    cta: { label: "Get Premium", href: "/register" },
  },
];

function CoverTile({ album, size = 256 }: { album: ShowcaseAlbum; size?: 128 | 256 }) {
  return (
    <Link
      href={`/albums/${album.id}`}
      className="group relative block aspect-square overflow-hidden rounded-lg bg-secondary shadow-lg shadow-black/40"
      title={`${album.title} · ${creditsText(album) || album.artist.name}`}
    >
      {album.coverImageUrl && (
        // biome-ignore lint/performance/noImgElement: optimizer URL built by artworkUrl
        <img
          src={artworkUrl(album.coverImageUrl, size)}
          alt={`${album.title} by ${creditsText(album) || album.artist.name}`}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
      )}
    </Link>
  );
}

/** A column of covers that scrolls forever (paused for reduced motion). */
function CoverColumn({
  albums,
  duration,
  reverse = false,
}: {
  albums: ShowcaseAlbum[];
  duration: number;
  reverse?: boolean;
}) {
  if (albums.length === 0) return <div className="flex-1" />;
  const loop = [...albums, ...albums];
  return (
    <div className="flex-1 overflow-hidden">
      <div
        className="landing-marquee flex flex-col gap-3"
        style={{
          animationDuration: `${duration}s`,
          animationDirection: reverse ? "reverse" : "normal",
        }}
      >
        {loop.map((a, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the list is repeated on purpose for the loop
          <CoverTile key={`${a.id}-${i}`} album={a} />
        ))}
      </div>
    </div>
  );
}

/** Logged-out home: what Musicy is, the real catalogue, and how to join. */
export function LandingPage() {
  const { data } = useShowcase();
  const albums = (data?.albums ?? []).filter((a) => a.coverImageUrl);
  const cols = [0, 1, 2].map((c) => albums.filter((_, i) => i % 3 === c).slice(0, 8));
  const fresh = albums.slice(0, 14);

  return (
    <div className="space-y-20 pb-12 md:space-y-28">
      <style>{`
        @keyframes landing-marquee { from { transform: translateY(0) } to { transform: translateY(-50%) } }
        .landing-marquee { animation: landing-marquee linear infinite; }
        @media (prefers-reduced-motion: reduce) { .landing-marquee { animation: none; } }
      `}</style>

      {/* Hero */}
      <section className="relative -mx-4 -mt-4 overflow-hidden md:-mx-6 md:-mt-6 lg:-mx-8 lg:-mt-6">
        <div
          aria-hidden
          className="absolute inset-0 bg-[radial-gradient(70%_60%_at_20%_20%,hsl(var(--primary)/0.35),transparent_70%),radial-gradient(50%_50%_at_90%_80%,rgba(236,72,153,0.18),transparent_70%)]"
        />
        <div className="relative grid min-h-[34rem] items-center gap-10 px-5 py-14 md:px-10 lg:grid-cols-[1.1fr_1fr] lg:py-0">
          <div className="max-w-xl space-y-6">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/30 px-3 py-1 text-xs font-semibold text-white/85">
              <AudioWaveform className="h-3.5 w-3.5 text-primary" />
              Lossless streaming, free
            </p>
            <h1 className="text-[2.6rem] font-black leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
              Hear every
              <br />
              <span className="text-primary">detail.</span>
            </h1>
            <p className="text-base leading-7 text-white/75 sm:text-lg">
              Studio-quality FLAC, lyrics that keep time, and mixes that learn
              what you love, on the web, Android and iPhone. Free to start, no
              card needed.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link
                href="/register"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-7 text-base font-bold text-primary-foreground transition-transform hover:scale-[1.03]"
              >
                <Play className="h-4 w-4 fill-current" />
                Start listening free
              </Link>
              <Link
                href="/login"
                className="inline-flex h-12 items-center justify-center rounded-full border border-white/25 px-7 text-base font-bold transition-colors hover:border-white hover:bg-white/5"
              >
                Log in
              </Link>
            </div>
            {data?.total ? (
              <p className="text-sm text-white/55">
                {data.total.toLocaleString()} albums and counting.
              </p>
            ) : null}
          </div>

          {/* Cover wall: the real catalogue, drifting past */}
          <div
            aria-hidden
            className="relative -mx-5 h-72 [mask-image:linear-gradient(to_bottom,transparent,black_15%,black_85%,transparent)] sm:h-96 lg:mx-0 lg:h-[34rem]"
          >
            {albums.length > 0 ? (
              <div className="flex h-full gap-3 px-5 lg:px-0">
                <CoverColumn albums={cols[0]} duration={60} />
                <CoverColumn albums={cols[1]} duration={75} reverse />
                <CoverColumn albums={cols[2]} duration={68} />
              </div>
            ) : (
              <div className="grid h-full grid-cols-3 gap-3 px-5 lg:px-0">
                {["a", "b", "c", "d", "e", "f"].map((k) => (
                  <div key={k} className="aspect-square animate-pulse rounded-lg bg-white/5" />
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Quality ladder */}
      <section className="mx-auto max-w-5xl space-y-8 text-center">
        <div className="space-y-3">
          <h2 className="text-3xl font-black tracking-tight sm:text-4xl">
            The whole recording, not a sketch of it.
          </h2>
          <p className="mx-auto max-w-2xl text-white/65">
            Most streaming squeezes music down to save bandwidth. Musicy
            streams the lossless master, and lets you step down only when you
            choose to.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: "128 kbps", sub: "Data saver", w: "w-1/5" },
            { label: "192 kbps", sub: "Standard", w: "w-2/5" },
            { label: "320 kbps", sub: "High", w: "w-3/5" },
            { label: "FLAC", sub: "Lossless, up to 24-bit", w: "w-full", hot: true },
          ].map((q) => (
            <div
              key={q.label}
              className={cn(
                "rounded-2xl p-4 text-left",
                q.hot ? "bg-primary/15 ring-1 ring-primary/40" : "bg-white/[0.04]",
              )}
            >
              <p className={cn("text-xl font-black", q.hot && "text-primary")}>{q.label}</p>
              <p className="text-xs text-white/55">{q.sub}</p>
              <div className="mt-4 h-1.5 rounded-full bg-white/10">
                <div className={cn("h-full rounded-full", q.w, q.hot ? "bg-primary" : "bg-white/40")} />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="space-y-8">
        <h2 className="text-center text-3xl font-black tracking-tight sm:text-4xl">
          Everything a music app should do.
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-2xl bg-white/[0.04] p-6 transition-colors hover:bg-white/[0.07]">
              <f.icon className="h-6 w-6 text-primary" />
              <h3 className="mt-4 text-lg font-bold">{f.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-white/60">{f.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Fresh on Musicy */}
      {fresh.length > 0 && (
        <section className="space-y-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-black tracking-tight sm:text-3xl">Fresh on Musicy</h2>
              <p className="text-sm text-white/55">Just added. Tap one to have a look.</p>
            </div>
            <Link href="/register" className="hidden shrink-0 items-center gap-1 text-sm font-semibold text-white/80 hover:text-white sm:inline-flex">
              Listen to all of it <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4 pb-2 md:-mx-6 md:px-6 lg:-mx-8 lg:px-8">
            {fresh.map((a) => (
              <div key={a.id} className="w-36 shrink-0 sm:w-44">
                <CoverTile album={a} />
                <p className="mt-2 truncate text-sm font-medium">{a.title}</p>
                <p className="truncate text-xs text-white/55">{creditsText(a) || a.artist.name}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Plans */}
      <section className="mx-auto max-w-4xl space-y-8">
        <div className="space-y-3 text-center">
          <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Free is the full thing.</h2>
          <p className="text-white/65">Premium just takes the ads away.</p>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {PLANS.map((p) => (
            <div
              key={p.name}
              className={cn(
                "flex flex-col rounded-3xl p-6 sm:p-8",
                p.highlight
                  ? "bg-gradient-to-br from-primary/30 via-fuchsia-500/10 to-transparent ring-1 ring-primary/40"
                  : "bg-white/[0.04]",
              )}
            >
              <p className="text-sm font-semibold uppercase tracking-wider text-white/60">{p.name}</p>
              <p className="mt-2 text-3xl font-black">{p.price}</p>
              <p className="text-sm text-white/55">{p.note}</p>
              <ul className="mt-6 flex-1 space-y-3">
                {p.rows.map(([label]) => (
                  <li key={label} className="flex items-start gap-2.5 text-sm">
                    {label.startsWith("A short ad") ? (
                      <X className="mt-0.5 h-4 w-4 shrink-0 text-white/40" />
                    ) : (
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    )}
                    <span className={label.startsWith("A short ad") ? "text-white/55" : ""}>{label}</span>
                  </li>
                ))}
              </ul>
              <Link
                href={p.cta.href}
                className={cn(
                  "mt-8 inline-flex h-11 items-center justify-center rounded-full px-6 font-bold transition-transform hover:scale-[1.02]",
                  p.highlight ? "bg-primary text-primary-foreground" : "bg-white text-black",
                )}
              >
                {p.cta.label}
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Artists */}
      <section className="relative overflow-hidden rounded-3xl bg-white/[0.04] px-6 py-10 sm:px-10">
        <div aria-hidden className="absolute -right-24 -top-24 h-64 w-64 rounded-full bg-primary/25 blur-3xl" />
        <div className="relative flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-xl space-y-2">
            <h2 className="text-2xl font-black tracking-tight sm:text-3xl">Make music? Put it here.</h2>
            <p className="text-white/65">
              Release in lossless, run your own verified profile, and see
              who&apos;s listening in Artist Studio.
            </p>
          </div>
          <Link
            href="/join-artist"
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full border border-white/25 px-6 font-bold transition-colors hover:border-white hover:bg-white/5"
          >
            Musicy for Artists <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* Final call */}
      <section className="space-y-6 text-center">
        <h2 className="text-4xl font-black tracking-tight sm:text-5xl">Press play.</h2>
        <Link
          href="/register"
          className="inline-flex h-12 items-center gap-2 rounded-full bg-primary px-8 text-base font-bold text-primary-foreground transition-transform hover:scale-[1.03]"
        >
          <Play className="h-4 w-4 fill-current" />
          Create your free account
        </Link>
      </section>
    </div>
  );
}
