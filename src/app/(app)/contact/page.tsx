import {
  ArrowRight,
  ArrowUpRight,
  Bug,
  ChevronDown,
  Code2,
  LifeBuoy,
  Mail,
  MessageCircle,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { CopyButton } from "@/components/marketing/copy-button";

export const metadata: Metadata = {
  title: "Contact — Serika",
  description:
    "Reach the Serika Music team: email support, bug reports, developer help and the Serikacord community, plus answers to common questions.",
};

const SUPPORT_EMAIL = "support@serika.dev";

const CHANNELS = [
  {
    icon: Bug,
    title: "Report a bug",
    description:
      "Something broken or behaving oddly? File it on GitHub so it can be tracked and fixed. Check the help center first in case it's a known question.",
    primary: {
      label: "Open an issue",
      href: "https://github.com/serika-dev/Musicy/issues",
      external: true,
    },
    secondary: { label: "Help center", href: "/support" },
  },
  {
    icon: Code2,
    title: "Developers",
    description:
      "API access, OAuth apps, oEmbed and the embeddable player. The docs cover authentication and every endpoint.",
    primary: { label: "Developer portal", href: "/developers" },
    secondary: { label: "Docs", href: "/developers/docs" },
  },
  {
    icon: MessageCircle,
    title: "Community",
    description:
      "Chat with other listeners and artists, share playlists and hear about what's new on Serikacord.",
    primary: {
      label: "Join Serikacord",
      href: "https://serika.cc/serika",
      external: true,
    },
  },
] as const;

const FAQ: { q: string; a: ReactNode }[] = [
  {
    q: "How do I change my username, display name, photo or password?",
    a: (
      <>
        Open <FaqLink href="/profile">your profile</FaqLink> and choose{" "}
        <strong>Edit profile</strong> for your name, username, avatar and
        banner. You can change your password from the <strong>Account</strong>{" "}
        section on the same page.
      </>
    ),
  },
  {
    q: "Music won't play, or doesn't sound as good as it should.",
    a: (
      <>
        Check your streaming quality under{" "}
        <FaqLink href="/settings?section=audio">Settings → Audio</FaqLink>.
        Lossless needs a steady connection; Auto picks for you. If playback
        still fails, the <FaqLink href="/support">help center</FaqLink> has
        troubleshooting tips, or report it as a bug with your browser or device.
      </>
    ),
  },
  {
    q: "Where do I change lyrics, playback or device settings?",
    a: (
      <>
        Everything lives in <FaqLink href="/settings">Settings</FaqLink>: lyrics
        and romanization, playback, connected devices, appearance and privacy.
      </>
    ),
  },
  {
    q: "How do I get my music on Serika?",
    a: (
      <>
        Start on the <FaqLink href="/join-artist">Join as an artist</FaqLink>{" "}
        page, which walks you through getting artist access and uploading your
        releases.
      </>
    ),
  },
  {
    q: "How do I delete my account?",
    a: (
      <>
        Follow the steps in{" "}
        <FaqLink href="/how-to-delete">How to delete your account</FaqLink>. If
        you get stuck, email us from the address on your account.
      </>
    ),
  },
  {
    q: "What do you do with my data?",
    a: (
      <>
        The <FaqLink href="/privacy">Privacy policy</FaqLink> explains what we
        collect and why, and the{" "}
        <FaqLink href="/terms">Terms of service</FaqLink> cover the rules for
        using Serika.
      </>
    ),
  },
  {
    q: "I found content that infringes my rights or breaks the rules.",
    a: (
      <>
        Email{" "}
        <FaqLink href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</FaqLink> with
        a link to the track, album or profile and an explanation, and we&apos;ll
        look into it.
      </>
    ),
  },
];

const INCLUDE = [
  "Your username (never your password)",
  "The page or track link, if there is one",
  "Your device, browser or app version",
  "What you did, what you expected, what happened",
];

export default function ContactPage() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-14 pb-12 md:gap-16">
      {/* Hero */}
      <section className="relative -mx-4 -mt-4 overflow-hidden px-4 pb-8 pt-12 md:-mx-6 md:-mt-6 md:px-6 md:pt-16 lg:mx-0 lg:mt-0 lg:rounded-3xl lg:border lg:border-border/60 lg:px-12 lg:pb-12">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(110%_90%_at_100%_0%,hsl(var(--primary)/0.4),transparent_60%)]"
        />
        <div className="relative max-w-2xl space-y-4">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-foreground/70">
            Contact
          </p>
          <h1 className="text-[2.6rem] font-black leading-[0.95] tracking-tight sm:text-6xl">
            How can we help?
          </h1>
          <p className="text-base leading-7 text-foreground/75 sm:text-lg">
            Pick the channel that fits. Many questions are already answered
            further down this page.
          </p>
        </div>
      </section>

      {/* Channels */}
      <section aria-labelledby="channels" className="space-y-6">
        <h2 id="channels" className="sr-only">
          Ways to reach us
        </h2>

        {/* Email: the main channel */}
        <article className="grid gap-6 rounded-2xl border border-primary/40 bg-[linear-gradient(135deg,hsl(var(--primary)/0.22),transparent_65%)] p-6 sm:p-8 lg:grid-cols-[1.4fr_1fr]">
          <div className="space-y-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Mail className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="text-2xl font-black tracking-tight">
              Email support
            </h3>
            <p className="max-w-lg text-sm leading-6 text-muted-foreground sm:text-base sm:leading-7">
              Account help, playback problems, partnerships, press, or anything
              that doesn&apos;t fit elsewhere.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <a
                href={`mailto:${SUPPORT_EMAIL}`}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {SUPPORT_EMAIL}
              </a>
              <CopyButton value={SUPPORT_EMAIL} label="Copy email address" />
            </div>
          </div>
          <div className="rounded-xl border border-border/60 bg-background/60 p-5">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
              Help us help you faster
            </p>
            <ul className="mt-3 space-y-2">
              {INCLUDE.map((item) => (
                <li
                  key={item}
                  className="flex gap-2.5 text-sm leading-6 text-foreground/80"
                >
                  <span
                    className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                    aria-hidden="true"
                  />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </article>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {CHANNELS.map((c) => (
            <article
              key={c.title}
              className="flex flex-col rounded-2xl border border-border/60 bg-foreground/[0.03] p-6 transition-colors hover:border-foreground/20"
            >
              <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <c.icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-bold">{c.title}</h3>
              <p className="mt-2 flex-1 text-sm leading-6 text-muted-foreground">
                {c.description}
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
                <ChannelLink {...c.primary} strong />
                {"secondary" in c && <ChannelLink {...c.secondary} />}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section
        aria-labelledby="faq"
        className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_2fr] lg:gap-12"
      >
        <div className="space-y-3 lg:sticky lg:top-24 lg:self-start">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">
            Before you write
          </p>
          <h2 id="faq" className="text-3xl font-black tracking-tight">
            Common questions
          </h2>
          <p className="text-sm leading-6 text-muted-foreground">
            Quick answers with links to the right page. More topics are in the
            help center.
          </p>
          <Link
            href="/support"
            className="inline-flex items-center gap-2 pt-1 text-sm font-bold text-primary underline-offset-4 hover:underline"
          >
            <LifeBuoy className="h-4 w-4" aria-hidden="true" />
            Visit the help center
          </Link>
        </div>

        <div className="divide-y divide-border/60 border-y border-border/60">
          {FAQ.map((item) => (
            <details key={item.q} className="group">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-left text-base font-semibold transition-colors hover:text-primary focus-visible:outline-none focus-visible:text-primary [&::-webkit-details-marker]:hidden">
                {item.q}
                <ChevronDown
                  className="h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <p className="-mt-1 pb-5 pr-9 text-sm leading-7 text-muted-foreground">
                {item.a}
              </p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}

function FaqLink({ href, children }: { href: string; children: ReactNode }) {
  const isInternal = href.startsWith("/");
  const className =
    "font-semibold text-foreground underline decoration-primary/60 underline-offset-4 hover:decoration-primary";
  return isInternal ? (
    <Link href={href} className={className}>
      {children}
    </Link>
  ) : (
    <a href={href} className={className}>
      {children}
    </a>
  );
}

function ChannelLink({
  label,
  href,
  external,
  strong,
}: {
  label: string;
  href: string;
  external?: boolean;
  strong?: boolean;
}) {
  const className = strong
    ? "inline-flex items-center gap-1.5 text-sm font-bold text-primary underline-offset-4 hover:underline"
    : "inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground underline-offset-4 hover:text-foreground hover:underline";
  const Icon = external ? ArrowUpRight : ArrowRight;
  const content = (
    <>
      {label}
      <Icon className="h-4 w-4" aria-hidden="true" />
    </>
  );
  return external ? (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
    >
      {content}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  ) : (
    <Link href={href} className={className}>
      {content}
    </Link>
  );
}
