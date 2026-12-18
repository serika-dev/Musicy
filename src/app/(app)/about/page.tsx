import {
  ArrowRight,
  AudioWaveform,
  Check,
  Code2,
  Download,
  Languages,
  MonitorSmartphone,
  Mic2,
  Podcast,
  Smartphone,
  Sparkles,
  Upload,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { CatalogueStats } from "@/components/marketing/catalogue-stats";

export const metadata: Metadata = {
  title: "About — Serika",
  description:
    "Serika Music is a lossless music streaming platform: FLAC streaming, synced and romanized lyrics, playback across your devices, podcasts, offline downloads, daily mixes and an open developer API.",
};

/** Deterministic bar heights for the decorative waveform (no randomness, so SSR and client agree). */
const WAVE = Array.from({ length: 48 }, (_, i) => {
  const v =
    Math.abs(Math.sin(i * 0.42) * 0.6 + Math.sin(i * 0.17 + 1) * 0.4) * 0.85 +
    0.15;
  return Math.round(v * 100);
});

const FEATURES = [
  {
    icon: AudioWaveform,
    title: "Lossless FLAC streaming",
    body: "Play every track in lossless FLAC. Pick Auto, Low, Medium or High instead when you're on a tight connection.",
    detail: "Auto · 128 · 192 · 320 kbps · FLAC",
    className: "md:col-span-2 md:row-span-2",
    feature: true,
  },
  {
    icon: Languages,
    title: "Synced & romanized lyrics",
    body: "Lyrics that follow the song line by line, with romanization for songs in other scripts.",
  },
  {
    icon: MonitorSmartphone,
    title: "One session, every device",
    body: "Start on your laptop, control it from your phone. Hand playback between devices like Spotify Connect.",
  },
  {
    icon: Sparkles,
    title: "Daily mixes",
    body: "Fresh mixes built around what you listen to, refreshed every day.",
  },
  {
    icon: Podcast,
    title: "Podcasts",
    body: "Follow shows and pick episodes up where you left off, next to your music.",
  },
  {
    icon: Download,
    title: "Offline downloads",
    body: "Save tracks and keep listening without a connection.",
    className: "md:col-span-2",
  },
  {
    icon: Smartphone,
    title: "Native Android & iOS apps",
    body: "Built natively for each platform, not a web page in a wrapper.",
    className: "md:col-span-2",
  },
] as const;

const LISTENER_POINTS = [
  "Lossless audio, with lower quality settings when you need them",
  "Lyrics in sync, romanized when you want them",
  "Your library, mixes and queue on every device",
  "Podcasts and music in one place",
];

const ARTIST_POINTS = [
  "Upload albums, EPs and singles directly",
  "An artist page listeners can follow",
  "Your releases reach followers' feeds as they land",
  "Artist Studio: listeners, plays and followers at a glance",
];

export default function AboutPage() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-16 pb-12 md:gap-20">
      {/* Hero */}
      <section className="relative -mx-4 -mt-4 overflow-hidden px-4 pb-10 pt-12 md:-mx-6 md:-mt-6 md:px-6 md:pt-16 lg:mx-0 lg:mt-0 lg:rounded-3xl lg:border lg:border-border/60 lg:px-12 lg:pb-14">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(120%_80%_at_0%_0%,hsl(var(--primary)/0.45),transparent_60%),radial-gradient(80%_60%_at_100%_100%,hsl(var(--primary)/0.18),transparent_70%)]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-foreground/25 to-transparent"
        />

        <div className="relative grid gap-10 lg:grid-cols-[1.25fr_1fr] lg:items-end">
          <div className="space-y-6">
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-foreground/70">
              About Serika Music
            </p>
            <h1 className="text-[2.6rem] font-black leading-[0.95] tracking-tight sm:text-6xl lg:text-7xl">
              Hear the song
              <br />
              <span className="text-primary">the way it was made.</span>
            </h1>
            <p className="max-w-xl text-base leading-7 text-foreground/75 sm:text-lg">
              Serika Music is a streaming service for people who care how music
              sounds, and for the independent artists who make it. Lossless
              audio, lyrics that keep time, and your listening following you
              from device to device.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link
                href="/register"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-7 text-sm font-bold text-primary-foreground transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Create an account
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/join-artist"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-foreground/20 px-7 text-sm font-bold transition-colors hover:border-foreground/40 hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Mic2 className="h-4 w-4" aria-hidden="true" />
                I&apos;m an artist
              </Link>
            </div>
          </div>

          {/* Decorative waveform */}
          <div
            aria-hidden="true"
            className="flex h-32 items-center gap-[0.1875rem] sm:h-40 lg:h-56"
          >
            {WAVE.map((h, i) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: static decorative bars
                key={i}
                className="flex-1 rounded-full bg-gradient-to-t from-primary/30 via-primary/70 to-foreground/90"
                style={{ height: `${h}%`, opacity: 0.35 + (h / 100) * 0.65 }}
              />
            ))}
          </div>
        </div>
      </section>

      <CatalogueStats />

      {/* Features */}
      <section className="space-y-8">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            What&apos;s inside
          </p>
          <h2 className="text-3xl font-black tracking-tight sm:text-4xl">
            Everything a music app should do, done properly.
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:auto-rows-fr md:grid-cols-4">
          {FEATURES.map((f) => {
            const isFeature = "feature" in f && f.feature;
            return (
              <article
                key={f.title}
                className={[
                  "group relative flex flex-col overflow-hidden rounded-2xl border border-border/60 p-6 transition-colors hover:border-foreground/20",
                  isFeature
                    ? "bg-[linear-gradient(160deg,hsl(var(--primary)/0.35),hsl(var(--primary)/0.08)_55%,transparent)] sm:col-span-2"
                    : "bg-foreground/[0.04]",
                  "className" in f ? f.className : "",
                ].join(" ")}
              >
                <div
                  className={
                    isFeature
                      ? "mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground"
                      : "mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15 text-primary"
                  }
                >
                  <f.icon
                    className={isFeature ? "h-6 w-6" : "h-5 w-5"}
                    aria-hidden="true"
                  />
                </div>
                <h3
                  className={
                    isFeature
                      ? "text-2xl font-black tracking-tight sm:text-3xl"
                      : "text-base font-bold"
                  }
                >
                  {f.title}
                </h3>
                <p
                  className={
                    isFeature
                      ? "mt-3 max-w-md text-base leading-7 text-foreground/75"
                      : "mt-2 text-sm leading-6 text-muted-foreground"
                  }
                >
                  {f.body}
                </p>
                {"detail" in f && f.detail && (
                  <p className="mt-auto pt-8 font-mono text-xs tracking-wide text-foreground/60">
                    {f.detail}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      </section>

      {/* Two audiences */}
      <section className="space-y-8">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Who it&apos;s for
          </p>
          <h2 className="text-3xl font-black tracking-tight sm:text-4xl">
            Two sides of the same song.
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <AudienceCard
            eyebrow="For listeners"
            title="Your music, without the compromises."
            points={LISTENER_POINTS}
            cta={{ href: "/register", label: "Start listening" }}
          />
          <AudienceCard
            eyebrow="For artists"
            title="Release on your own terms."
            points={ARTIST_POINTS}
            cta={{ href: "/join-artist", label: "Join as an artist" }}
            accent
          />
        </div>
      </section>

      {/* Developers */}
      <section className="grid grid-cols-1 items-center gap-8 rounded-2xl border border-border/60 bg-foreground/[0.03] p-6 sm:p-10 lg:grid-cols-[1fr_auto]">
        <div className="space-y-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <Code2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="text-2xl font-black tracking-tight sm:text-3xl">
            Open to build on.
          </h2>
          <p className="max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">
            A public Web API with OAuth apps, oEmbed and an embeddable player
            let you bring Serika into your own projects. Instance admins also
            get an MCP endpoint, so AI tools can help manage the catalogue.
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
          <Link
            href="/developers"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-foreground px-6 text-sm font-bold text-background transition-transform hover:scale-[1.03]"
          >
            Developer portal
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/developers/docs"
            className="inline-flex h-11 items-center justify-center rounded-full border border-foreground/20 px-6 text-sm font-bold transition-colors hover:border-foreground/40 hover:bg-foreground/5"
          >
            Read the docs
          </Link>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="relative overflow-hidden rounded-3xl bg-primary px-6 py-12 text-primary-foreground sm:px-12 sm:py-16">
        <div
          aria-hidden="true"
          className="absolute -right-10 -top-10 h-64 w-64 rounded-full bg-white/10 blur-3xl"
        />
        <div className="relative flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-xl space-y-3">
            <h2 className="text-3xl font-black leading-tight tracking-tight sm:text-5xl">
              Press play.
            </h2>
            <p className="text-base leading-7 opacity-85">
              Make an account to start listening, or bring your music to Serika
              and let people hear it the way you mastered it.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link
              href="/register"
              className="inline-flex h-12 items-center justify-center rounded-full bg-background px-7 text-sm font-bold text-foreground transition-transform hover:scale-[1.03]"
            >
              Create an account
            </Link>
            <Link
              href="/join-artist"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-current/30 px-7 text-sm font-bold transition-colors hover:bg-black/10"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              Upload your music
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

function AudienceCard({
  eyebrow,
  title,
  points,
  cta,
  accent = false,
}: {
  eyebrow: string;
  title: string;
  points: string[];
  cta: { href: string; label: string };
  accent?: boolean;
}) {
  return (
    <article
      className={[
        "flex flex-col rounded-2xl border p-6 sm:p-8",
        accent
          ? "border-primary/40 bg-[linear-gradient(200deg,hsl(var(--primary)/0.22),transparent_60%)]"
          : "border-border/60 bg-foreground/[0.04]",
      ].join(" ")}
    >
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
        {eyebrow}
      </p>
      <h3 className="mt-2 text-2xl font-black tracking-tight">{title}</h3>
      <ul className="mt-6 space-y-3">
        {points.map((p) => (
          <li
            key={p}
            className="flex gap-3 text-sm leading-6 text-foreground/80"
          >
            <Check
              className="mt-0.5 h-4 w-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            {p}
          </li>
        ))}
      </ul>
      <Link
        href={cta.href}
        className="mt-8 inline-flex items-center gap-2 self-start text-sm font-bold text-primary hover:underline underline-offset-4"
      >
        {cta.label}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </article>
  );
}
