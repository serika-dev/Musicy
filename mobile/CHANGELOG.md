# Changelog — Musicy Mobile

All notable changes to the native Android and iOS apps. Dates are the app's
version bumps, not calendar releases. Format loosely follows
[Keep a Changelog](https://keepachangelog.com/).

The native apps live in `mobile/android` (Kotlin, Jetpack Compose, Media3) and
`mobile/iOS` (SwiftUI, AVPlayer). They replaced the earlier Capacitor WebView
wrapper, which has been removed from the repository.

---

## [Unreleased]

---

## [1.9.2]

### Changed
- **Swiping between songs.** The next song's cover, title and colours come in
  under your finger, in the full player, the mini player and the lyrics. The skip
  buttons and a song simply ending slide the same way.
- **The player follows your finger.** Pull the mini player up and it grows into
  the full one; pull it down and it goes back. The back gesture shows where it
  leads before you let go.
- **Queue.** Slide a song to the left to take it out.
- Pages with a cover, and the player above all, draw about twice as fast.

### Added
- **Every artist is a link.** Each name under the title opens that artist, guests
  included, and the song menu lists them all.
- Instrumental songs say so, and lose the Lyrics and Sing buttons that had
  nothing to offer. Lyrics is greyed out for songs that have none.

### Fixed
- **Covers load much faster**, category covers above all. They come at the size
  they're shown, from an address that is kept close to you, twenty at a time.
- Guests on a song lost their link as soon as it started playing.
- An artist without a picture shows a cover of theirs instead of an empty page.

---

## [1.9.1]

### Changed
- **Categories.** Every category wears a cover from one of its most played
  albums, and no two lead with the same one. A category now opens like an
  album: cover, play, shuffle, its albums, artists and songs.
- **Home.** Large cards for your daily mixes and the newest release, songs in
  pages you swipe through, and shortcuts that show the newest cover inside.
- **Library, Downloads and Search.** Liked Songs, Downloads and Recent are cover
  tiles. Downloads has its own cover header, and asks before removing
  everything. Recent searches are a single row.

### Fixed
- iPhone: categories and searches containing "&" or "+" were cut off.

---

## [1.9.0]

### Changed
- **New design.** Every page wears the colours of its cover: art runs edge to
  edge and dissolves into the page, text is always checked for contrast, and
  Home, Library, Search, Profile, Settings and all sheets follow the song that
  is playing. Navigation and the mini player are floating glass controls that
  bend and blur what is behind them (tinted on Android 11 and older).
- **Navigation.** Three tabs you can tap, or hold and slide between. Back and
  "more" sit beside them, within reach of a thumb. Profile is behind your
  picture.
- **Player and lyrics.** New full player, a scrubber that swells under your
  finger, and left-aligned lyrics where lines further away drift out of focus.
  Romanized lyrics sit under the word they belong to; a line that can't be
  matched for certain keeps its reading on one line below.
- **Sign in** has the Serika look, with a serika.art artwork and its artist.
- **Landscape.** The player puts the cover on the left, dissolving into the
  controls on the right. Lyrics get two columns, and the tabs and mini player
  share one row.
- **In the car.** Android Auto and CarPlay show covers throughout, and music
  under headings on the first screen instead of a list of folders. Song lists
  start with Shuffle. "Play ... on Musicy" now finds songs by name.
- **Much faster (Android).** Pages open on what was saved last time and refresh
  quietly, streamed songs are kept for instant replays, covers load at the size
  they are shown, and a startup profile has Android compile the app's code
  before first use.
- **Sing starts at once (Android).** The version without vocals is fetched when
  a song starts and decoded while it comes in, instead of after both recordings
  were complete. On mobile data it is only fetched when you use Sing.
- **Soft vocals.** The vocal volume is a percentage from 0 to 100 with finer
  steps at the quiet end, so the singer can stay on softly as a backing track.
  It works within seconds rather than after the whole song has loaded.

### Added
- Like, shuffle and repeat on the lock screen, in the notification and in the car.
- Swipe a song to the right to queue it.
- **Sing (Android).** Turn the vocals of a song down with a slider and sing
  along, from the player or next to the lyrics. It stays on from song to song
  and keeps working with the screen off. Songs without an instrumental can be
  asked for with Premium.

### Fixed
- **Android no longer gets stuck crashing at launch.** When settings couldn't be
  saved, for example because downloads had filled the phone, the app closed
  every time it was opened until its data was cleared. Such a failure is now
  harmless, and after two crashes at launch the app drops its rebuildable caches
  by itself. Your login, settings and downloads are kept.
- **Downloads** no longer freeze the app, check that the whole file arrived,
  leave room on the phone, carry on when the screen changes, and work for songs
  whose format has a slash in its name.
- Play on a headset, the lock screen or in the car with the app closed continues
  your last queue where it stopped, instead of starting Liked Songs.
- iOS: lock-screen artwork stays after pausing, and music resumes after a call.
- **Android no longer crashes when it starts offline** with songs in the queue
  that aren't downloaded.

---

## [1.8.0]

The apps are rebuilt at 1.8.0 alongside the web and server release of the
same number. No native code changed; these server changes reach the apps:

### Changed
- **Default streaming quality comes from the server.** Until you pick a
  quality yourself, the apps now use the instance's default (set by admins in
  the new admin console) instead of always starting on Auto.

