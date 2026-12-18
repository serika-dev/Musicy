import {
  AudioWaveform,
  Headphones,
  ListMusic,
  MonitorSmartphone,
  Play,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

const FEATURES = [
  {
    icon: AudioWaveform,
    title: "Lossless, always",
    body: "Up to 24-bit FLAC, streamed exactly as it left the studio. No compression, no compromise.",
  },
  {
    icon: ListMusic,
    title: "Mixes that know you",
    body: "Daily mixes and recommendations tuned to what you actually play, refreshed every day.",
  },
  {
    icon: MonitorSmartphone,
    title: "Every device, in sync",
    body: "Hand playback between phone, desktop and browser tabs. Download for offline listening.",
  },
];

/** Home for signed-out visitors. Only shown once we know there's no session. */
export function Landing() {
  return (
    <div className="space-y-4 pb-8 md:space-y-6">
      <section className="relative isolate overflow-hidden rounded-2xl bg-card px-5 py-14 text-center sm:px-6 md:px-12 md:py-24">
        <div
          aria-hidden
          className="absolute inset-0 -z-10 bg-[radial-gradient(60%_70%_at_50%_0%,hsl(var(--primary)/0.35),transparent_70%)]"
        />
        <div className="mx-auto max-w-2xl space-y-6">
          <span className="inline-flex items-center gap-2 rounded-full bg-foreground/[0.08] px-3.5 py-1.5 text-xs font-semibold text-foreground/90">
            <Headphones className="h-3.5 w-3.5 text-primary" />
            24-bit FLAC lossless audio
          </span>
          <h1 className="text-balance text-4xl font-black leading-[1.05] tracking-tight md:text-6xl">
            Music the way it was meant to be heard.
          </h1>
          <p className="mx-auto max-w-xl text-pretty text-base text-muted-foreground md:text-lg">
            Studio-quality streaming, playlists you&apos;ll actually use, and
            mixes that get better the more you listen.
          </p>
          <div className="flex flex-col items-center justify-center gap-3 pt-2 sm:flex-row">
            <Button
              className="h-12 w-full rounded-full px-8 text-base font-bold hover:scale-105 hover:bg-primary sm:w-auto"
              asChild
            >
              <Link href="/register">
                <Play className="!size-4 fill-current" />
                Start listening, it&apos;s free
              </Link>
            </Button>
            <Button
              variant="outline"
              className="h-12 w-full rounded-full border-foreground/50 bg-transparent px-8 text-base font-bold hover:scale-105 hover:border-foreground hover:bg-transparent sm:w-auto"
              asChild
            >
              <Link href="/login">Log in</Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-4">
        {FEATURES.map((f) => (
          <div key={f.title} className="rounded-xl bg-card p-5 md:p-6">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/15 text-primary">
              <f.icon className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-lg font-bold">{f.title}</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              {f.body}
            </p>
          </div>
        ))}
      </section>
    </div>
  );
}
