"use client";

import { ArrowUp } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/ui/logo";
import { cn } from "@/lib/utils";

const PAGES = [
  { label: "About", href: "/about" },
  { label: "Support", href: "/support" },
  { label: "Contact", href: "/contact" },
  { label: "Developers", href: "/developers" },
  { label: "For artists", href: "/join-artist" },
  { label: "For labels", href: "/distributors" },
];

const RULES = [
  { label: "Terms", href: "/terms" },
  { label: "Privacy", href: "/privacy" },
  { label: "Cookies", href: "/cookies" },
  { label: "Acceptable use", href: "/acceptable-use" },
  { label: "Copyright", href: "/copyright" },
  { label: "Artist terms", href: "/artist-terms" },
  { label: "Licenses", href: "/licenses" },
];

function Links({
  label,
  links,
  className,
}: {
  label: string;
  links: { label: string; href: string }[];
  className?: string;
}) {
  const pathname = usePathname();
  return (
    <nav aria-label={label}>
      <ul className={cn("flex flex-wrap items-center", className)}>
        {links.map(({ label, href }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              className="inline-block rounded-md py-2 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-foreground/70 aria-[current]:text-foreground"
            >
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Two quiet lines at the end of every page. */
export function SiteFooter({ className }: { className?: string }) {
  const pathname = usePathname();
  return (
    <footer
      className={cn(
        "mx-4 mt-14 border-t border-foreground/10 pb-5 pt-5 md:mx-6 lg:mx-8 lg:pb-1",
        // Hidden rather than left out, so server and browser agree on the page.
        pathname?.startsWith("/admin") && "hidden",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <Link
          href="/"
          aria-label="Musicy home"
          className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-foreground/70"
        >
          <Logo size="sm" />
        </Link>
        <Links
          label="About Musicy"
          links={PAGES}
          className="gap-x-6 text-sm font-medium text-foreground/80"
        />
      </div>
      <div className="mt-2 flex items-center justify-between gap-4 text-[0.8125rem] text-muted-foreground">
        <div className="flex flex-wrap items-center gap-x-5">
          <p className="py-2">© {new Date().getFullYear()} Serika</p>
          <Links label="Legal" links={RULES} className="gap-x-5" />
        </div>
        <button
          type="button"
          aria-label="Back to top"
          title="Back to top"
          onClick={(e) =>
            (e.currentTarget.closest("main") ?? window).scrollTo({
              top: 0,
              behavior: "smooth",
            })
          }
          className="springy flex size-10 shrink-0 cursor-pointer items-center justify-center self-end rounded-full outline-none hover:bg-foreground/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-foreground/70"
        >
          <ArrowUp className="size-[1.125rem]" />
        </button>
      </div>
    </footer>
  );
}
