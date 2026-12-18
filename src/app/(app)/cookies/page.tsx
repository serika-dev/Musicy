import type { Metadata } from "next";
import {
  B,
  Bullets,
  Callout,
  Code,
  DataTable,
  Email,
  L,
  LegalPage,
  LegalSection,
  section,
} from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Cookies & Storage — Serika",
  description:
    "Every cookie and browser storage key Serika Music (Musicy) uses, what it's for and how long it lasts. No advertising or analytics cookies.",
  alternates: { canonical: "/cookies" },
};

const TOC = [
  { id: "summary", title: "In short" },
  { id: "cookies", title: "Cookies" },
  { id: "local-storage", title: "Local and session storage" },
  { id: "offline", title: "Offline downloads (IndexedDB)" },
  { id: "service-worker", title: "Service worker" },
  { id: "apps", title: "The Android and iOS apps" },
  { id: "third-parties", title: "Third parties" },
  { id: "control", title: "Controlling and clearing storage" },
  { id: "changes", title: "Changes and contact" },
] as const;

const s = (id: (typeof TOC)[number]["id"]) => section(TOC, id);

export default function CookiesPage() {
  return (
    <LegalPage
      title="Cookies & Storage"
      current="/cookies"
      toc={TOC}
      lead={
        <p>
          Every cookie and browser storage key that Serika Music sets, what it
          does and how long it lasts. None of them are for advertising or
          analytics.
        </p>
      }
    >
      <LegalSection {...s("summary")}>
        <p>
          Musicy only stores things in your browser that it needs in order to
          work, or that remember a choice you made on that device. Because all
          of them are strictly necessary or set at your request, we don’t
          show a cookie banner.
        </p>
        <Bullets>
          <li>
            No advertising cookies, analytics cookies, tracking pixels or
            fingerprinting.
          </li>
          <li>
            Free-tier ads from Serika Ads set <B>no cookies</B> or other
            identifiers.
          </li>
          <li>
            Nothing in local storage is sent to our servers except the device
            ID, which is used for playback across your devices.
          </li>
        </Bullets>
        <p>
          The <L href="/privacy">Privacy Policy</L> explains how we handle
          personal information more generally.
        </p>
      </LegalSection>

      <LegalSection {...s("cookies")}>
        <p>
          Cookie names that start with <Code>__Secure-</Code> or{" "}
          <Code>__Host-</Code> are the versions used on our secure (HTTPS)
          site. All of these cookies are first-party: they are set by and sent
          only to music.serika.dev.
        </p>
        <DataTable
          caption="Cookies"
          head={["Name", "What it’s for", "Lasts"]}
          rows={[
            {
              key: "session",
              cells: [
                <Code key="n">__Secure-next-auth.session-token</Code>,
                "Keeps you signed in. It holds an encrypted token with your account ID, email, name, username, role and avatar. HTTP-only, so page scripts can’t read it.",
                "Up to 30 days, renewed while you use Musicy; removed when you sign out.",
              ],
            },
            {
              key: "csrf",
              cells: [
                <Code key="n">__Host-next-auth.csrf-token</Code>,
                "Protects sign-in and sign-out against cross-site request forgery.",
                "Until you close the browser.",
              ],
            },
            {
              key: "callback",
              cells: [
                <Code key="n">__Secure-next-auth.callback-url</Code>,
                "Remembers which page to return you to after signing in.",
                "Until you close the browser.",
              ],
            },
            {
              key: "oauth",
              cells: [
                <span key="n" className="space-y-1">
                  <Code>__Secure-next-auth.state</Code>,{" "}
                  <Code>__Secure-next-auth.pkce.code_verifier</Code>
                </span>,
                "Only when you sign in with Google: protects the sign-in round trip to Google.",
                "About 15 minutes.",
              ],
            },
            {
              key: "link",
              cells: [
                <Code key="n">serika_music_link_state</Code>,
                "Only while you link a Serika Account: a signed value that protects the round trip to Serika Accounts. HTTP-only and limited to the linking address.",
                "10 minutes, or until linking finishes.",
              ],
            },
          ]}
        />
      </LegalSection>

      <LegalSection {...s("local-storage")}>
        <p>
          Local storage stays in your browser until you or the browser clear
          it. Session storage is cleared when you close the tab.
        </p>
        <DataTable
          caption="Local and session storage keys"
          head={["Key", "What it’s for", "Where"]}
          rows={[
            {
              key: "device",
              cells: [
                <Code key="n">musicy:device-id</Code>,
                "A random ID for this browser, so you can see it in the device list and hand playback to or from it. Sent to our servers while you’re signed in.",
                "Local storage",
              ],
            },
            {
              key: "leader",
              cells: [
                <Code key="n">musicy:leader:…</Code>,
                "Decides which of your open Musicy tabs plays audio, so two tabs don’t play at once.",
                "Local storage",
              ],
            },
            {
              key: "tab",
              cells: [
                <Code key="n">musicy:tab-id</Code>,
                "A random ID for this tab, used with the key above.",
                "Session storage",
              ],
            },
            {
              key: "scale",
              cells: [
                <Code key="n">musicy:ui-scale</Code>,
                "Your interface size, kept per device because a laptop and a TV want different sizes.",
                "Local storage",
              ],
            },
            {
              key: "view",
              cells: [
                <Code key="n">musicy:library-view</Code>,
                "Whether Your Library shows as a list or a grid.",
                "Local storage",
              ],
            },
            {
              key: "announcement",
              cells: [
                <Code key="n">musicy:dismissed-announcement</Code>,
                "The announcement you closed, so it stays hidden.",
                "Local storage",
              ],
            },
          ]}
        />
        <p>
          Open tabs also talk to each other over a browser channel called{" "}
          <Code>musicy:tab-sync</Code>. It never leaves your browser and stores
          nothing.
        </p>
        <p>
          Preferences that follow your account between devices, such as audio
          quality or lyrics options, are saved to your account rather than to
          the browser. See <L href="/privacy#settings-devices">the Privacy
          Policy</L>.
        </p>
      </LegalSection>

      <LegalSection {...s("offline")}>
        <p>
          When you download tracks in the web app, the audio and the track
          details are saved in an IndexedDB database called{" "}
          <Code>musicy-offline-db</Code> in your browser, with the time you
          downloaded each one. This is what lets you play them without a
          connection. It stays until you remove the downloads in Musicy or
          clear the site’s data in your browser.
        </p>
      </LegalSection>

      <LegalSection {...s("service-worker")}>
        <p>
          The site registers a small service worker (<Code>/sw.js</Code>). At
          the moment it does nothing except clear old caches left by earlier
          versions of the site and then remove itself. It doesn’t store
          anything about you.
        </p>
      </LegalSection>

      <LegalSection {...s("apps")}>
        <p>
          The native Android and iOS apps don’t use browser cookies. They keep
          your personal sign-in key and your preferences in the app’s private
          storage on the device, and save offline downloads in the app’s own
          storage. Deleting the app removes them.
        </p>
      </LegalSection>

      <LegalSection {...s("third-parties")}>
        <Bullets>
          <li>
            <B>Serika Ads</B> sets no cookies or identifiers on people who see
            ads.
          </li>
          <li>
            <B>Google</B> may set its own cookies on its own sign-in pages if
            you choose “Continue with Google”. Those are covered by Google’s
            policies.
          </li>
          <li>
            <B>Serika Accounts</B> may set its own cookies on
            accounts.serika.dev while you link an account.
          </li>
          <li>
            <B>Pages that embed our player</B> are responsible for their own
            cookies. The Musicy player inside them uses no cookies of its own
            to track you.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("control")}>
        <p>
          You can see and delete cookies and site data for music.serika.dev in
          your browser’s settings, usually under Privacy or Site settings.
          Clearing it will:
        </p>
        <Bullets>
          <li>sign you out;</li>
          <li>
            give this browser a new device ID, so it appears as a new device;
          </li>
          <li>
            reset per-device preferences such as interface size and library
            view; and
          </li>
          <li>delete tracks you downloaded for offline listening.</li>
        </Bullets>
        <Callout>
          <p>
            Blocking the cookies listed above stops you from signing in. The
            per-device preferences simply fall back to their defaults if
            storage is blocked or you use a private window.
          </p>
        </Callout>
      </LegalSection>

      <LegalSection {...s("changes")}>
        <p>
          If we add or change a cookie or storage key, we’ll update this page
          and the date at the top. Questions? Email <Email />.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
