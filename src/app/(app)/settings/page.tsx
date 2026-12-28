"use client";

import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  Check,
  Crown,
  Globe,
  Languages,
  Laptop,
  Link2,
  Loader2,
  Music,
  Palette,
  Play,
  Radio,
  RotateCcw,
  Shield,
  Sparkles,
  Speaker,
  Unlink,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import { toast } from "sonner";
import { InterfaceSizeControl } from "@/components/interface-size-control";
import { ChangePasswordDialog } from "@/components/profile/change-password-dialog";
import { Chips } from "@/components/shared/chips";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import {
  Card as BaseCard,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { SaveButton } from "@/components/ui/save-button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { useMusicPlayer } from "@/contexts/music-player-context";
import { useSaveState } from "@/hooks/useSaveState";
import { type UserSettings, useSettings } from "@/hooks/useSettings";
import { resetPreferences } from "@/lib/settings-defaults";
import { cn } from "@/lib/utils";

const SECTIONS = [
  {
    value: "audio",
    label: "Audio",
    icon: Music,
    description: "Streaming quality, volume and what plays next.",
  },
  {
    value: "taste",
    label: "Your taste",
    icon: Sparkles,
    description: "What your home and mixes are built around.",
  },
  {
    value: "lyrics",
    label: "Lyrics",
    icon: Languages,
    description: "Romanization for Japanese, Korean and Hindi lyrics.",
  },
  {
    value: "appearance",
    label: "Appearance",
    icon: Palette,
    description: "Interface size and motion.",
  },
  {
    value: "notifications",
    label: "Notifications",
    icon: Bell,
    description: "What we tell you about.",
  },
  {
    value: "devices",
    label: "Devices",
    icon: Radio,
    description: "Where you're signed in and playing.",
  },
  {
    value: "privacy",
    label: "Privacy",
    icon: Shield,
    description: "Listening history, password and your account.",
  },
  {
    value: "account",
    label: "Serika Account",
    icon: Link2,
    description: "Link your Serika Account for premium sync.",
  },
] as const;
type SectionValue = (typeof SECTIONS)[number]["value"];

function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex items-center gap-0.5 rounded-full bg-foreground/[0.09] p-0.5 max-sm:w-full">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          aria-pressed={value === opt.value}
          onClick={() => onChange(opt.value)}
          className={cn(
            "h-11 cursor-pointer rounded-full px-3.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary max-sm:flex-1 max-sm:px-1",
            value === opt.value
              ? "bg-foreground font-semibold text-background"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

/** "Active now" while it's fresh, otherwise a short relative time. */
function formatLastSeen(iso: string): string {
  const secs = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (secs < 45) return "Active now";
  if (secs < 90) return "Active a minute ago";
  if (secs < 3600) return `Active ${Math.round(secs / 60)} min ago`;
  return `Active ${Math.round(secs / 3600)} h ago`;
}

function DevicesPanel() {
  const {
    deviceId,
    devices,
    activeDeviceId,
    claimPlayback,
    isLeader,
    tabCount,
  } = useMusicPlayer();

  // Exactly one device plays at a time. Prefer the live active id; fall back to
  // the server's stored flag only if nothing else claims it — otherwise a stale
  // flag makes two rows both read "Now playing".
  const activeId =
    activeDeviceId || devices.find((d) => d.isActive)?.id || null;

  // This device first, then whatever is playing, then most-recently-seen.
  const ordered = [...devices].sort((a, b) => {
    if (a.id === deviceId) return -1;
    if (b.id === deviceId) return 1;
    if (a.id === activeId) return -1;
    if (b.id === activeId) return 1;
    return new Date(b.lastSeenAt).getTime() - new Date(a.lastSeenAt).getTime();
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Radio className="w-5 h-5" /> Connected Devices
        </CardTitle>
        <CardDescription>
          Only one device plays audio at a time. Other signed-in devices act as
          remote controls — like Spotify Connect.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Tab info banner */}
        {tabCount > 1 && (
          <div className="rounded-2xl bg-foreground/[0.06] p-4 flex items-center gap-3">
            <div
              className={`p-1.5 rounded ${isLeader ? "bg-primary/20 text-primary" : "bg-muted text-muted-foreground"}`}
            >
              {isLeader ? (
                <Speaker className="w-4 h-4" />
              ) : (
                <Laptop className="w-4 h-4" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium">
                {tabCount} tabs open on this device
              </div>
              <div className="text-xs text-muted-foreground">
                {isLeader
                  ? "This tab is the leader and plays audio"
                  : "This tab is a controller (leader tab plays audio)"}
              </div>
            </div>
          </div>
        )}
        {ordered.length === 0 && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground py-6 justify-center">
            <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground animate-pulse" />
            Looking for your devices…
          </div>
        )}
        {ordered.map((d) => {
          const isThis = d.id === deviceId;
          const isActive = d.id === activeId;
          return (
            <div
              key={d.id}
              className={`flex items-center justify-between gap-3 p-4 rounded-2xl transition-colors ${
                isActive ? "bg-primary/15" : "bg-foreground/[0.06]"
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div
                  className={`shrink-0 p-2 rounded-md ${
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {isActive ? (
                    <Speaker className="w-5 h-5" />
                  ) : (
                    <Laptop className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="font-medium flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="truncate">{d.name}</span>
                    {isThis && (
                      <span className="text-[0.625rem] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                        This device
                      </span>
                    )}
                    {isActive && (
                      <span className="inline-flex items-center gap-1 text-[0.625rem] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-primary text-primary-foreground">
                        <span className="h-1 w-1 rounded-full bg-current animate-pulse" />
                        Playing
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {isActive && isThis
                      ? "Playing here"
                      : isThis
                        ? "Ready to play"
                        : formatLastSeen(d.lastSeenAt)}
                  </div>
                </div>
              </div>
              {isThis && !isActive ? (
                <Button
                  size="sm"
                  className="shrink-0"
                  onClick={() => {
                    claimPlayback();
                    toast.success("Playing here now");
                  }}
                >
                  <Play className="w-4 h-4 mr-2" /> Play here
                </Button>
              ) : !isThis && !isActive ? (
                <span className="shrink-0 text-xs text-muted-foreground text-right max-w-[9rem]">
                  Remote control
                </span>
              ) : null}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

// Settings values are primitives or string arrays.
function sameValue(a: unknown, b: unknown) {
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => v === b[i]);
  }
  return a === b;
}

function SettingRow({
  title,
  description,
  stack = false,
  children,
}: {
  /** Put a wide control under its text on phones. */
  stack?: boolean;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex min-h-[4.5rem] items-center justify-between gap-x-6 gap-y-3 py-4",
        stack && "max-sm:flex-col max-sm:items-stretch",
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="text-[0.9375rem] font-semibold">{title}</p>
        {description && (
          <p className="mt-0.5 text-[0.8125rem] leading-relaxed text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      <div className="shrink-0">
        {/* The switch is named after its row. */}
        {isValidElement<{ "aria-label"?: string }>(children)
          ? cloneElement(children, { "aria-label": title })
          : children}
      </div>
    </div>
  );
}

/** A group of settings on the page's quiet raised surface. */
function Card({ className, ...props }: React.ComponentProps<typeof BaseCard>) {
  return (
    <BaseCard
      className={cn("rounded-3xl bg-foreground/[0.06]", className)}
      {...props}
    />
  );
}

export default function SettingsPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    settings: savedSettings,
    updateSettingsAsync,
    hydrated,
    isSaving,
  } = useSettings();
  const save = useSaveState();

  const [section, setSectionState] = useState<SectionValue>("audio");
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("section");
    if (q && SECTIONS.some((x) => x.value === q))
      setSectionState(q as SectionValue);
  }, []);
  const setSection = useCallback((value: string) => {
    setSectionState(value as SectionValue);
    const url = new URL(window.location.href);
    url.searchParams.set("section", value);
    window.history.replaceState(null, "", url);
  }, []);

  const genresQuery = useQuery<{ genres: { name: string; count: number }[] }>({
    queryKey: ["onboarding", "genres"],
    queryFn: async () => {
      const r = await fetch("/api/genres");
      if (!r.ok) throw new Error("Failed to load genres");
      return r.json();
    },
    staleTime: 5 * 60_000,
    enabled: section === "taste",
  });

  // Settings are edited as a draft and committed explicitly, so the save
  // control has something meaningful to enable and disable against.
  const [draft, setDraft] = useState<UserSettings>(savedSettings);

  // Adopt settings whenever they change on the server — including from another
  // device. The save status is deliberately left alone: our own save applies
  // optimistically and lands here mid-flight, so clearing it would wipe out the
  // progress and confirmation the user is waiting on. It self-clears instead.
  useEffect(() => {
    setDraft(savedSettings);
  }, [savedSettings]);

  const settings = draft;
  const set = useCallback(
    (patch: Partial<UserSettings>) => setDraft((d) => ({ ...d, ...patch })),
    [],
  );

  const changedKeys = useMemo(
    () =>
      (Object.keys(draft) as Array<keyof UserSettings>).filter(
        (k) => !sameValue(draft[k], savedSettings[k]),
      ),
    [draft, savedSettings],
  );
  const defaults = useMemo(() => resetPreferences(draft), [draft]);
  const atDefaults = (Object.keys(defaults) as Array<keyof UserSettings>).every(
    (k) => sameValue(draft[k], defaults[k]),
  );
  const dirty = changedKeys.length > 0;

  const handleSave = () =>
    save.run(async () => {
      const patch = Object.fromEntries(
        changedKeys.map((k) => [k, draft[k]]),
      ) as Partial<UserSettings>;
      await updateSettingsAsync(patch);
    });

  const [testText, setTestText] = useState("困っちまうこれは誰かのせい");
  const [testResult, setTestResult] = useState<string>("");
  const [testing, setTesting] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);

  useEffect(() => {
    if (status === "unauthenticated") {
      router.push("/login");
    }
  }, [status, router]);

  const handleTestRomanize = async () => {
    if (!testText.trim()) return;
    setTesting(true);
    try {
      const res = await fetch("/api/lyrics/romanize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: testText,
          language:
            settings.romanizeLanguage === "auto"
              ? undefined
              : settings.romanizeLanguage,
        }),
      });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setTestResult(data.romanized);
      toast.success(
        `Romanized successfully${data.language ? ` (${data.language})` : ""}`,
      );
    } catch {
      toast.error("Failed to romanize text");
      setTestResult("");
    } finally {
      setTesting(false);
    }
  };

  // --- Serika Account linking ---
  const [serikaLink, setSerikaLink] = useState<{
    linked: boolean;
    accountId?: string;
    username?: string;
    isPremium?: boolean;
  } | null>(null);
  const [linkLoading, setLinkLoading] = useState(true);
  const [unlinking, setUnlinking] = useState(false);

  const fetchSerikaLink = useCallback(async () => {
    try {
      const res = await fetch("/api/serika-account/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setSerikaLink(data);
      } else {
        setSerikaLink({ linked: false });
      }
    } catch {
      setSerikaLink({ linked: false });
    } finally {
      setLinkLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSerikaLink();
  }, [fetchSerikaLink]);

  useEffect(() => {
    const result = searchParams.get("serika_link");
    if (result) {
      if (result === "success") {
        toast.success("Serika Account linked successfully!");
        fetchSerikaLink();
      } else if (result === "denied") {
        toast.error("Linking was cancelled");
      } else if (result === "invalid_state") {
        toast.error("Invalid state. Please try again.");
      } else if (result === "token_failed") {
        toast.error("Failed to get authorization token");
      } else if (result === "userinfo_failed") {
        toast.error("Failed to get account info");
      } else if (result === "account_suspended") {
        toast.error(
          "That Serika Account is suspended. See accounts.serika.dev/standing for details.",
        );
      } else if (result === "error") {
        toast.error("An error occurred during linking");
      }
      const url = new URL(window.location.href);
      url.searchParams.delete("serika_link");
      window.history.replaceState({}, "", url.toString());
    }
  }, [searchParams, fetchSerikaLink]);

  const handleLinkSerika = () => {
    const returnUrl = `${window.location.origin}/settings`;
    window.location.href = `/api/serika-account/link?return=${encodeURIComponent(returnUrl)}`;
  };

  const handleUnlinkSerika = async () => {
    if (
      !confirm("Unlink your Serika Account? You will lose premium status sync.")
    )
      return;
    setUnlinking(true);
    try {
      const res = await fetch("/api/serika-account/link", { method: "DELETE" });
      if (res.ok) {
        toast.success("Serika Account unlinked");
        setSerikaLink({ linked: false });
      } else {
        toast.error("Failed to unlink");
      }
    } catch {
      toast.error("Network error");
    } finally {
      setUnlinking(false);
    }
  };

  if (status === "loading" || !hydrated) {
    return (
      <div className="flex items-center justify-center min-h-[25rem]">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary" />
      </div>
    );
  }

  if (!session) return null;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="space-y-6">
        <PageHeader
          title="Settings"
          description={SECTIONS.find((x) => x.value === section)?.description}
          actions={
            !atDefaults && (
              <Button
                variant="ghost"
                onClick={() => setDraft(defaults)}
                className="h-11 rounded-full text-muted-foreground max-md:-ml-4"
              >
                <RotateCcw className="mr-1 size-4" />
                Restore defaults
              </Button>
            )
          }
        />

        <Tabs
          value={section}
          onValueChange={setSection}
          className="w-full lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:items-start lg:gap-8"
        >
          <nav
            aria-label="Settings sections"
            className="-mx-4 md:-mx-6 lg:sticky lg:top-4 lg:mx-0"
          >
            <Chips
              label="Settings sections"
              value={section}
              onChange={setSection}
              options={SECTIONS}
              className="mx-0 md:mx-0 lg:hidden"
            />
            <ul className="hidden space-y-0.5 lg:block">
              {SECTIONS.map((item) => {
                const on = section === item.value;
                return (
                  <li key={item.value}>
                    <button
                      type="button"
                      onClick={() => setSection(item.value)}
                      aria-current={on ? "page" : undefined}
                      className={cn(
                        "flex h-11 w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 text-[0.9375rem] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-foreground/60",
                        on
                          ? "bg-foreground/[0.12] font-semibold text-foreground"
                          : "text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground",
                      )}
                    >
                      <item.icon className="h-4 w-4 shrink-0" />
                      {item.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="min-w-0">
            {/* YOUR TASTE */}
            <TabsContent value="taste" className="mt-4 space-y-4 lg:mt-0">
              <Card>
                <CardHeader>
                  <CardTitle>Favourite genres</CardTitle>
                  <CardDescription>
                    Seeds recommendations and discovery until your likes and
                    history take over. Pick as many as you like.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-wrap gap-2">
                    {genresQuery.isLoading &&
                      Array.from({ length: 8 }).map((_, i) => (
                        <span
                          key={i}
                          className="h-11 w-28 animate-pulse rounded-full bg-foreground/[0.09]"
                        />
                      ))}
                    {[
                      ...new Set([
                        ...(genresQuery.data?.genres.map((g) => g.name) ?? []),
                        ...settings.favoriteGenres,
                      ]),
                    ].map((name) => {
                      const on = settings.favoriteGenres.includes(name);
                      return (
                        <button
                          key={name}
                          type="button"
                          aria-pressed={on}
                          onClick={() =>
                            set({
                              favoriteGenres: on
                                ? settings.favoriteGenres.filter(
                                    (g) => g !== name,
                                  )
                                : [...settings.favoriteGenres, name],
                            })
                          }
                          className={cn(
                            "springy inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full px-5 text-[0.9375rem] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-primary",
                            on
                              ? "bg-foreground text-background"
                              : "bg-foreground/[0.09] hover:bg-foreground/[0.15]",
                          )}
                        >
                          {on && <Check className="h-3.5 w-3.5" />}
                          {name}
                        </button>
                      );
                    })}
                    {genresQuery.data?.genres.length === 0 &&
                      settings.favoriteGenres.length === 0 && (
                        <p className="text-sm text-muted-foreground">
                          No genres in the catalogue yet.
                        </p>
                      )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-sm font-medium">Retune from scratch</h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Run the welcome flow again to pick genres, artists to
                      follow and your listening quality.
                    </p>
                  </div>
                  <Button
                    asChild
                    variant="secondary"
                    className="shrink-0 rounded-full"
                  >
                    <Link href="/welcome">
                      <Sparkles className="h-4 w-4" />
                      Open welcome flow
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            {/* LYRICS */}
            <TabsContent value="lyrics" className="mt-4 space-y-4 lg:mt-0">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Globe className="w-5 h-5" /> Romanization
                  </CardTitle>
                  <CardDescription>
                    Automatic — converts Japanese, Korean, and Hindi lyrics to
                    romanized text using{" "}
                    <span className="font-mono">serika-romanizer</span>. No AI
                    is involved, so results may contain mistakes.
                  </CardDescription>
                </CardHeader>
                <CardContent className="divide-y divide-border">
                  <SettingRow
                    title="Auto-romanize lyrics"
                    description="Automatically romanize lyrics in supported languages while playing"
                  >
                    <Switch
                      checked={settings.autoRomanizeLyrics}
                      onCheckedChange={(v) => set({ autoRomanizeLyrics: v })}
                    />
                  </SettingRow>

                  <SettingRow
                    title="Show original alongside romanization"
                    description="Display both original and romanized lyrics simultaneously"
                  >
                    <Switch
                      checked={settings.showRomanizationAlongside}
                      onCheckedChange={(v) =>
                        set({ showRomanizationAlongside: v })
                      }
                      disabled={!settings.autoRomanizeLyrics}
                    />
                  </SettingRow>

                  <SettingRow
                    stack
                    title="Language detection"
                    description="Choose automatic detection or force a specific language"
                  >
                    <SegmentedControl
                      value={settings.romanizeLanguage}
                      onChange={(v) => set({ romanizeLanguage: v })}
                      options={[
                        { value: "auto", label: "Auto" },
                        { value: "ja", label: "JP" },
                        { value: "ko", label: "KR" },
                        { value: "hi", label: "HI" },
                      ]}
                    />
                  </SettingRow>

                  {/* Test Section */}
                  <div className="pt-4 space-y-3">
                    <Label className="text-sm font-medium">
                      Test romanization
                    </Label>
                    <textarea
                      value={testText}
                      onChange={(e) => setTestText(e.target.value)}
                      placeholder="Enter Japanese, Korean, or Hindi text..."
                      aria-label="Text to romanize"
                      className="min-h-[5rem] w-full resize-none rounded-2xl bg-foreground/[0.08] p-4 text-base outline-none focus-visible:ring-2 focus-visible:ring-foreground/60 sm:text-[0.9375rem]"
                    />
                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        onClick={handleTestRomanize}
                        disabled={testing || !testText.trim()}
                      >
                        {testing ? "Romanizing..." : "Romanize"}
                      </Button>
                      {testResult && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setTestText("");
                            setTestResult("");
                          }}
                        >
                          Clear
                        </Button>
                      )}
                    </div>
                    {testResult && (
                      <div className="rounded-2xl bg-foreground/[0.08] p-4">
                        <div className="text-xs text-muted-foreground mb-1">
                          Romanized:
                        </div>
                        <div className="text-sm font-mono">{testResult}</div>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* AUDIO */}
            <TabsContent value="audio" className="mt-4 space-y-4 lg:mt-0">
              <Card>
                <CardHeader>
                  <CardTitle>Audio Quality</CardTitle>
                  <CardDescription>
                    Control streaming quality and audio processing
                  </CardDescription>
                </CardHeader>
                <CardContent className="divide-y divide-border">
                  <SettingRow
                    stack
                    title="Streaming quality"
                    description="Low 128 · Med 192 · High 320 kbps MP3 · Lossless FLAC. Higher quality uses more bandwidth."
                  >
                    <SegmentedControl
                      value={settings.audioQuality}
                      onChange={(v) => set({ audioQuality: v })}
                      options={[
                        { value: "auto", label: "Auto" },
                        { value: "low", label: "Low" },
                        { value: "medium", label: "Med" },
                        { value: "high", label: "High" },
                        { value: "lossless", label: "Lossless" },
                      ]}
                    />
                  </SettingRow>

                  <div className="py-4">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <Label className="text-sm font-medium">
                          Default volume
                        </Label>
                        <p className="text-xs text-muted-foreground mt-1">
                          Starting volume level when opening the app
                        </p>
                      </div>
                      <span className="text-sm tabular-nums font-medium">
                        {Math.round(settings.defaultVolume * 100)}%
                      </span>
                    </div>
                    <Slider
                      value={[settings.defaultVolume * 100]}
                      onValueChange={(v) => set({ defaultVolume: v[0] / 100 })}
                      max={100}
                      step={5}
                    />
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>In the Android app</CardTitle>
                </CardHeader>
                <CardContent>
                  <SettingRow
                    title="Autoplay recommendations"
                    description="Keep playing similar songs when your queue ends."
                  >
                    <Switch
                      checked={settings.autoplayRecommendations}
                      onCheckedChange={(v) =>
                        set({ autoplayRecommendations: v })
                      }
                    />
                  </SettingRow>
                </CardContent>
              </Card>
            </TabsContent>

            {/* DEVICES */}
            <TabsContent value="devices" className="mt-4 space-y-4 lg:mt-0">
              <DevicesPanel />
            </TabsContent>

            {/* APPEARANCE */}
            <TabsContent value="appearance" className="mt-4 space-y-4 lg:mt-0">
              <Card>
                <CardHeader>
                  <CardTitle>Appearance</CardTitle>
                  <CardDescription>Customize the look and feel</CardDescription>
                </CardHeader>
                <CardContent className="divide-y divide-border">
                  <InterfaceSizeControl />

                  <SettingRow
                    title="Reduce motion"
                    description="Minimize animations and transitions"
                  >
                    <Switch
                      checked={settings.reducedMotion}
                      onCheckedChange={(v) => set({ reducedMotion: v })}
                    />
                  </SettingRow>
                </CardContent>
              </Card>
            </TabsContent>

            {/* PRIVACY */}
            <TabsContent value="privacy" className="mt-4 space-y-4 lg:mt-0">
              <Card>
                <CardHeader>
                  <CardTitle>Privacy & Security</CardTitle>
                  <CardDescription>
                    Control your data and visibility
                  </CardDescription>
                </CardHeader>
                <CardContent className="divide-y divide-border">
                  <SettingRow
                    title="Private session"
                    description="Songs you play aren't added to your history or used for recommendations."
                  >
                    <Switch
                      checked={settings.privateSession}
                      onCheckedChange={(v) => set({ privateSession: v })}
                    />
                  </SettingRow>

                  <SettingRow
                    title="Password"
                    description="You'll need your current one."
                  >
                    <Button
                      variant="secondary"
                      className="h-11 rounded-full bg-foreground/[0.12] px-5 hover:bg-foreground/[0.18]"
                      onClick={() => setPasswordOpen(true)}
                    >
                      Change
                    </Button>
                  </SettingRow>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-6">
                  <SettingRow
                    title="Delete your account"
                    description="Removes your account and everything in it. This page explains how to ask for it."
                  >
                    <Button
                      asChild
                      variant="secondary"
                      className="h-11 rounded-full bg-foreground/[0.12] px-5 hover:bg-foreground/[0.18]"
                    >
                      <Link href="/how-to-delete">How to delete</Link>
                    </Button>
                  </SettingRow>
                </CardContent>
              </Card>
              <ChangePasswordDialog
                open={passwordOpen}
                onOpenChange={setPasswordOpen}
              />
            </TabsContent>

            {/* SERIKA ACCOUNT */}
            <TabsContent value="account" className="mt-4 space-y-4 lg:mt-0">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Link2 className="w-5 h-5" /> Serika Account
                  </CardTitle>
                  <CardDescription>
                    Link your Serika Account to sync premium status and enable
                    cross-platform features.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {linkLoading ? (
                    <div className="flex items-center justify-center py-8">
                      <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
                    </div>
                  ) : serikaLink?.linked ? (
                    <div className="space-y-4">
                      <div className="flex items-center gap-3 p-4 rounded-2xl bg-foreground/[0.06]">
                        <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold">
                          {serikaLink.username?.[0]?.toUpperCase() || "?"}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="font-medium truncate">
                            {serikaLink.username || "Linked"}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            Serika Account ID: {serikaLink.accountId}
                          </div>
                        </div>
                        {serikaLink.isPremium && (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-amber-500/15 text-amber-600 text-xs font-semibold">
                            <Crown className="w-3.5 h-3.5" />
                            Premium
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between rounded-2xl bg-foreground/[0.06] p-4">
                        <div className="flex items-center gap-2">
                          <Crown className="w-4 h-4 text-amber-500" />
                          <div>
                            <div className="text-sm font-medium">
                              Premium Status
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {serikaLink.isPremium
                                ? "Active — synced from Serika Accounts"
                                : "Not active — subscribe via accounts.serika.dev"}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`text-xs font-semibold px-2 py-1 rounded ${
                            serikaLink.isPremium
                              ? "bg-green-500/15 text-green-600"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {serikaLink.isPremium ? "Active" : "Inactive"}
                        </span>
                      </div>

                      <Button
                        variant="outline"
                        onClick={handleUnlinkSerika}
                        disabled={unlinking}
                        className="w-full"
                      >
                        {unlinking ? (
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        ) : (
                          <Unlink className="w-4 h-4 mr-2" />
                        )}
                        Unlink Serika Account
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="text-sm text-muted-foreground">
                        Linking your Serika Account enables:
                      </div>
                      <ul className="space-y-2 text-sm">
                        <li className="flex items-center gap-2">
                          <Check className="w-4 h-4 text-green-500" />
                          Premium status sync from Serika Accounts
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-4 h-4 text-green-500" />
                          Future cross-platform music syncing
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-4 h-4 text-green-500" />
                          Unified login across Serika products
                        </li>
                      </ul>
                      <Button onClick={handleLinkSerika} className="w-full">
                        <Link2 className="w-4 h-4 mr-2" />
                        Link Serika Account
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* NOTIFICATIONS */}
            <TabsContent
              value="notifications"
              className="mt-4 space-y-4 lg:mt-0"
            >
              <Card>
                <CardHeader>
                  <CardTitle>Notifications</CardTitle>
                  <CardDescription>
                    Manage notification preferences
                  </CardDescription>
                </CardHeader>
                <CardContent className="divide-y divide-border">
                  <SettingRow
                    title="Now playing notifications"
                    description="When a new song starts while Musicy is in the background."
                  >
                    <Switch
                      checked={settings.showNowPlayingNotifications}
                      onCheckedChange={async (v) => {
                        if (
                          v &&
                          "Notification" in window &&
                          Notification.permission !== "granted"
                        ) {
                          const perm = await Notification.requestPermission();
                          if (perm !== "granted") {
                            toast.error("Notification permission denied");
                            return;
                          }
                        }
                        set({ showNowPlayingNotifications: v });
                      }}
                    />
                  </SettingRow>
                </CardContent>
              </Card>
            </TabsContent>
          </div>
        </Tabs>

        {/* Save bar — only appears when there's something to act on, so it
            isn't sitting in the way the rest of the time. */}
        {(dirty || save.status !== "idle" || isSaving) && (
          <div className="sticky bottom-3 z-30 animate-in slide-in-from-bottom-3 fade-in duration-300">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-border bg-popover px-5 py-3 shadow-2xl shadow-black/50">
              <p
                className="text-xs text-muted-foreground min-w-0"
                role="status"
              >
                {save.status === "error"
                  ? save.error
                  : save.status === "saved"
                    ? "Your settings are up to date."
                    : `${changedKeys.length} unsaved ${changedKeys.length === 1 ? "change" : "changes"}`}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setDraft(savedSettings)}
                  disabled={!dirty}
                >
                  Discard
                </Button>
                <SaveButton
                  // The request being in flight is the authoritative signal for
                  // showing progress; the local state machine owns the rest.
                  status={isSaving ? "saving" : save.status}
                  dirty={dirty}
                  onClick={handleSave}
                  size="sm"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
