"use client";

import { useQuery } from "@tanstack/react-query";
import { LogOut, Mic2, Search, Settings, Shield, User, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { useEffect, useRef } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Logo } from "@/components/ui/logo";
import { setSearchQuery, useSearchQuery } from "@/lib/search-query";
import { SIDEBAR_RAIL, useSidebarPrefs } from "@/lib/sidebar-prefs";
import { cn } from "@/lib/utils";

const PLACES = [
  { label: "Home", href: "/" },
  { label: "Explore", href: "/search", also: ["/genres"] },
  { label: "Mixes", href: "/daily-mixes", also: ["/daily-mixes/"] },
  { label: "Podcasts", href: "/podcasts", also: ["/podcasts/"] },
];

interface HeaderProps {
  /**
   * How it sits over a page whose cover runs to the top of a phone screen:
   * gone for members, or just the wordmark and "Log in" for visitors.
   */
  overArt?: "hidden" | "clear";
}

export function Header({ overArt }: HeaderProps = {}) {
  const { data: session, status } = useSession();
  // Artists get Artist Studio in the menu; everyone else a way to join.
  const { data: myArtists } = useQuery<{ artists: { id: string }[] }>({
    queryKey: ["artist-applications"],
    queryFn: async () => {
      const res = await fetch("/api/artist-applications");
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    enabled: status === "authenticated",
    staleTime: 5 * 60 * 1000,
  });
  const runsArtist = (myArtists?.artists.length ?? 0) > 0;
  const router = useRouter();
  const pathname = usePathname();
  const sidebar = useSidebarPrefs();
  // Folded, the library is narrower than the name above it.
  const side = `${sidebar.collapsed ? SIDEBAR_RAIL + 2.5 : sidebar.width - 0.75}rem`;
  const searchQuery = useSearchQuery();
  const searchRef = useRef<HTMLInputElement>(null);

  // "/" or Cmd/Ctrl+K jumps to search from anywhere, as in most music apps.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target?.isContentEditable ||
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT";
      if (
        (e.key === "k" && (e.metaKey || e.ctrlKey)) ||
        (e.key === "/" && !typing)
      ) {
        if (!searchRef.current || searchRef.current.offsetParent === null)
          return;
        e.preventDefault();
        searchRef.current.focus();
        searchRef.current.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    // On the search page the results already follow the typing.
    if (searchQuery.trim() && pathname !== "/search") {
      router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const userInitials = session?.user?.name
    ? session.user.name
        .split(" ")
        .map((n: string) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : session?.user?.email?.[0]?.toUpperCase() || "?";

  const isAdmin = session?.user?.role === "ADMIN";
  const avatarSrc = session?.user?.avatarUrl || session?.user?.image || "";

  return (
    <header
      data-over-art={overArt}
      className={cn(
        "sticky top-0 z-50 bg-background lg:bg-transparent",
        overArt === "hidden" && "max-lg:hidden",
        overArt === "clear" &&
          "max-lg:absolute max-lg:inset-x-0 max-lg:bg-transparent max-lg:pt-[env(safe-area-inset-top)] max-lg:[&>div>a:first-child]:[filter:brightness(0)_invert(1)_drop-shadow(0_1px_6px_rgb(0_0_0/0.7))]",
      )}
    >
      <div className="flex h-14 w-full items-center justify-between gap-3 px-4 lg:h-16 lg:px-3.5">
        {/* As wide as the library under it, so the places line up with the page. */}
        <div
          className="flex shrink-0 items-center lg:w-[var(--side)] lg:transition-[width] lg:duration-300"
          style={{ "--side": side } as React.CSSProperties}
        >
          <Link
            href="/"
            aria-label="Musicy home"
            className="springy rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-foreground/70"
          >
            <Logo size="md" />
          </Link>
        </div>

        <nav
          aria-label="Main"
          className={cn(
            "mr-auto hidden items-center gap-1",
            session && "lg:flex",
          )}
        >
          {PLACES.map(({ label, href, also }) => {
            const here =
              pathname === href || also?.some((p) => pathname?.startsWith(p));
            return (
              <Link
                key={href}
                href={href}
                aria-current={here ? "page" : undefined}
                className={cn(
                  "relative rounded-lg px-3 py-2 text-[0.9375rem] font-semibold outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-foreground/70",
                  "after:absolute after:inset-x-3 after:bottom-0.5 after:h-0.5 after:origin-left after:rounded-full after:bg-primary after:transition-transform after:duration-300 after:ease-out",
                  here
                    ? "text-foreground after:scale-x-100"
                    : "text-muted-foreground after:scale-x-0 hover:text-foreground",
                )}
              >
                {label}
              </Link>
            );
          })}
        </nav>

        <form
          onSubmit={handleSearch}
          role="search"
          className="group/search relative ml-auto hidden h-10 w-full max-w-md md:block lg:w-64 lg:max-w-none lg:shrink-0 lg:transition-[width] lg:duration-300 lg:ease-out lg:focus-within:w-[24rem] xl:w-72 xl:focus-within:w-[30rem]"
        >
          <Search className="pointer-events-none absolute left-3 top-1/2 size-[1.125rem] -translate-y-1/2 text-muted-foreground transition-colors group-focus-within/search:text-foreground" />
          <input
            ref={searchRef}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Escape") return;
              if (searchQuery) setSearchQuery("");
              else e.currentTarget.blur();
            }}
            placeholder="Search"
            aria-label="Search songs, artists, albums"
            className="h-full w-full rounded-xl bg-foreground/[0.07] pl-10 pr-10 text-[0.9375rem] outline-none transition-colors placeholder:text-muted-foreground hover:bg-foreground/[0.1] focus:bg-foreground/[0.12] focus-visible:ring-2 focus-visible:ring-foreground/40 [&::-webkit-search-cancel-button]:hidden"
          />
          {searchQuery ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setSearchQuery("");
                searchRef.current?.focus();
              }}
              className="absolute right-1 top-1 flex size-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-foreground/70"
            >
              <X className="size-4" />
            </button>
          ) : (
            <kbd
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 font-sans text-sm text-muted-foreground transition-opacity group-focus-within/search:opacity-0 lg:block"
            >
              /
            </kbd>
          )}
        </form>

        {/* Mobile search icon */}
        <Button
          variant="ghost"
          size="icon"
          asChild
          className={cn(
            "ml-auto shrink-0 rounded-full md:hidden",
            overArt && "hidden",
          )}
        >
          <Link href="/search" aria-label="Search">
            <Search className="!size-5" />
          </Link>
        </Button>

        {/* Right Controls */}
        <div className="flex shrink-0 items-center justify-end gap-3 lg:ml-1">
          {status === "loading" ? (
            <div className="w-8 h-8 animate-spin rounded-full border-b-2 border-primary" />
          ) : session ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  className="springy relative size-10 rounded-full p-0 hover:bg-foreground/10"
                  aria-label="Account menu"
                >
                  <Avatar className="size-9 overflow-hidden rounded-full">
                    <AvatarImage
                      src={avatarSrc}
                      alt={session.user?.name || "Profile"}
                    />
                    <AvatarFallback className="bg-primary/20 text-primary text-xs font-bold">
                      {userInitials}
                    </AvatarFallback>
                  </Avatar>
                  {isAdmin && (
                    <span className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-gradient-to-br from-primary to-fuchsia-500 shadow-md shadow-primary/30 ring-2 ring-background">
                      <Shield className="h-2.5 w-2.5 text-primary-foreground" />
                    </span>
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                sideOffset={8}
                className="w-64 rounded-xl border-border/60 bg-popover p-1.5 shadow-2xl"
              >
                <DropdownMenuLabel className="p-3">
                  <div className="flex items-center gap-3">
                    <Avatar className="h-10 w-10">
                      <AvatarImage
                        src={avatarSrc}
                        alt={session.user?.name || "Profile"}
                      />
                      <AvatarFallback className="bg-primary/20 text-primary text-sm font-bold">
                        {userInitials}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex flex-col">
                      <p className="text-sm font-semibold leading-tight">
                        {session.user?.name || "User"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        @{session.user?.username || session.user?.email}
                      </p>
                      {isAdmin && (
                        <span className="text-[0.625rem] font-medium text-primary bg-primary/10 px-1.5 py-0.5 rounded mt-1 w-fit">
                          Admin
                        </span>
                      )}
                    </div>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator className="bg-border/50" />
                <DropdownMenuItem asChild className="cursor-pointer">
                  <Link href="/profile">
                    <User className="mr-2 h-4 w-4" />
                    Profile
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="cursor-pointer">
                  {runsArtist ? (
                    <Link href="/studio">
                      <Mic2 className="mr-2 h-4 w-4" />
                      Artist Studio
                    </Link>
                  ) : (
                    <Link href="/join-artist">
                      <Mic2 className="mr-2 h-4 w-4" />
                      For artists
                    </Link>
                  )}
                </DropdownMenuItem>
                <DropdownMenuItem asChild className="cursor-pointer">
                  <Link href="/settings">
                    <Settings className="mr-2 h-4 w-4" />
                    Settings
                  </Link>
                </DropdownMenuItem>
                {isAdmin && (
                  <>
                    <DropdownMenuSeparator className="bg-border/50" />
                    <DropdownMenuItem asChild className="cursor-pointer">
                      <Link href="/admin" className="text-primary">
                        <Shield className="mr-2 h-4 w-4" />
                        Admin Panel
                      </Link>
                    </DropdownMenuItem>
                  </>
                )}
                <DropdownMenuSeparator className="bg-border/50" />
                <DropdownMenuItem
                  onClick={() => signOut({ callbackUrl: "/login" })}
                  className="text-destructive focus:text-destructive cursor-pointer"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button
              className="h-10 rounded-full bg-foreground px-6 font-semibold text-background hover:scale-105 hover:bg-foreground"
              asChild
            >
              <Link href="/login">Log in</Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