### Fixed
- **Settings saves no longer pin every default.** The first time any setting
  was saved, the server stored every default value alongside it, so later
  changes to the defaults never reached that account. Only values you actually
  set are stored now.

---

## [1.7.4]

### Fixed
- **Multi-performer albums credit everyone.** After compilations were merged, the album hero and Home featured card still showed a single album artist ("Various Artists"). The album hero now names the actual track artists — top three plus "+N more" — the Home featured card does the same using the feed's new artist list, and the "Go to artist" row only appears on genuinely single-performer albums. The web album page got the same hero treatment.

---

## [1.7.3]

### Added
- **On-device crash reports.** Uncaught exceptions are now written to app-private storage (last 10 kept, 7 days), and Settings → Diagnostics → Crash reports shows them with a Share button — so a crash on your phone produces a readable trace instead of vanishing with the process.

---

## [1.7.2]

### Fixed
- **Musicy Connect now actually mirrors on Android.** The app received other devices' playback state but never showed it: with the web (or another device) playing, the app's player stayed empty and only the blind remote commands worked. The mini player, full player, queue, slider, shuffle/repeat and track lists now show the active device's song, playhead (smoothly extrapolated between heartbeats) and transport state, and fall back to the local player the moment this device holds playback again. A departed device's stale state is discarded instead of freezing on screen.

---

## [1.7.1]

### Fixed
- **No more startup freeze with large download libraries.** The download index was scanned on the main thread before the app could draw anything; with a few hundred downloads that stalled startup long enough to trigger system ANR dialogs. The scan now runs in the background and playback paths wait for it instead, so downloaded files are still played from disk.
- **Offline playback requests no longer crash.** Queue resolution (player, notification, Android Auto) now degrades gracefully offline: catalogue lookups that used to throw out of the media-session callbacks fall back to the already-resolved queue.
- **A corrupt preferences file no longer kills the app on launch** — settings fall back to defaults and recover on the next good read.
- **Lock-screen lyrics** no longer race the queue when replacing the current media item.
- **Synced lyrics with repeated timestamps** (choruses) no longer crash the lyrics list.
- **Downloads hygiene.** Partial `.part` files are swept instead of showing up as phantom "Offline track" entries; switching download quality now removes the previous rendition instead of leaving an orphaned file; deleting a download removes every saved copy of that track.

---

## [1.7.0]

### Added
- **Continue listening** on Home, plus a 4×2 Android home-screen widget for resume / Liked Songs / last daily mix.
- **Artist albums/singles filter**, sort by year or name, and a Radio chip that shuffles the whole catalogue.
- **Multi-select download.** Long-press a track (or pick Select in the overflow menu) to tick several songs and download them together.
- **Download progress notification** and a clearer downloaded badge on every track row.
- **Lock-screen lyrics.** Now-playing metadata includes lyrics so the lock screen and Android Auto can show them.
- **Quality-aware downloads.** Already-saved tracks at the same quality are skipped; a different quality replaces the file.

### Changed
- **Musicy Connect** now hands the full queue (not just one track) between web and the apps, keeps shuffle/repeat in sync, and heartbeats faster while playing.

---

## [1.6.1]

### Changed
- **Collapsing detail titles.** Artist/album names no longer sit on top of the track list while you scroll — the app bar stays clear until the hero is off-screen, then the title fades in with a solid background.
- **Album viewer.** Artist pages show a 2-column album grid (not a thin carousel). View all opens a full cover grid. Home/library "View all" pages use the same grid for albums, artists, playlists and mixes.
- **View all** labels and headers with counts, instead of a bare list of rows.
- **Library and Home album grids.** Library → Albums is a 2-column cover wall; followed artists are a 3-column grid; Home new releases and search albums use the same viewer.

