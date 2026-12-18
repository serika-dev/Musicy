import {
  AudioWaveform,
  BadgeCheck,
  BarChart3,
  EyeOff,
  FolderUp,
  Languages,
  MonitorSmartphone,
} from "lucide-react";
import Link from "next/link";
import { ArtistApplication } from "@/components/studio/artist-application";

export const metadata = {
  title: "For Artists — Musicy",
  description:
    "Put your music on Musicy in lossless quality, run your own artist profile and see who's listening.",
};

const FEATURES = [
  {
    icon: AudioWaveform,
    title: "Heard the way you mixed it",
    body: "Upload FLAC or WAV and listeners stream the lossless master. Smaller versions for mobile data are made for you.",
  },
  {
    icon: FolderUp,
    title: "Release from a folder",
    body: "Drop an album, EP or single. Titles, track numbers and cover art are read straight from your files.",
  },
  {
    icon: BarChart3,
    title: "See who's listening",
    body: "Artist Studio shows listeners and plays over the last 28 days, followers, and your top songs.",
  },
  {
    icon: BadgeCheck,
    title: "A profile that's yours",
    body: "A verified badge, your own photo, banner, bio and website on your artist page.",
  },
  {
    icon: EyeOff,
    title: "Publish when you're ready",
    body: "Upload a release hidden and switch it public on release day. Hide it again at any time.",
  },
  {
    icon: Languages,
    title: "Lyrics that keep up",
    body: "Synced lyrics, with romanization for Japanese, Korean and Chinese, follow along as your songs play.",
  },
];

const STEPS = [
  {
    title: "Apply",
    body: "Tell us your artist name and link to your music. Already on Musicy? Claim your existing artist instead.",
  },
  {
    title: "We check it's you",
    body: "Someone on the team reviews every application by hand to keep profiles in the right hands.",
  },
  {
    title: "Open Artist Studio",
    body: "Once approved, Artist Studio appears in your account menu. Upload, publish and edit your profile.",
  },
];

const FAQ = [
  {
    q: "My music is already on Musicy. Can I take over the profile?",
    a: "Yes. Choose “Yes, claim my artist” in the form and pick your artist. Once we've confirmed it's you, the profile, its releases and its followers are yours to run.",
  },
  {
    q: "Which formats can I upload?",
    a: "FLAC, WAV, ALAC/M4A, MP3, AAC, OGG and Opus. Lossless files (FLAC or WAV) give listeners the best quality. Each file can be up to 140 MB.",
  },
  {
    q: "Can I run more than one artist?",
    a: "Yes. Apply once for each artist; they all show up in Artist Studio and you can switch between them.",
  },
  {
    q: "How do I change my artist name?",
    a: "Names are tied to search and other people's playlists, so we change them for you. Get in touch through the contact page.",
  },
];

export default function JoinArtistPage() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-16 pb-10">
      {/* Hero */}
      <section className="relative -mx-4 -mt-4 overflow-hidden px-6 pb-12 pt-16 md:-mx-6 md:-mt-6 md:px-10 lg:-mx-8 lg:-mt-6 lg:rounded-b-3xl">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,hsl(var(--primary)/0.45),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(236,72,153,0.25),transparent_50%)]" />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-background" />
        <div className="relative max-w-3xl space-y-6">
          <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/30 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-white/80">
            <MonitorSmartphone className="h-3.5 w-3.5" /> Musicy for Artists
          </p>
          <h1 className="text-4xl font-black leading-[1.05] tracking-tight sm:text-6xl">
            Your music, in full quality, on your terms.
          </h1>
          <p className="max-w-2xl text-base leading-7 text-white/75 sm:text-lg">
            Put your releases on Musicy in lossless quality, run your own
            verified profile, and see who&apos;s listening on the web, Android
            and iPhone.
          </p>
          <div className="flex flex-wrap gap-3">
            <a
              href="#apply"
              className="inline-flex h-11 items-center rounded-full bg-primary px-7 text-sm font-bold text-primary-foreground transition-transform hover:scale-[1.03]"
            >
              Apply now
            </a>
            <Link
              href="/studio"
              className="inline-flex h-11 items-center rounded-full border border-white/15 bg-white/5 px-7 text-sm font-bold text-white transition-colors hover:bg-white/10"
            >
              Open Artist Studio
            </Link>
          </div>
        </div>
      </section>

      {/* What you get */}
      <section className="space-y-6">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
          What you get
        </h2>
        <div className="grid grid-cols-1 gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.title} className="space-y-2">
              <f.icon className="h-6 w-6 text-primary" />
              <h3 className="font-semibold">{f.title}</h3>
              <p className="text-sm leading-6 text-muted-foreground">
                {f.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="space-y-6">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
          How joining works
        </h2>
        <ol className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li
              key={s.title}
              className="relative rounded-2xl bg-secondary/40 p-5"
            >
              <span className="text-5xl font-black text-primary/30">
                {i + 1}
              </span>
              <h3 className="mt-2 font-semibold">{s.title}</h3>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                {s.body}
              </p>
            </li>
          ))}
        </ol>
      </section>

      {/* Apply */}
      <section id="apply" className="scroll-mt-6 space-y-6">
        <div>
          <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Apply to join
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Takes a couple of minutes. You can check back here for your status.
          </p>
        </div>
        <ArtistApplication />
      </section>

      {/* FAQ */}
      <section className="space-y-4">
        <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Questions
        </h2>
        <div className="divide-y divide-border/60 rounded-2xl bg-secondary/30">
          {FAQ.map((item) => (
            <details
              key={item.q}
              className="group p-5 [&_summary::-webkit-details-marker]:hidden"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                {item.q}
                <span className="text-xl leading-none text-muted-foreground transition-transform group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                {item.a}
              </p>
            </details>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          Something else?{" "}
          <Link href="/contact" className="text-foreground underline">
            Get in touch
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
