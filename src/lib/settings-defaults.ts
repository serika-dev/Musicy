// Shared settings schema between client & server

export type LibrarySort = "type" | "recent" | "custom" | "alphabetical" | "creator"

/**
 * How the sidebar library is arranged. Items are keyed "kind:id"
 * (e.g. "playlist:abc", "album:xyz", "special:liked").
 */
export interface LibraryLayout {
  sort: LibrarySort
  /** Pinned items, top first. */
  pinned: string[]
  /** Custom order of unpinned items (used when sort is "custom"). */
  order: string[]
}

export const DEFAULT_LIBRARY_LAYOUT: LibraryLayout = {
  sort: "type",
  pinned: ["special:liked", "special:downloads"],
  order: [],
}

const LIBRARY_SORTS: LibrarySort[] = ["type", "recent", "custom", "alphabetical", "creator"]

/** Coerce untrusted input into a valid layout (used by the settings API). */
export function sanitizeLibraryLayout(raw: unknown): LibraryLayout {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>
  const keys = (v: unknown) =>
    Array.isArray(v)
      ? [
          ...new Set(
            v.filter((k): k is string => typeof k === "string" && /^[a-z]+:[\w-]{1,64}$/.test(k)),
          ),
        ].slice(0, 500)
      : []
  return {
    sort: LIBRARY_SORTS.includes(obj.sort as LibrarySort)
      ? (obj.sort as LibrarySort)
      : DEFAULT_LIBRARY_LAYOUT.sort,
    pinned: keys(obj.pinned).slice(0, 50),
    order: keys(obj.order),
  }
}

export interface UserSettings {
  // Lyrics
  autoRomanizeLyrics: boolean
  romanizeLanguage: "auto" | "ja" | "ko" | "hi"
  showRomanizationAlongside: boolean

  // Appearance
  theme: "dark" | "light" | "system"
  reducedMotion: boolean
  compactMode: boolean

  // Audio
  audioQuality: "auto" | "low" | "medium" | "high" | "lossless"
  crossfadeSeconds: number
  normalizeVolume: boolean
  defaultVolume: number

  // Playback
  autoplayRecommendations: boolean
  gaplessPlayback: boolean

  // Notifications
  showNowPlayingNotifications: boolean
  notifyOnNewReleases: boolean

  // Privacy
  privateSession: boolean
  allowScrobbling: boolean

  // Onboarding
  onboardingCompleted: boolean
  /** Genres picked during onboarding; seeds recommendations before any likes. */
  favoriteGenres: string[]

  // Sidebar library: sort, pins and custom order
  libraryLayout: LibraryLayout
}

export const DEFAULT_SETTINGS: UserSettings = {
  autoRomanizeLyrics: false,
  romanizeLanguage: "auto",
  showRomanizationAlongside: false,

  theme: "dark",
  reducedMotion: false,
  compactMode: false,

  audioQuality: "auto",
  crossfadeSeconds: 0,
  normalizeVolume: false,
  defaultVolume: 1,

  autoplayRecommendations: true,
  gaplessPlayback: true,

  showNowPlayingNotifications: false,
  notifyOnNewReleases: true,

  privateSession: false,
  allowScrobbling: true,

  onboardingCompleted: false,
  favoriteGenres: [],

  libraryLayout: DEFAULT_LIBRARY_LAYOUT,
}

export function mergeSettings(partial: Partial<UserSettings> | undefined | null): UserSettings {
  return { ...DEFAULT_SETTINGS, ...(partial ?? {}) }
}

/** Keys that record account state rather than preferences; "reset" keeps them. */
export const ACCOUNT_STATE_KEYS = ["onboardingCompleted", "favoriteGenres", "libraryLayout"] as const

/** Defaults for every preference, leaving account-state keys as they are. */
export function resetPreferences(current: UserSettings): UserSettings {
  const next = { ...DEFAULT_SETTINGS }
  for (const k of ACCOUNT_STATE_KEYS) {
    ;(next as Record<string, unknown>)[k] = current[k]
  }
  return next
}