---

## [1.6.0]

### Fixed
- **Artist pages now list every song.** Popular still shows the top ten, but Play / Shuffle / Download all use the full catalogue (including features), and a **See all songs** screen pages through the rest. Previously the app capped the list at 10, so big catalogues like KAF or Yama looked empty after a handful of tracks.
- **Downloads that "vanished" come back.** The Android index lived only in DataStore; if that file corrupted or was wiped on an update, the Downloads screen went blank even though the audio was still on disk. The index is now written next to the files (and as a per-track sidecar) and rebuilt from the directory on launch, matching iOS.

### Added
- **Offline mode** — play downloads only and browse the saved library with no network.
- **Data saver** — smallest streams, skip extra artwork on cellular.
- **Lossless / High / Auto listening modes** in Settings, used for both streaming and downloads.
- **Save library for offline** — caches home, liked songs, playlists, followed artists and their catalogues so the app keeps working without Wi-Fi.
- **Stream on mobile data** toggle, plus an offline banner when the radio is down.

---

## [1.5.1]

### Fixed
- **iOS downloads now use the server proxy** instead of hitting B2/R2 directly.
  This fixes CORS failures and ensures auth headers and quality selection work.
- **Android downloads now pass the quality parameter** so downloads respect the
  user's audio quality setting (previously always downloaded the original).
- **Download file extension extraction fixed** on Android — URLs with query
  parameters no longer produce invalid file extensions.
- **Dedicated download HTTP client** with 5-minute timeout on both platforms
  prevents large FLAC files from timing out mid-download.
- **Album genre filter now works** — the albums API endpoint was ignoring the
  `genre` query parameter; it now filters by genre as expected.
- **Album detail API now supports mobile auth** — previously only web sessions
  and API keys were checked, so mobile clients couldn't see file paths for
  private albums.
- **Tracks without `filePath` are now playable** — the stream endpoint looks up
  tracks by ID server-side, so the client no longer needs `filePath` to
  construct the streaming URL. This fixes albums/playlists where some tracks
  had masked file paths.
