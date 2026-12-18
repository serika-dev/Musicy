"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  AudioWaveform,
  Check,
  Download,
  Languages,
  Laptop,
  Mic,
  MonitorSmartphone,
  Play,
  Smartphone,
  Sparkles,
  Tablet,
  X,
} from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/** Just the catalogue size, for the hero (no artwork is shown). */
function useCatalogueSize() {
  return useQuery<{ total: number }>({
    queryKey: ["landing-catalogue-size"],
    queryFn: async () => {
      const res = await fetch("/api/albums?limit=1");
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

/**
 * Original abstract "sleeve" art drawn in CSS: gradients, rings and bars.
 * No real album artwork is shown on the landing page (copyright).
 */
const TILE_ART = [
  { bg: "from-violet-600 to-fuchsia-500", motif: "rings" },
  { bg: "from-sky-500 to-indigo-700", motif: "bars" },
  { bg: "from-rose-500 to-orange-400", motif: "disc" },
  { bg: "from-emerald-500 to-teal-700", motif: "wave" },
  { bg: "from-amber-400 to-pink-600", motif: "rings" },
  { bg: "from-indigo-500 to-violet-800", motif: "disc" },
  { bg: "from-fuchsia-600 to-purple-900", motif: "bars" },
  { bg: "from-cyan-400 to-blue-700", motif: "wave" },
] as const;

function ArtTile({ index }: { index: number }) {
  const art = TILE_ART[index % TILE_ART.length];
  return (
    <div
      className={cn(
        "relative aspect-square overflow-hidden rounded-lg bg-gradient-to-br shadow-lg shadow-black/40",
        art.bg,
      )}
    >
      {art.motif === "rings" && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="h-3/4 w-3/4 rounded-full border-[6px] border-white/25" />
          <div className="absolute h-1/3 w-1/3 rounded-full border-4 border-white/40" />
        </div>
      )}
      {art.motif === "disc" && (
        <div className="absolute -right-1/4 top-1/2 h-[110%] w-[110%] -translate-y-1/2 rounded-full bg-black/70 ring-[10px] ring-black/30">
          <div className="absolute left-1/2 top-1/2 h-1/4 w-1/4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80" />
        </div>
      )}
      {art.motif === "bars" && (
        <div className="absolute inset-x-[18%] bottom-[18%] flex h-1/2 items-end gap-[6%]">
          {[45, 80, 60, 100, 70, 35].map((h, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static decoration
            <div key={i} className="flex-1 rounded-sm bg-white/60" style={{ height: `${h}%` }} />
          ))}
        </div>
      )}
      {art.motif === "wave" && (
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full" role="img" aria-label="Wave pattern">
          {[30, 45, 60, 75].map((y) => (
            <path
              key={y}
              d={`M0 ${y} Q 25 ${y - 14} 50 ${y} T 100 ${y}`}
              fill="none"
              stroke="rgba(255,255,255,0.45)"
              strokeWidth="3"
            />
          ))}
        </svg>
      )}
    </div>
  );
}

/** A column of tiles that scrolls forever (paused for reduced motion). */
function ArtColumn({
  offset,
  duration,
  reverse = false,
}: {
  offset: number;
  duration: number;
  reverse?: boolean;
}) {
  const tiles = Array.from({ length: 6 }, (_, i) => offset + i * 3);
  return (
    <div className="flex-1 overflow-hidden">
      <div
        className="landing-marquee flex flex-col gap-3"
        style={{
          animationDuration: `${duration}s`,
          animationDirection: reverse ? "reverse" : "normal",
        }}
      >
        {[...tiles, ...tiles].map((t, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: the list is repeated on purpose for the loop
          <ArtTile key={i} index={t} />
        ))}
      </div>
    </div>
  );
}

/** A mock player card: shows what playing looks like (made-up song). */
function NowPlayingCard() {
  return (
    <div
      aria-hidden
      className="absolute -bottom-4 -left-4 w-[17rem] rounded-2xl border border-white/10 bg-neutral-950/85 p-3.5 shadow-2xl shadow-black/60 backdrop-blur-md sm:-left-10 lg:bottom-10 lg:-left-16"
    >
      <div className="flex items-center gap-3">
        <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md bg-gradient-to-br from-violet-600 to-fuchsia-500">
          <div className="absolute inset-0 m-auto h-7 w-7 rounded-full border-[3px] border-white/40" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">Midnight Signals</p>
          <p className="truncate text-xs text-white/55">Your favourite artist</p>
        </div>
        <span className="rounded bg-primary/20 px-1.5 py-0.5 text-[0.625rem] font-bold text-primary">
          FLAC
        </span>
      </div>
      <div className="mt-3 flex items-center gap-2 text-[0.625rem] tabular-nums text-white/50">
        <span>1:42</span>
        <div className="h-1 flex-1 rounded-full bg-white/15">
          <div className="h-full w-[46%] rounded-full bg-white" />
        </div>
        <span>3:41</span>
      </div>
      <p className="mt-3 text-center text-sm font-semibold text-white">
        the city hums along with us
      </p>
      <p className="text-center text-[0.6875rem] text-white/40">Lossless FLAC · synced lyrics</p>
    </div>
  );
}

function StatsStrip({ albums }: { albums?: number }) {
  const stats = [
    { value: albums ? albums.toLocaleString() : "—", label: "albums in the catalogue" },
    { value: "24-bit", label: "lossless FLAC streaming" },
    { value: "3", label: "places to listen: web, Android, iPhone" },
    { value: "€0", label: "to start, no card needed" },
  ];
  return (
    <section className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-white/[0.06] lg:grid-cols-4">
      {stats.map((s) => (
        <div key={s.label} className="bg-background p-5 sm:p-6">
          <p className="text-2xl font-black tabular-nums sm:text-3xl">{s.value}</p>
          <p className="mt-1 text-xs leading-snug text-white/55 sm:text-sm">{s.label}</p>
        </div>
      ))}
    </section>
  );
}

/** Synced lyrics, illustrated with original lines (no real song lyrics). */
function LyricsDemo() {
  const lines = [
    { t: "0:58", text: "Streetlights blinking out of time", state: "past" },
    { t: "1:04", text: "Counting stations on the line", state: "past" },
    { t: "1:11", text: "Hold the note a little longer", state: "now", roman: "" },
    { t: "1:17", text: "夜明けまで歌おう", state: "next", roman: "yoake made utaou" },
    { t: "1:24", text: "Till the morning finds us here", state: "next" },
  ] as const;
  return (
    <section className="grid items-center gap-10 lg:grid-cols-2">
      <div className="space-y-4">
        <p className="text-sm font-semibold uppercase tracking-wider text-primary">Synced lyrics</p>
        <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Sing along, word for word.</h2>
        <p className="text-white/65">
          Lyrics scroll with the song and highlight the line you&apos;re on.
          Tap a line to jump there. Japanese, Korean and Hindi lyrics can show
          romanization underneath, so you can follow along even if you
          can&apos;t read the script.
        </p>
        <ul className="space-y-2 text-sm text-white/70">
          {["Line-by-line sync in the full-screen player", "Tap any line to jump to it", "Romanization you can switch on in Settings"].map((x) => (
            <li key={x} className="flex gap-2">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              {x}
            </li>
          ))}
        </ul>
      </div>
      <div
        aria-hidden
        className="rounded-3xl bg-gradient-to-br from-violet-700/60 via-fuchsia-700/30 to-background p-6 ring-1 ring-white/10 sm:p-8"
      >
        <div className="space-y-4">
          {lines.map((l) => (
            <div key={l.t} className="flex gap-4">
              <span className="w-9 shrink-0 pt-1 text-xs tabular-nums text-white/35">{l.t}</span>
              <div>
                <p
                  className={cn(
                    "font-bold leading-snug transition-colors",
                    l.state === "now"
                      ? "text-2xl text-white sm:text-3xl"
                      : l.state === "past"
                        ? "text-lg text-white/35 sm:text-xl"
                        : "text-lg text-white/60 sm:text-xl",
                  )}
                >
                  {l.text}
                </p>
                {"roman" in l && l.roman ? (
                  <p className="text-sm text-white/45">{l.roman}</p>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Playback handoff between devices (mock UI). */
function DevicesDemo() {
  const devices = [
    { icon: Laptop, name: "This laptop", note: "Browser", active: false },
    { icon: Smartphone, name: "Phone", note: "Android app · playing", active: true },
    { icon: Tablet, name: "Tablet", note: "iPhone & iPad app", active: false },
  ];
  return (
    <section className="grid items-center gap-10 lg:grid-cols-2">
      <div aria-hidden className="order-2 rounded-3xl bg-white/[0.04] p-5 ring-1 ring-white/10 sm:p-6 lg:order-1">
        <p className="px-1 text-xs font-semibold uppercase tracking-wider text-white/50">Connect to a device</p>
        <ul className="mt-3 space-y-1.5">
          {devices.map((d) => (
            <li
              key={d.name}
              className={cn(
                "flex items-center gap-3 rounded-xl p-3",
                d.active ? "bg-primary/15 ring-1 ring-primary/40" : "bg-white/[0.03]",
              )}
            >
              <d.icon className={cn("h-5 w-5", d.active ? "text-primary" : "text-white/60")} />
              <div className="min-w-0 flex-1">
                <p className={cn("text-sm font-semibold", d.active && "text-primary")}>{d.name}</p>
                <p className="text-xs text-white/50">{d.note}</p>
              </div>
              {d.active && (
                <span className="flex items-end gap-0.5" aria-hidden>
                  {[8, 14, 10].map((h, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: static decoration
                    <span key={i} className="w-1 rounded-sm bg-primary" style={{ height: h }} />
                  ))}
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
      <div className="order-1 space-y-4 lg:order-2">
        <p className="text-sm font-semibold uppercase tracking-wider text-primary">Every device</p>
        <h2 className="text-3xl font-black tracking-tight sm:text-4xl">Pick up right where you left off.</h2>
        <p className="text-white/65">
          Your queue, position and volume follow you. Start on your laptop,
          then move the music to your phone with one tap, or use your phone
          as a remote for whatever&apos;s playing on your computer.
        </p>
        <ul className="space-y-2 text-sm text-white/70">
          {["Hand playback between devices like a remote", "Download songs for offline listening", "Native Android and iPhone apps, plus the web"].map((x) => (
            <li key={x} className="flex gap-2">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              {x}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

const FAQ = [
  {
    q: "Is Musicy really free?",
    a: "Yes. The free plan has the whole app, lossless audio included. Free listeners hear a short audio ad after about 15 minutes of music. Premium removes the ads.",
  },
  {
    q: "What does lossless mean?",
    a: "Lossless (FLAC) keeps every bit of the original recording, unlike compressed formats that throw detail away to save space. You can switch to a lighter quality any time, for example on mobile data.",
  },
  {
    q: "Which devices can I use?",
    a: "Any modern browser, plus the native Android and iPhone apps. You can move playback between them and download songs to listen offline.",
  },
  {
    q: "How do I get Premium?",
    a: "Premium comes with Serika Premium on your Serika Account. Link your account in Settings and the ads go away on every device.",
  },
  {
    q: "Can I put my own music on Musicy?",
    a: "Yes. Artists can apply on the For Artists page. Once approved, Artist Studio lets you upload releases in lossless quality, edit your profile and see who's listening.",
  },
];

function Faq() {
  return (
    <section className="mx-auto max-w-3xl space-y-6">
      <h2 className="text-center text-3xl font-black tracking-tight sm:text-4xl">Questions</h2>
      <div className="divide-y divide-white/[0.07] rounded-2xl bg-white/[0.03]">
        {FAQ.map((f) => (
          <details key={f.q} className="group px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
              {f.q}
              <span className="text-xl leading-none text-white/50 transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="mt-2.5 text-sm leading-relaxed text-white/65">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

/** Logged-out home: what Musicy is, the real catalogue, and how to join. */
export function LandingPage() {
  const { data } = useCatalogueSize();

  return (
    // A centred column: on wide screens the page shouldn't stretch edge to edge.
    <div className="mx-auto w-full max-w-6xl space-y-20 pb-12 md:space-y-28">
      <style>{`
        @keyframes landing-marquee { from { transform: translateY(0) } to { transform: translateY(-50%) } }
        .landing-marquee { animation: landing-marquee linear infinite; }
        @media (prefers-reduced-motion: reduce) { .landing-marquee { animation: none; } }
      `}</style>

      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-white/[0.02] ring-1 ring-white/[0.06]">
        <div
          aria-hidden
          className="absolute inset-0 bg-[radial-gradient(70%_60%_at_20%_20%,hsl(var(--primary)/0.35),transparent_70%),radial-gradient(50%_50%_at_90%_80%,rgba(236,72,153,0.18),transparent_70%)]"
        />
        <div className="relative grid items-center gap-10 px-6 py-12 md:px-12 lg:grid-cols-[1.15fr_1fr] lg:gap-12 lg:py-0">
          <div className="max-w-xl space-y-6">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/30 px-3 py-1 text-xs font-semibold text-white/85">
              <AudioWaveform className="h-3.5 w-3.5 text-primary" />
              Lossless streaming, free
            </p>
            <h1 className="text-[2.6rem] font-black leading-[1.02] tracking-tight sm:text-6xl">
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

          <div className="relative mx-auto w-full max-w-md">
            {/* Abstract sleeves drifting past (no real artwork: copyright) */}
            <div
              aria-hidden
              className="h-72 [mask-image:linear-gradient(to_bottom,transparent,black_15%,black_85%,transparent)] sm:h-80 lg:h-[30rem]"
            >
              <div className="flex h-full gap-3">
                <ArtColumn offset={0} duration={60} />
                <ArtColumn offset={1} duration={75} reverse />
                <ArtColumn offset={2} duration={68} />
              </div>
            </div>
            <NowPlayingCard />
          </div>
        </div>
      </section>

      <StatsStrip albums={data?.total} />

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

      <LyricsDemo />

      <DevicesDemo />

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

      <Faq />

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
