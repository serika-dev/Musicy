import { ArrowRight, ArrowUpRight, Info, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

/** Shared date for the legal pages, shown under each title. */
export const LEGAL_UPDATED = "18 December 2026";
export const LEGAL_UPDATED_ISO = "2026-12-18";
export const SUPPORT_EMAIL = "support@serika.dev";

export type TocItem = { id: string; title: string };

/** The legal and policy pages, in the order they're listed in "Related". */
export const LEGAL_PAGES = [
  {
    href: "/terms",
    title: "Terms of Service",
    blurb: "The agreement for using Serika Music.",
  },
  {
    href: "/privacy",
    title: "Privacy Policy",
    blurb: "What we store about you, and why.",
  },
  {
    href: "/cookies",
    title: "Cookies & Storage",
    blurb: "Every cookie and browser key we set.",
  },
  {
    href: "/acceptable-use",
    title: "Acceptable Use",
    blurb: "What's allowed on Musicy, and what isn't.",
  },
  {
    href: "/copyright",
    title: "Copyright & DMCA",
    blurb: "Report infringement or send a counter-notice.",
  },
  {
    href: "/artist-terms",
    title: "Artist Terms",
    blurb: "Extra terms for artists using Artist Studio.",
  },
  {
    href: "/distributors",
    title: "For Distributors",
    blurb: "Deliver a catalogue as a label or distributor.",
  },
] as const;

export type LegalHref = (typeof LEGAL_PAGES)[number]["href"];

/** Look up a section's number and title from the page's table of contents. */
export function section(toc: readonly TocItem[], id: string) {
  const i = toc.findIndex((t) => t.id === id);
  if (i < 0) throw new Error(`Unknown legal section: ${id}`);
  return { id, n: i + 1, title: toc[i].title };
}

const pad = (n: number) => String(n).padStart(2, "0");

export function LegalPage({
  eyebrow = "Legal",
  title,
  lead,
  updated = LEGAL_UPDATED,
  toc,
  summary,
  current,
  children,
}: {
  eyebrow?: string;
  title: string;
  lead: ReactNode;
  updated?: string | null;
  toc: readonly TocItem[];
  /** "The short version": a plain-English digest shown above the sections. */
  summary?: ReactNode;
  current: LegalHref;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 pb-12 md:gap-14">
      {/* Hero */}
      <section className="relative -mx-4 -mt-4 overflow-hidden px-4 pb-8 pt-12 md:-mx-6 md:-mt-6 md:px-6 md:pt-16 lg:mx-0 lg:mt-0 lg:rounded-3xl lg:border lg:border-border/60 lg:px-12 lg:pb-12">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(110%_90%_at_0%_0%,hsl(var(--primary)/0.38),transparent_60%),radial-gradient(70%_60%_at_100%_100%,hsl(var(--primary)/0.14),transparent_70%)]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-foreground/25 to-transparent"
        />
        <div className="relative max-w-3xl space-y-4">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-foreground/70">
            {eyebrow}
          </p>
          <h1 className="text-[2.6rem] font-black leading-[0.95] tracking-tight sm:text-6xl">
            {title}
          </h1>
          <div className="max-w-2xl text-base leading-7 text-foreground/75 sm:text-lg">
            {lead}
          </div>
          {updated && (
            <p className="pt-1 font-mono text-xs tracking-wide text-foreground/60">
              Last updated <time dateTime={LEGAL_UPDATED_ISO}>{updated}</time>
            </p>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[14rem_minmax(0,1fr)] xl:gap-16">
        {/* Table of contents */}
        <aside className="lg:sticky lg:top-6 lg:max-h-[calc(100vh-3rem)] lg:self-start lg:overflow-y-auto">
          <details className="group rounded-2xl border border-border/60 bg-foreground/[0.03] lg:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-bold [&::-webkit-details-marker]:hidden">
              On this page
              <span className="text-xs font-normal text-muted-foreground group-open:hidden">
                {toc.length} sections
              </span>
            </summary>
            <div className="border-t border-border/60 px-3 py-3">
              <TocList toc={toc} />
            </div>
          </details>
          <nav aria-label="On this page" className="hidden lg:block">
            <p className="mb-3 px-3 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
              On this page
            </p>
            <TocList toc={toc} />
          </nav>
        </aside>

        <article className="min-w-0 space-y-12">
          {summary && (
            <section
              aria-labelledby="short-version"
              className="rounded-2xl border border-primary/40 bg-[linear-gradient(135deg,hsl(var(--primary)/0.18),transparent_65%)] p-6 sm:p-8"
            >
              <p
                id="short-version"
                className="text-xs font-semibold uppercase tracking-[0.2em] text-primary"
              >
                The short version
              </p>
              <div className="mt-4 text-[0.9375rem] leading-7 text-foreground/85 [&_li]:pl-1 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 [&_ul]:marker:text-primary">
                {summary}
              </div>
              <p className="mt-4 text-xs leading-5 text-muted-foreground">
                This summary is here to help you read the page. The full text
                below is what applies.
              </p>
            </section>
          )}

          {children}

          <RelatedLegal current={current} />
        </article>
      </div>
    </div>
  );
}

function TocList({ toc }: { toc: readonly TocItem[] }) {
  return (
    <ol className="space-y-0.5">
      {toc.map((t, i) => (
        <li key={t.id}>
          <a
            href={`#${t.id}`}
            className="flex gap-3 rounded-lg px-3 py-1.5 text-sm leading-5 text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="w-5 shrink-0 font-mono text-xs leading-5 text-primary/80">
              {pad(i + 1)}
            </span>
            <span>{t.title}</span>
          </a>
        </li>
      ))}
    </ol>
  );
}

export function LegalSection({
  id,
  n,
  title,
  children,
}: {
  id: string;
  n: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="scroll-mt-6 border-t border-border/60 pt-10"
    >
      <div className="flex items-baseline gap-4">
        <span
          aria-hidden="true"
          className="font-mono text-sm font-semibold text-primary"
        >
          {pad(n)}
        </span>
        <h2
          id={`${id}-title`}
          className="text-2xl font-black tracking-tight sm:text-[1.75rem]"
        >
          <a
            href={`#${id}`}
            className="hover:underline decoration-primary/50 underline-offset-8"
          >
            {title}
          </a>
        </h2>
      </div>
      <div className="mt-5 max-w-3xl space-y-4 text-[0.9375rem] leading-7 text-foreground/80 sm:pl-10">
        {children}
      </div>
    </section>
  );
}

export function Sub({
  id,
  children,
}: {
  id?: string;
  children: ReactNode;
}) {
  return (
    <h3
      id={id}
      className="scroll-mt-6 pt-3 text-base font-bold tracking-tight text-foreground"
    >
      {children}
    </h3>
  );
}

export function Bullets({ children }: { children: ReactNode }) {
  return (
    <ul className="list-disc space-y-2 pl-5 marker:text-primary [&>li]:pl-1">
      {children}
    </ul>
  );
}

export function Steps({ children }: { children: ReactNode }) {
  return (
    <ol className="list-decimal space-y-2.5 pl-5 marker:font-bold marker:text-primary [&>li]:pl-1">
      {children}
    </ol>
  );
}

export function B({ children }: { children: ReactNode }) {
  return <strong className="font-semibold text-foreground">{children}</strong>;
}

export function Code({ children }: { children: ReactNode }) {
  return (
    <code className="rounded bg-foreground/10 px-1.5 py-0.5 font-mono text-[0.8125rem] text-foreground">
      {children}
    </code>
  );
}

/** Inline link: internal routes use next/link, everything else a plain anchor. */
export function L({ href, children }: { href: string; children: ReactNode }) {
  const className =
    "font-semibold text-foreground underline decoration-primary/60 underline-offset-4 hover:decoration-primary";
  if (href.startsWith("/")) {
    return (
      <Link href={href} className={className}>
        {children}
      </Link>
    );
  }
  const external = /^https?:\/\//.test(href);
  return (
    <a
      href={href}
      className={className}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {children}
      {external && <span className="sr-only"> (opens in a new tab)</span>}
    </a>
  );
}

export function Email({ address = SUPPORT_EMAIL }: { address?: string }) {
  return <L href={`mailto:${address}`}>{address}</L>;
}

export function Callout({
  title,
  tone = "info",
  children,
}: {
  title?: string;
  tone?: "info" | "warning";
  children: ReactNode;
}) {
  const Icon = tone === "warning" ? TriangleAlert : Info;
  return (
    <div
      className={[
        "flex gap-3 rounded-xl border p-4 sm:p-5",
        tone === "warning"
          ? "border-amber-500/40 bg-amber-500/[0.07]"
          : "border-border/60 bg-foreground/[0.04]",
      ].join(" ")}
    >
      <Icon
        className={[
          "mt-1 h-4 w-4 shrink-0",
          tone === "warning" ? "text-amber-400" : "text-primary",
        ].join(" ")}
        aria-hidden="true"
      />
      <div className="space-y-2 text-sm leading-6 text-foreground/80">
        {title && <p className="font-bold text-foreground">{title}</p>}
        {children}
      </div>
    </div>
  );
}

/** A small reference table. Each row needs a unique `key`; cells follow `head`. */
export function DataTable({
  caption,
  head,
  rows,
}: {
  caption?: string;
  head: readonly string[];
  rows: readonly { key: string; cells: readonly ReactNode[] }[];
}) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
      <table className="w-full min-w-[36rem] border-collapse overflow-hidden rounded-xl text-left text-sm ring-1 ring-border/60">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead className="bg-foreground/[0.05] text-xs uppercase tracking-wider text-muted-foreground">
          <tr>
            {head.map((h) => (
              <th key={h} scope="col" className="px-4 py-3 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {rows.map((row) => (
            <tr key={row.key} className="align-top">
              {row.cells.map((cell, i) => (
                <td
                  key={`${row.key}-${head[i]}`}
                  className={
                    i === 0
                      ? "px-4 py-3 font-medium text-foreground"
                      : "px-4 py-3 leading-6 text-foreground/75"
                  }
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A labelled card used for contact details and "send it here" boxes. */
export function InfoCard({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border/60 bg-foreground/[0.03] p-5">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
        {label}
      </p>
      <div className="mt-2 space-y-2 text-sm leading-6 text-foreground/85">
        {children}
      </div>
    </div>
  );
}

function RelatedLegal({ current }: { current: LegalHref }) {
  const pages = LEGAL_PAGES.filter((p) => p.href !== current);
  return (
    <nav
      aria-labelledby="related-legal"
      className="space-y-5 border-t border-border/60 pt-10"
    >
      <h2 id="related-legal" className="text-lg font-black tracking-tight">
        Related policies
      </h2>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {pages.map((p) => (
          <li key={p.href}>
            <Link
              href={p.href}
              className="group flex h-full flex-col rounded-xl border border-border/60 bg-foreground/[0.03] p-4 transition-colors hover:border-foreground/20 hover:bg-foreground/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex items-center justify-between gap-2 text-sm font-bold">
                {p.title}
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                  aria-hidden="true"
                />
              </span>
              <span className="mt-1 text-xs leading-5 text-muted-foreground">
                {p.blurb}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
        Questions about any of these? Email
        <a
          href={`mailto:${SUPPORT_EMAIL}`}
          className="inline-flex items-center gap-1 font-semibold text-foreground underline decoration-primary/60 underline-offset-4 hover:decoration-primary"
        >
          {SUPPORT_EMAIL}
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </p>
    </nav>
  );
}