- **Download quality fallback** — if a specific quality rendition doesn't
  exist, the download endpoint now falls back to the next available tier
  (matching the stream endpoint's behavior).

---

## [1.5.0]

### Fixed
- **Follow status now works on mobile.** The artist detail API was checking
  follow state via web session only, so mobile clients (API key auth) always
  saw `isFollowing: false`. The route now checks both web and mobile auth.
- **Artist banners now display.** `bannerUrl` was missing from the API
  response on artist detail, artist list, and followed-artists endpoints.
  Both Android (`DetailHero`) and iOS (`ArtistDetailView`) now render the
  banner image with a gradient fade into the background.
- **iOS followed artists list stays in sync.** `LibraryStore.setFollowing`
  now adds the artist to `followedArtists` when following (previously only
  removed on unfollow).

### Added
- **Admin rendition backfill endpoint** (`POST /api/admin/renditions`) to
  generate multi-quality audio renditions for all tracks missing them.
  `GET /api/admin/renditions` returns coverage stats.

---

## [1.4.0]

### Added
- **Downloads that actually work everywhere.** A **Download / Remove download**
  action is now in the track overflow menu, and **Download all** on albums,
  playlists and Liked Songs — each with live spinner → "done" state.
  - Android: reactive `downloadedIds`/`downloadingIds` in the view model drive
    every download control, so saving from one place updates them all at once.
  - iOS: a brand-new offline subsystem (`DownloadStore`) — previously the phone
    could only stream. Files land in Application Support with a JSON index, the
    player prefers a local copy when present (true offline playback), and the
    now-playing screen gets a download toggle.

---

## [1.3.0]

### Added
- **Fullscreen big-player lyrics** on both platforms — lyrics take over the
  screen, the active line stays centered, and transport stays at the bottom.
- **Sleep timer** (5–90 minutes or "end of this track"), counted down inside
  the playback service so it survives the app being closed. Reachable from the
  player menu, a Sleep button, and Settings.
- **Pull-to-refresh** on Home and Library (Android) — reloads in place without
  flashing the loading skeletons.
- **Screen transition animations** (Android) — fade-and-scale on push/pop and a
  slide-up for the player; collapses to a quick fade under Reduced Motion.
- **Search history** — the last dozen queries, kept per device, cleared on
  sign-out.
- **System equaliser** (Android) — Settings opens the phone's own equaliser
  against the session Musicy is playing on.
- **Speed & volume sheet** and an **up-next preview** on the player.
- **Artwork tinting** (Android) — the player gradient and mini-player take the
  cover's dominant colour, clamped dark/desaturated for legible text.
- **Swipe gestures** — artwork/mini-player swipe sideways to change track, down
  to dismiss, up to open the full player; long-press a track or card for its
  menu.
- **Prefetching & caching** (Android) — one app-wide image loader with a 256 MB
  disk cache and a large memory cache; the next two covers are prefetched.

### Changed
- **Lyric behaviour matched to the web big player**: nothing is highlighted
  before the first line (was clamped to line one during the intro); blank
  instrumental lines render blank; the active line animates (grows, brightens,
  soft glow, ~0.45s ease) instead of snapping.
- **Lyric timing** is now frame-accurate — the playhead is extrapolated between
  the quarter-second session reports using the wall clock and playback speed.
- **Bottom-tab navigation** resets to the tab root on tap, instead of restoring
  a drilled-in detail screen (tapping Home showed an album before).
- Album art crossfades in instead of popping; the scrubber ticks at 250 ms.
- Long titles marquee-scroll (off under Reduced Motion).

### Fixed
- **APK updates.** Every build is signed with a committed stable key
  (`mobile/android/app/musicy.keystore`) instead of a per-machine debug key,
  which was causing Android to reject updates with a signature mismatch. One
  fresh install is needed to cross over from an old throwaway-signed build.
- **Lyrics auto-scroll never ran** — the scroll effect was keyed on
  `isScrollInProgress`, which its own programmatic scroll tripped, cancelling
  the scroll before it moved. It now keys on the active-line index; only a real
  finger-drag pauses it.
- End-of-track sleep timer left its indicator armed after firing.

---

## [1.2.0]

### Added
- **Real playback** on both platforms — one shared audio engine driving the
  in-app UI, the system notification / lock screen, headset buttons and the
  car. Queue, shuffle, repeat, seek, gapless-ish autoplay, play-history
  scrobbling. (The player was previously non-functional.)
- **Full catalogue** — home feed, search, genre categories, albums, artists,
  playlists, daily mixes, liked songs, recently played, followed artists, and
  "see all" index pages.
- **Musicy Connect** multi-device sync — the phone joins the same device bus as
  the browser; playback can be claimed here or handed to another device, and
  remote transport works both ways.
- **Android Auto / CarPlay** browse trees — Home, Library, Albums, Artists,
  Playlists, Genres, Liked Songs, Recently Played.
- **Synced + plain lyrics** (LRClib) with romanization (replace or alongside)
  and tap-to-seek.
- **Offline downloads** (Android) that play from local storage.
- ~20 **settings**, split device-local vs account-synced; account-scoped values
  round-trip through `/api/user/settings` so they follow the user to the web
  app and survive a reinstall.
- **Haptic feedback** on transport controls.

### Changed
- Web-matching dark violet design, ported from the web app's tokens.
- Playhead split into its own flow so screens don't recompose twice a second;
  queue no longer rebuilt on every position tick; download lookups moved off
  the main thread; home/library fetches parallelised.

### Fixed
- **App never appeared in Android Auto** — two independent manifest faults
  (a stray `minCarApiLevel`, and the automotive descriptor) either of which was
  fatal.
- Server API-key auth enabled on the endpoints the apps need
  (`getAuthSession` accepting a Bearer key), without exposing password change.
- Media3 1.3 notification-provider API, DataStore transform typing, and several
  iOS Swift concurrency / type issues.

### CI
- Android and iOS GitHub Actions workflows: branch triggers, `workflow_dispatch`,
  concurrency groups, artifact upload with `if-no-files-found: error`. The debug
  APK is published as an artifact on every Android run.

---

## Removed (repository cleanup)
- The legacy **Capacitor WebView wrapper** — the top-level `android/` project,
  `native-shell/`, `capacitor.config.ts`, the `native:*` npm scripts, and the
  `@capacitor/cli` / `@capacitor/android` build-tooling dependencies. The web
  app's in-page Capacitor bridge (`@capacitor/core`, `splash-screen`,
  `status-bar`) is retained, as `src/` still imports it.
