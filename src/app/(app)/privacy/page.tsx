import type { Metadata } from "next";
import {
  B,
  Bullets,
  Callout,
  DataTable,
  Email,
  L,
  LegalPage,
  LegalSection,
  Sub,
  section,
} from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Privacy Policy — Serika",
  description:
    "What Serika Music (Musicy) stores about you and why: your account, listening history, library, devices, uploads, Serika Account linking, scrobbling, ads on the free tier, cookies, retention and your rights.",
  alternates: { canonical: "/privacy" },
};

const TOC = [
  { id: "overview", title: "Who we are and what this covers" },
  { id: "account", title: "Your account" },
  { id: "serika-account", title: "Serika Account and Premium" },
  { id: "listening", title: "Listening history" },
  { id: "library", title: "Your library and social activity" },
  { id: "settings-devices", title: "Settings, devices and sync" },
  { id: "uploads", title: "Images and audio you upload" },
  { id: "artists", title: "Artist applications and Studio" },
  { id: "developer", title: "API keys and apps" },
  { id: "podcasts", title: "Podcasts" },
  { id: "scrobbling", title: "Scrobbling" },
  { id: "ads", title: "Ads on the free tier" },
  { id: "cookies", title: "Cookies and browser storage" },
  { id: "technical", title: "Technical data and logs" },
  { id: "purposes", title: "Why we use it" },
  { id: "sharing", title: "Who else gets it" },
  { id: "public", title: "What other people can see" },
  { id: "retention", title: "How long we keep it" },
  { id: "rights", title: "Your choices and rights" },
  { id: "security", title: "Security" },
  { id: "international", title: "International transfers" },
  { id: "children", title: "Children" },
  { id: "dont", title: "What we don’t do" },
  { id: "changes", title: "Changes to this policy" },
  { id: "contact", title: "Contact" },
] as const;

const s = (id: (typeof TOC)[number]["id"]) => section(TOC, id);

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy Policy"
      current="/privacy"
      toc={TOC}
      lead={
        <p>
          What Serika Music (Musicy) stores about you, why, who else sees it,
          and what you can do about it. We’ve tried to describe what the
          service actually does, not what services usually say.
        </p>
      }
      summary={
        <ul>
          <li>
            We keep what Musicy needs to work: your account, your library, what
            you play, your settings and your devices.
          </li>
          <li>
            Your listening history powers your mixes, recommendations, “Jump
            back in” and stats, and adds anonymous play and listener counts to
            artists’ figures.
          </li>
          <li>
            Uploaded images and audio are stored on Backblaze B2. Podcast
            episodes play from their publishers’ own servers.
          </li>
          <li>
            Free-tier ads come from Serika Ads and are chosen by country and
            device type, not by your listening. Serika Ads sets no cookies.
          </li>
          <li>
            We don’t sell your data, and we don’t use third-party analytics or
            tracking scripts.
          </li>
          <li>
            You can ask for a copy of your data or have your account deleted at
            any time by emailing support@serika.dev.
          </li>
        </ul>
      }
    >
      <LegalSection {...s("overview")}>
        <p>
          Serika Music, also called Musicy (the “Service”), is run by Serika
          (“Serika”, “we”, “us”). This policy covers the website at
          music.serika.dev, the Android and iOS apps, the embeddable player,
          oEmbed and the developer API. Serika is responsible for the personal
          information described here.
        </p>
        <p>
          It doesn’t cover other Serika products, such as Serika Accounts,
          which have their own policies, or third-party sites and services you
          reach from Musicy, such as a podcast publisher’s website or a
          scrobbling service.
        </p>
        <p>
          How cookies and browser storage are used is listed key by key on the{" "}
          <L href="/cookies">Cookies &amp; Storage</L> page. The{" "}
          <L href="/terms">Terms of Service</L> cover the rules for using
          Musicy.
        </p>
      </LegalSection>

      <LegalSection {...s("account")}>
        <p>When you sign up we store:</p>
        <Bullets>
          <li>
            your <B>email address</B>, used to sign in and to identify your
            account when you contact us;
          </li>
          <li>
            your <B>username</B> and <B>display name</B>, which are public;
          </li>
          <li>
            your <B>password</B>, stored only as a bcrypt hash. We can’t see or
            recover it;
          </li>
          <li>
            your <B>role</B> (listener or administrator), your{" "}
            <B>Premium status</B> and, if Serika Accounts reports one, your
            subscription status and plan; and
          </li>
          <li>when your account was created and last changed.</li>
        </Bullets>
        <p>
          Later, you can add a <B>profile photo</B> and a <B>banner</B>. During
          onboarding you can pick <B>favourite genres</B> and follow some
          artists, which we use to recommend music before you’ve played much.
        </p>
        <Sub>Signing in with Google</Sub>
        <p>
          Where Google sign-in is switched on and you use it, Google tells us
          your email address, name, profile picture and Google account ID,
          and we store the
          sign-in tokens Google issues so we can keep you signed in. Google’s
          own privacy policy covers what Google does.
        </p>
        <Sub>Staying signed in</Sub>
        <p>
          On the web you stay signed in with a session cookie (see{" "}
          <L href="#cookies">Cookies and browser storage</L>). The native apps
          exchange your email and password for a personal key named “Mobile
          App”, which is stored on the device and lets the app act for your
          account.
        </p>
      </LegalSection>

      <LegalSection {...s("serika-account")}>
        <p>
          Linking a Serika Account is optional. If you link one from{" "}
          <L href="/settings?section=account">Settings → Serika Account</L>:
        </p>
        <Bullets>
          <li>
            Serika Accounts asks you to approve sharing your basic profile with
            Musicy. We then store your <B>Serika Account ID</B> and{" "}
            <B>Serika username</B> and learn whether that account has Premium.
          </li>
          <li>
            We tell Serika Accounts your Musicy user ID and username, so the
            link shows up on both sides.
          </li>
          <li>
            Serika Accounts keeps your Premium status in sync. When your
            subscription changes, it tells Musicy the account’s email address,
            whether it has Premium and the subscription status. Musicy never
            sees your payment details.
          </li>
          <li>
            Other Serika products you use with the same Serika Account can ask
            Musicy for a <B>short summary of your recent listening</B>: up to
            six top artists and six top tracks from the last 30 days, and the
            last eight different tracks you played, with their titles, artist
            names, artwork and links. They do this so they can show it on your
            profile there, for example on Serika Dating. Private tracks are
            never included.
          </li>
        </Bullets>
        <Callout title="Keeping your listening to yourself">
          <p>
            Turn on <B>Private session</B> in{" "}
            <L href="/settings?section=privacy">Settings → Privacy</L> and
            other Serika products get nothing back. Unlinking your Serika
            Account stops the summary completely and removes the Serika
            Account ID and username from your Musicy account. We also tell
            Serika Accounts to remove its side of the link.
          </p>
        </Callout>
      </LegalSection>

      <LegalSection {...s("listening")}>
        <p>
          Each time you start a track while signed in, we record a play with:
          the track, the time, the track’s length, and what you played it from
          (an album, a playlist, a daily mix or on its own) along with that
          item’s ID. Every play also adds one to the track’s public play count.
        </p>
        <p>We use your listening history to:</p>
        <Bullets>
          <li>
            build your <B>daily mixes</B> and recommendations, and choose what
            plays next when autoplay is on;
          </li>
          <li>
            show <B>Recently played</B> and <B>Jump back in</B> on your home
            page;
          </li>
          <li>work out your own listening stats;</li>
          <li>
            give artists <B>counts</B> in Artist Studio: plays and the number
            of different listeners over the last 28 days. Artists never see
            who those listeners are; and
          </li>
          <li>
            share the short summary described under{" "}
            <L href="#serika-account">Serika Account and Premium</L>, if you
            have linked one and aren’t in a private session.
          </li>
        </Bullets>
        <Sub>Removing things from Recently played</Sub>
        <p>
          “Remove from recently played” hides a track or album from your
          recent lists. It doesn’t delete the plays themselves, which still
          count towards your mixes, stats and artists’ figures. We remember
          what you hid, and when, in your settings (the latest 300 items). If
          you play the item again later, it comes back. To have plays deleted
          from your history, email <Email />.
        </p>
        <Sub>Podcast progress</Sub>
        <p>
          For podcasts, we save where you are in each episode (about every 15
          seconds while it plays) and whether you’ve finished it, so it
          resumes on any device and shows as played. Episodes aren’t added to
          your music listening history.
        </p>
      </LegalSection>

      <LegalSection {...s("library")}>
        <p>We store the things you build in Musicy:</p>
        <Bullets>
          <li>
            <B>Liked songs</B>, <B>saved albums</B>, <B>followed artists</B>,{" "}
            <B>liked playlists</B> and <B>followed podcasts</B>, each with the
            time you added it;
          </li>
          <li>
            your <B>playlists</B>: name, description, cover, whether they are
            public or collaborative, the tracks in them, who added each track
            and when;
          </li>
          <li>
            the <B>collaborators</B> on your playlists and what each may do;
            and
          </li>
          <li>
            which <B>people you follow</B> and who follows you.
          </li>
        </Bullets>
        <p>
          These power your library, your home feed, notifications of new
          releases from artists you follow, and recommendations.
        </p>
      </LegalSection>

      <LegalSection {...s("settings-devices")}>
        <Sub>Your settings</Sub>
        <p>
          Your preferences are saved to your account so they follow you:
          lyrics and romanization options, theme, reduced motion and compact
          mode, audio quality, crossfade, volume normalisation and default
          volume, autoplay and gapless playback, notification choices, private
          session, scrobbling, onboarding answers, how your library sidebar is
          sorted and pinned, and the list of hidden “recently played” items.
        </p>
        <p>
          A few preferences belong to the device rather than the account and
          stay in that browser only: interface size, whether Your Library is
          shown as a list or a grid, how the sidebar looks (its width, view and
          folded sections), and which announcement you dismissed.
          They are never sent to us.
        </p>
        <Sub>Devices and playback across them</Sub>
        <p>
          To let one device control another, each browser or app gets a random
          device ID, kept in its local storage. While you are signed in, we
          store a device record with that ID, a readable name (such as “Chrome
          on Linux”), the browser’s user agent string, whether it is the
          device currently playing, and when it was last seen. Devices that
          have been offline for about five minutes and aren’t playing are
          deleted automatically.
        </p>
        <p>
          While devices are connected, they exchange the current playback
          state through our server: the track, position, queue, shuffle and
          repeat settings, and play or pause commands. That state is relayed
          live and isn’t saved to the database.
        </p>
      </LegalSection>

      <LegalSection {...s("uploads")}>
        <p>
          Profile photos, banners, playlist covers, artist images and uploaded
          audio are stored with our storage provider, <B>Backblaze B2</B>, and
          served from public links so that apps, embeds and link previews can
          show them. Anyone who has the link to a file can open it, so don’t
          upload images you want to keep private.
        </p>
        <Bullets>
          <li>
            Images can be up to 15 MB. We may resize or re-encode them.
          </li>
          <li>
            Audio uploaded by artists is stored as the original file plus
            lower-quality copies (for example 320, 192 and 128 kbps MP3) for
            the quality settings. Tags read from the file, such as title,
            artists, album, track number, year, genre and embedded artwork,
            fill in the release.
          </li>
          <li>
            When you replace an image, the old file may remain in storage for a
            while before it is cleaned up.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("artists")}>
        <p>
          If you apply to run an artist on Musicy, we store the application:
          the artist name, any existing artist you are claiming, your bio, up
          to five links where we can hear your music or see your profile, your
          message to us, and the outcome, including the reviewer, review date
          and any note they leave. Our team uses it to check that profiles end
          up with the right people.
        </p>
        <p>
          When an application is approved, your account is recorded as the
          one that runs that artist. What you add in Artist Studio (bio,
          website, photo, banner and releases) is public. Your personal
          account details are not shown on the artist page.
        </p>
        <p>
          Artist Studio shows artists totals only: followers, all-time plays,
          plays and different listeners in the last 28 days compared with the
          28 days before, and top songs. It does not show who listened.
        </p>
      </LegalSection>

      <LegalSection {...s("developer")}>
        <p>
          When you create an API key in the{" "}
          <L href="/developers/dashboard">developer dashboard</L>, we store
          its name, the key, when you created it and when it was last used.
          Administrators can also create keys for the MCP endpoint, which are
          stored the same way. A key gives full access to your account until
          you revoke it, so keep it secret.
        </p>
        <p>
          If you sign in to an app or service built by someone else, that
          developer handles what you share with them under their own privacy
          policy.
        </p>
        <p>
          Embeds and oEmbed only show public content. Playing an embed on
          another website doesn’t record a play to your listening history.
        </p>
      </LegalSection>

      <LegalSection {...s("podcasts")}>
        <p>
          We fetch podcast RSS feeds from our servers, identifying ourselves
          as “Musicy podcast fetcher”, and store each show’s public details,
          episode list and a copy of its artwork. Publishers don’t learn who
          follows their show on Musicy from this.
        </p>
        <p>
          Episode audio is <B>not</B> stored on Musicy.{" "}
          <B>When you play an episode, your device downloads it directly from
          the publisher’s host</B>, which sees your IP address and user agent,
          like any podcast app. Publishers and their hosting companies may use
          that for download statistics or to insert ads. Their privacy
          policies apply to that.
        </p>
        <p>
          We store which podcasts you follow and where you are in each
          episode, as described above.
        </p>
      </LegalSection>

      <LegalSection {...s("scrobbling")}>
        <p>
          Musicy doesn’t connect to Last.fm, ListenBrainz or any other
          scrobbling service itself, and never sends your listening to them.
          Instead, the web player puts the title, artist, album, artwork and
          playback progress of the current track into the page, where a
          scrobbling browser extension such as <B>Web Scrobbler</B> can read
          it. If you install such an extension, it sends that information to
          the services you have set up in it, under their policies.
        </p>
        <p>
          If you configure Web Scrobbler to send its events back to Musicy, we
          use them only to match the track and add to its play count. The{" "}
          <B>Allow scrobbling</B> setting records your preference about this.
        </p>
      </LegalSection>

      <LegalSection {...s("ads")}>
        <p>
          On the free tier, audio and display ads are served by{" "}
          <B>Serika Ads</B>, Serika’s own ad platform. Premium accounts don’t
          get ads.
        </p>
        <Sub>What Serika Ads uses</Sub>
        <p>
          Ads are matched on coarse details of the ad request, not on you:
        </p>
        <Bullets>
          <li>
            your <B>country</B>, as a two-letter code taken from the header our
            network provider adds to the request (it isn’t looked up from your
            IP address by Serika Ads);
          </li>
          <li>
            your <B>device type</B> (desktop, mobile, tablet or TV), and the{" "}
            <B>browser and operating system family</B> (for example “Chrome”
            and “Android”, never versions or models);
          </li>
          <li>
            the <B>site</B> and <B>placement</B> where the ad appears; and
          </li>
          <li>the hour of the day (in UTC).</li>
        </Bullets>
        <p>
          Ad requests don’t include your Musicy account, email address,
          listening history, library or playlists, and ads aren’t personalised
          from them.
        </p>
        <Sub>What Serika Ads records, and for how long</Sub>
        <Bullets>
          <li>
            <B>No cookies or other identifiers</B> are set on people who see or
            click ads.
          </li>
          <li>
            For each impression and click it records your IP address{" "}
            <B>truncated before it is stored</B> (the last part of an IPv4
            address is set to 0; an IPv6 address is cut to its first 48 bits),
            your browser’s user agent string, and only the origin of the page,
            never its full address.
          </li>
          <li>
            After <B>30 days</B> the truncated IP address, user agent and page
            origin are deleted, and the time is rounded down to the day. What
            remains (which ad, where, when and the coarse details above) is
            used for advertisers’ reports and billing and can’t be tied back to
            a person.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("cookies")}>
        <p>
          Musicy uses a small number of cookies and browser storage keys, all
          needed for the site to work or to remember a choice you made. We
          don’t use advertising or analytics cookies, and Serika Ads sets none.
        </p>
        <Bullets>
          <li>
            <B>Sign-in cookies</B> from our authentication library keep you
            signed in and protect forms against cross-site requests.
          </li>
          <li>
            A short-lived cookie (10 minutes) protects the Serika Account
            linking flow.
          </li>
          <li>
            <B>Local storage</B> holds the device ID used for playback across
            devices and per-device preferences such as interface size and
            library view.
          </li>
          <li>
            <B>IndexedDB</B> holds tracks you download for offline listening in
            the web app.
          </li>
        </Bullets>
        <p>
          The full list, with names and lifetimes, is on the{" "}
          <L href="/cookies">Cookies &amp; Storage</L> page.
        </p>
      </LegalSection>

      <LegalSection {...s("technical")}>
        <p>
          Like any website, our servers and our hosting and network providers
          receive technical information with each request: your IP address,
          the address requested, the time, your browser’s user agent and the
          referring page. Our servers write error logs when something breaks,
          which can include your account ID or email address next to the
          error. We use this to deliver pages, keep the Service secure, stop
          abuse and fix bugs.
        </p>
        <p>
          Audio files are delivered from Backblaze B2 storage, so Backblaze
          also receives the request for each file you play.
        </p>
        <p>
          We don’t use Google Analytics or any other third-party analytics,
          session recording or tracking pixels. The administrator dashboard
          shows totals, such as the number of accounts, Premium accounts and
          plays, worked out from the database.
        </p>
      </LegalSection>

      <LegalSection {...s("purposes")}>
        <p>
          We use personal information for these purposes. Where a law such as
          the GDPR or UK GDPR asks us to name a legal basis, it is shown in
          brackets.
        </p>
        <DataTable
          caption="Purposes and legal bases"
          head={["Purpose", "What it involves", "Legal basis"]}
          rows={[
            {
              key: "service",
              cells: [
                "Running Musicy",
                "Your account, sign-in, library, playlists, playback, downloads, settings, devices and sync.",
                "Contract",
              ],
            },
            {
              key: "personal",
              cells: [
                "Personalisation",
                "Daily mixes, recommendations, autoplay, Recently played, Jump back in and your stats.",
                "Contract; legitimate interests",
              ],
            },
            {
              key: "artists",
              cells: [
                "Artist and catalogue figures",
                "Play counts and anonymous listener counts in Artist Studio and on public pages.",
                "Legitimate interests",
              ],
            },
            {
              key: "premium",
              cells: [
                "Premium",
                "Syncing your Premium status from your linked Serika Account.",
                "Contract",
              ],
            },
            {
              key: "serika",
              cells: [
                "Other Serika products",
                "Sharing a short listening summary with Serika products you use with the same Serika Account.",
                "Consent (by linking; withdraw by unlinking or using a private session)",
              ],
            },
            {
              key: "ads",
              cells: [
                "Ads on the free tier",
                "Choosing and counting ads from coarse, non-identifying details.",
                "Legitimate interests",
              ],
            },
            {
              key: "safety",
              cells: [
                "Safety and integrity",
                "Preventing abuse, fake plays and account takeovers; reviewing artist applications; handling copyright notices.",
                "Legitimate interests; legal obligation",
              ],
            },
            {
              key: "support",
              cells: [
                "Support",
                "Answering your emails and fixing what you report.",
                "Contract; legitimate interests",
              ],
            },
            {
              key: "legal",
              cells: [
                "Legal",
                "Complying with the law, responding to lawful requests and defending legal claims.",
                "Legal obligation; legitimate interests",
              ],
            },
          ]}
        />
        <p>
          We don’t make decisions about you based solely on automated
          processing that have legal or similarly significant effects.
          Recommendations and mixes are automated, but they only choose music.
        </p>
      </LegalSection>

      <LegalSection {...s("sharing")}>
        <p>
          We don’t sell or rent personal information, and we don’t share it
          for other companies’ advertising. It reaches others only in these
          cases:
        </p>
        <Bullets>
          <li>
            <B>Service providers</B> who run parts of Musicy for us under our
            instructions: our hosting and network providers, and Backblaze for
            file storage.
          </li>
          <li>
            <B>Serika Accounts and other Serika products</B>, as described in{" "}
            <L href="#serika-account">Serika Account and Premium</L>, only if
            you link a Serika Account.
          </li>
          <li>
            <B>Serika Ads</B>, which receives the coarse request details
            described in <L href="#ads">Ads on the free tier</L> when an ad is
            shown on the free tier.
          </li>
          <li>
            <B>Google</B>, if you choose to sign in with Google.
          </li>
          <li>
            <B>Podcast publishers’ hosts</B>, which your device contacts
            directly when you play an episode.
          </li>
          <li>
            <B>Lyrics and metadata lookups.</B> We look up lyrics in public
            databases such as LRCLib using a track’s title, artist, album and
            length. No information about you is sent.
          </li>
          <li>
            <B>Other users</B>, who see what you make public (see the next
            section), and <B>artists</B>, who see anonymous totals.
          </li>
          <li>
            <B>Authorities and rights holders</B>, when the law requires it,
            to respond to valid legal process, or to protect the rights,
            safety and property of our users, artists, Serika or the public.
            When we forward a copyright counter-notice, it includes the
            details the sender gave in it, as the law requires.
          </li>
          <li>
            <B>A successor</B>, if the Service is reorganised, merged or sold.
            We’ll tell you before your information becomes subject to a
            different privacy policy.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("public")}>
        <p>Anyone, including people without an account, can see:</p>
        <Bullets>
          <li>
            your profile: username, display name, photo, banner, Premium
            badge, role, join date, public playlists, and how many public
            playlists and liked songs you have;
          </li>
          <li>
            your public playlists, with their tracks and who added them; and
          </li>
          <li>
            anything you publish as an artist in Artist Studio.
          </li>
        </Bullets>
        <p>
          Public pages can be shown in embeds, link previews and search
          results, and read through the API. Make a playlist private if you
          don’t want it shown. Your email address, listening history, liked songs list,
          settings, devices and API keys are never public.
        </p>
      </LegalSection>

      <LegalSection {...s("retention")}>
        <p>
          We keep personal information for as long as your account exists,
          unless a shorter period is listed below. When an account is deleted,
          the account and everything tied to it is deleted from our database.
        </p>
        <DataTable
          caption="How long we keep information"
          head={["Information", "How long"]}
          rows={[
            {
              key: "account",
              cells: [
                "Account, settings, library, playlists, follows",
                "Until you delete them or your account.",
              ],
            },
            {
              key: "history",
              cells: [
                "Listening history and podcast progress",
                "Until your account is deleted, or until you ask us to delete it.",
              ],
            },
            {
              key: "mixes",
              cells: [
                "Daily mixes",
                "Replaced every day; kept until your account is deleted.",
              ],
            },
            {
              key: "devices",
              cells: [
                "Device records",
                "Deleted automatically about five minutes after the device goes offline (unless it is the active player).",
              ],
            },
            {
              key: "hidden",
              cells: [
                "Hidden “recently played” items",
                "The latest 300 only.",
              ],
            },
            {
              key: "serika-link",
              cells: [
                "Serika Account link",
                "Until you unlink or delete your account.",
              ],
            },
            {
              key: "link-cookie",
              cells: [
                "Serika Account linking cookie",
                "10 minutes, or until linking finishes.",
              ],
            },
            {
              key: "keys",
              cells: ["API and MCP keys", "Until you revoke them."],
            },
            {
              key: "applications",
              cells: [
                "Artist applications",
                "Until your account is deleted, as a record of who was given an artist profile.",
              ],
            },
            {
              key: "uploads",
              cells: [
                "Uploaded images and audio",
                "Until the item is removed. Copies of files may stay in storage for a while after that.",
              ],
            },
            {
              key: "ads",
              cells: [
                "Serika Ads request data",
                "Truncated IP, user agent and page origin for 30 days; afterwards only anonymous counts.",
              ],
            },
            {
              key: "email",
              cells: [
                "Emails with support and copyright notices",
                "As long as needed to deal with them, and longer where needed to handle repeat infringement or legal claims.",
              ],
            },
          ]}
        />
        <p>
          Anonymous totals that can’t identify you, such as a track’s play
          count, remain after your account is deleted.
        </p>
      </LegalSection>

      <LegalSection {...s("rights")}>
        <Sub>Things you can do yourself</Sub>
        <Bullets>
          <li>
            Edit your name, username, photo, banner and password on{" "}
            <L href="/profile">your profile</L>.
          </li>
          <li>
            Make playlists private, remove collaborators, unlike, unfollow and
            unsave.
          </li>
          <li>
            Turn on <B>Private session</B>, or unlink your Serika Account, in{" "}
            <L href="/settings">Settings</L>.
          </li>
          <li>Hide items from Recently played.</li>
          <li>
            Revoke API keys in the{" "}
            <L href="/developers/dashboard">developer dashboard</L>.
          </li>
          <li>
            Delete offline downloads, and clear Musicy’s storage in your
            browser settings.
          </li>
        </Bullets>
        <Sub>Things to ask us for</Sub>
        <p>
          Email <Email /> from the address on your account to:
        </p>
        <Bullets>
          <li>get a copy of the personal information we hold about you;</li>
          <li>correct something you can’t change yourself;</li>
          <li>delete your listening history, or your whole account;</li>
          <li>
            object to, or ask us to restrict, how we use your information; or
          </li>
          <li>
            receive your data in a portable, machine-readable format (JSON).
          </li>
        </Bullets>
        <p>
          <L href="/how-to-delete">How to delete your account</L> explains
          deletion step by step. We may need to confirm it’s really you before
          acting, and we’ll reply within one month (or tell you if we need
          longer, as the law allows). These requests are free.
        </p>
        <p>
          Depending on where you live, you may have further rights under laws
          such as the GDPR, UK GDPR or US state privacy laws, including the
          right to withdraw consent at any time and to complain to your data
          protection authority. We’d appreciate the chance to help first.
        </p>
      </LegalSection>

      <LegalSection {...s("security")}>
        <p>We protect your information with measures including:</p>
        <Bullets>
          <li>encrypted HTTPS connections throughout;</li>
          <li>passwords stored only as bcrypt hashes;</li>
          <li>
            secure, HTTP-only cookies for signing in, and signed, short-lived
            state for account linking;
          </li>
          <li>
            secret keys, compared in constant time, for the connections
            between Musicy and other Serika services; and
          </li>
          <li>administrator-only access to admin tools.</li>
        </Bullets>
        <p>
          No service can be perfectly secure. Use a unique password, keep API
          keys secret, and tell us at <Email /> if you notice anything wrong.
          If a breach affects your personal information, we’ll tell you and
          the relevant authorities as the law requires.
        </p>
      </LegalSection>

      <LegalSection {...s("international")}>
        <p>
          Musicy is available worldwide, and our providers may store or process
          information in countries other than yours, including the United
          States and countries in the European Union. Those countries may have
          different data protection laws. Where the law requires it, we rely
          on safeguards such as the European Commission’s standard
          contractual clauses for these transfers.
        </p>
      </LegalSection>

      <LegalSection {...s("children")}>
        <p>
          Musicy isn’t meant for children under 13, or under the minimum age
          for using online services without a parent’s permission where they
          live, and we don’t knowingly collect their personal information. If
          you believe a child has given us personal information, email{" "}
          <Email /> and we’ll delete the account.
        </p>
      </LegalSection>

      <LegalSection {...s("dont")}>
        <Bullets>
          <li>We don’t sell or rent your personal information.</li>
          <li>
            We don’t share your listening with advertisers, and ads aren’t
            targeted using your listening, library or profile.
          </li>
          <li>
            We don’t use third-party analytics, advertising cookies, tracking
            pixels or session recording.
          </li>
          <li>We don’t read the contents of your device or other apps.</li>
          <li>
            We don’t show artists who listened to them, only totals.
          </li>
          <li>We don’t send marketing emails.</li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("changes")}>
        <p>
          We’ll update this policy when Musicy changes, and change the “last
          updated” date at the top. If a change affects how we use information
          you’ve already given us in a significant way, we’ll tell you in the
          app or by email before it takes effect.
        </p>
      </LegalSection>

      <LegalSection {...s("contact")}>
        <p>
          For privacy questions or requests, email <Email />. You can also use
          the <L href="/contact">contact page</L>. Please don’t post personal
          information in public GitHub issues.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
