import type { Metadata } from "next";
import {
  B,
  Bullets,
  Callout,
  DataTable,
  Email,
  InfoCard,
  L,
  LegalPage,
  LegalSection,
  SUPPORT_EMAIL,
  Steps,
  section,
} from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "For Labels & Distributors — Serika",
  description:
    "Deliver your catalogue to Serika Music (Musicy): lossless FLAC streaming, synced lyrics and artist profiles. What to send, metadata that matters, rights, takedowns and reporting.",
  alternates: { canonical: "/distributors" },
};

const TOC = [
  { id: "what", title: "What Musicy is" },
  { id: "why", title: "Why deliver to Musicy" },
  { id: "start", title: "How to get started" },
  { id: "audio", title: "Audio" },
  { id: "artwork", title: "Artwork" },
  { id: "metadata", title: "Metadata" },
  { id: "credits", title: "Artist credits and profiles" },
  { id: "lyrics", title: "Lyrics" },
  { id: "rights", title: "Rights and territories" },
  { id: "updates", title: "Updates and takedowns" },
  { id: "reporting", title: "Stats and reporting" },
  { id: "today", title: "What we don’t do yet" },
  { id: "contact", title: "Contact" },
] as const;

const s = (id: (typeof TOC)[number]["id"]) => section(TOC, id);

export default function DistributorsPage() {
  return (
    <LegalPage
      eyebrow="For labels & distributors"
      title="Deliver your catalogue"
      current="/distributors"
      updated={null}
      toc={TOC}
      lead={
        <>
          <p>
            Serika Music streams in lossless FLAC, with synced lyrics and
            proper artist pages. If you’re a label or distributor, here’s how
            to get your releases on it and what we need from you.
          </p>
          <p className="pt-4">
            <a
              href={`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Catalogue delivery")}`}
              className="inline-flex h-11 items-center justify-center rounded-full bg-primary px-6 text-sm font-bold text-primary-foreground transition-transform hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Email us about delivery
            </a>
          </p>
        </>
      }
    >
      <LegalSection {...s("what")}>
        <p>
          Serika Music, also called Musicy, is a music streaming service run
          by Serika at <L href="https://music.serika.dev">music.serika.dev</L>
          , with native Android and iOS apps. Listeners stream, build
          playlists, follow artists and get daily mixes. There is a free tier
          supported by ads from Serika Ads, Serika’s own ad platform, and a
          Premium tier without ads.
        </p>
        <p>
          Independent artists can upload their own music through{" "}
          <L href="/join-artist">Artist Studio</L>. Labels and distributors
          deliver through us directly, as described below.
        </p>
      </LegalSection>

      <LegalSection {...s("why")}>
        <Bullets>
          <li>
            <B>Lossless by default.</B> Every lossless master is streamed as
            FLAC at its original quality. We also make 320, 192 and 128 kbps
            versions for listeners on slower connections, so nobody hears a
            lossy master you didn’t choose.
          </li>
          <li>
            <B>Synced lyrics.</B> Lyrics follow the song line by line, with
            automatic romanization for Japanese, Korean and Hindi, so
            listeners can sing along in scripts they don’t read.
          </li>
          <li>
            <B>Proper artist pages.</B> Each artist gets a page with a photo,
            banner, bio, website, releases and a follow button, plus a
            verified badge once claimed. Followers see new releases in their
            feed.
          </li>
          <li>
            <B>Accurate credits.</B> Releases can carry several primary
            artists and credited roles, and collaboration names link to each
            member’s page.
          </li>
          <li>
            <B>Discovery.</B> Releases appear in search, daily mixes,
            recommendations and autoplay, and can be shared with
            rich link previews and an embeddable player.
          </li>
          <li>
            <B>Artists stay in control.</B> Your artists can claim their
            profiles and manage their image and bio in Artist Studio, while
            you keep control of delivery.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("start")}>
        <Steps>
          <li>
            <B>Email us</B> at <Email /> with the subject “Catalogue
            delivery”. Tell us who you are, which labels or artists you
            represent, roughly how many releases you’d like to deliver, and
            where we can hear them (a public link to an existing release is
            ideal).
          </li>
          <li>
            <B>We agree the details</B> with you: which releases, how files
            reach us, and anything specific about rights or release dates.
          </li>
          <li>
            <B>You send the files and metadata.</B> We import them, check that
            the artwork, credits and track order are right, and tell you when
            each release is live.
          </li>
          <li>
            <B>Your artists can claim their profiles</B> through{" "}
            <L href="/join-artist">Join as an artist</L> once their music is
            on Musicy. Tell us if you’d rather manage the profiles yourself.
          </li>
        </Steps>
      </LegalSection>

      <LegalSection {...s("audio")}>
        <DataTable
          caption="Audio requirements"
          head={["", "What we need"]}
          rows={[
            {
              key: "format",
              cells: [
                "Format",
                "Lossless masters: FLAC (preferred), WAV or ALAC. One file per track.",
              ],
            },
            {
              key: "quality",
              cells: [
                "Quality",
                "The best master you have: 16-bit/44.1 kHz or higher. We stream FLAC at the quality you deliver.",
              ],
            },
            {
              key: "lossy",
              cells: [
                "Lossy files",
                "MP3, AAC, OGG and Opus are accepted only if no lossless master exists, and stream at their own quality without a lossless option.",
              ],
            },
            {
              key: "size",
              cells: ["File size", "Up to 140 MB per track. Ask us about longer files."],
            },
            {
              key: "tags",
              cells: [
                "Tags",
                "Embed title, artist, album, album artist, track and disc numbers, year and genre. We read them on import.",
              ],
            },
            {
              key: "naming",
              cells: [
                "File names",
                "Start with the track number, e.g. “01 - Title.flac”, or “2-03 - Title.flac” for disc 2.",
              ],
            },
          ]}
        />
        <p>
          Please don’t upsample, re-encode lossy audio as FLAC, or add
          watermarks or padding silence. Listeners choose Musicy for the real
          master.
        </p>
      </LegalSection>

      <LegalSection {...s("artwork")}>
        <Bullets>
          <li>
            <B>Cover art:</B> square JPG, PNG or WebP, at least 1400 × 1400
            pixels (3000 × 3000 is ideal), up to 15 MB.
          </li>
          <li>
            No URLs, social handles, prices, store logos or “new release”
            banners on the cover. It should match the artwork used on other
            services.
          </li>
          <li>
            <B>Artist images:</B> a square photo for the artist page and,
            optionally, a wide banner. Only send images you have the right to
            use.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("metadata")}>
        <p>For each release, send a delivery sheet (a spreadsheet is fine) with:</p>
        <DataTable
          caption="Release metadata"
          head={["Field", "Notes"]}
          rows={[
            {
              key: "title",
              cells: [
                "Release title",
                "As it should appear, including version info in the title only if it’s part of the official title.",
              ],
            },
            {
              key: "type",
              cells: [
                "Release type",
                "Album, EP, Single, Compilation or Mixtape.",
              ],
            },
            {
              key: "date",
              cells: [
                "Release date",
                "Original release date. For a future release, the date it should go public.",
              ],
            },
            {
              key: "genre",
              cells: [
                "Genres",
                "One or more, most important first.",
              ],
            },
            {
              key: "tracks",
              cells: [
                "Track list",
                "Track and disc numbers, titles, and the artists credited on each track with their roles.",
              ],
            },
            {
              key: "label",
              cells: ["Label and ℗/© lines", "For our records and for takedown matching."],
            },
            {
              key: "codes",
              cells: [
                "UPC/EAN and ISRCs",
                "Please include them. Musicy doesn’t display them yet, but we use them to match takedowns and updates to the right recordings.",
              ],
            },
            {
              key: "explicit",
              cells: [
                "Explicit content",
                "Tell us which tracks are explicit. Musicy doesn’t show an explicit label on music yet; we keep the information for when it does.",
              ],
            },
            {
              key: "names",
              cells: [
                "Alternate artist names",
                "Romanized or translated names (e.g. 花譜 / KAF), so listeners can find the artist in either script.",
              ],
            },
          ]}
        />
      </LegalSection>

      <LegalSection {...s("credits")}>
        <p>
          Credits on Musicy are an ordered list of artists, each with a role:{" "}
          <B>primary</B>, <B>featured</B>, <B>remixer</B>, <B>producer</B>,{" "}
          <B>composer</B>, <B>lyricist</B>, <B>vocalist</B> or <B>with</B>.
          A release or track can have more than one primary artist, and the
          display line (“A, B &amp; C” or “A feat. B”) is built from the
          credits.
        </p>
        <Bullets>
          <li>
            List each artist separately rather than as one combined string, so
            every artist links to their own page.
          </li>
          <li>
            For a named duo or group that releases together (“A &amp; B” as
            an act), tell us its members and we’ll link the collaboration to
            each member’s page.
          </li>
          <li>
            Use each artist’s name exactly as it appears on their existing
            releases. If we already have the artist under a different
            spelling or script, we’ll match them rather than creating a
            duplicate.
          </li>
          <li>
            For an artist with an existing profile, a short bio, photo and
            website link are welcome. Artists who claim their profile can then
            keep it up to date themselves.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("lyrics")}>
        <p>
          Send lyrics as plain text, or as synced LRC files with a timestamp
          per line if you have them. Where we don’t receive lyrics, we may
          look them up in public lyric databases such as LRCLib. Tell us if a
          release must not show lyrics, or if you hold the lyric rights and
          want only your versions used.
        </p>
      </LegalSection>

      <LegalSection {...s("rights")}>
        <Bullets>
          <li>
            Only deliver releases you’re authorised to distribute to streaming
            services, with all recording, composition, artwork and sample
            rights cleared. The promises in the{" "}
            <L href="/artist-terms#rights">Artist Terms</L> apply to your
            deliveries too, unless a written agreement with Serika says
            otherwise.
          </li>
          <li>
            <B>Territories:</B> Musicy is available worldwide and doesn’t
            currently restrict releases by country. Deliver only releases you
            can make available worldwide, or tell us about restrictions before
            delivery so we can decide together whether to include them.
          </li>
          <li>
            <B>Release dates:</B> we can keep a release hidden after import
            and make it public on its release date. Tell us the date and time
            zone.
          </li>
          <li>
            If you deliver for an artist who also uploads directly in Artist
            Studio, let us know so we don’t end up with duplicate releases.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("updates")}>
        <p>
          Email <Email /> from the address we know you by. Include the release
          title, artist, UPC and the Musicy link if you have it.
        </p>
        <Bullets>
          <li>
            <B>Takedowns:</B> tell us which releases or tracks to remove, and
            whether it’s urgent. Removed tracks disappear from Musicy and from
            every playlist, and can no longer be streamed or downloaded.
          </li>
          <li>
            <B>Updates:</B> corrected metadata, new artwork, replacement
            masters, or added lyrics.
          </li>
          <li>
            <B>Ending distribution:</B> if your rights to a release end, tell
            us and we’ll take it down. If the artist moves to another label or
            distributor, the new rights holder can deliver the release again.
          </li>
          <li>
            <B>Disputes:</B> if someone else has delivered or uploaded your
            catalogue, use the <L href="/copyright">Copyright &amp; DMCA</L>{" "}
            process or email us with evidence of your rights.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("reporting")}>
        <p>
          Artist Studio gives each artist, and anyone running their profile,
          these figures:
        </p>
        <Bullets>
          <li>followers;</li>
          <li>all-time plays across the artist’s tracks;</li>
          <li>
            plays and the number of different listeners in the last 28 days,
            compared with the 28 days before; and
          </li>
          <li>top songs and the artist’s releases.</li>
        </Bullets>
        <p>
          Each track’s play count is also shown publicly. Figures are counts,
          not identities: no one can see who listened. There are no
          downloadable statements or per-territory reports at the moment.
        </p>
      </LegalSection>

      <LegalSection {...s("today")}>
        <Callout title="So you can plan honestly">
          <p>
            Musicy is still growing. Today there is <B>no automated feed</B>{" "}
            (such as DDEX), no self-serve label portal, no built-in royalty
            accounting and no payouts. Deliveries are arranged by email and
            imported by our team, and any commercial terms are agreed with
            you in writing. We’ll update this page as that changes.
          </p>
        </Callout>
      </LegalSection>

      <LegalSection {...s("contact")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <InfoCard label="Delivery and partnerships">
            <p>
              <Email />
            </p>
            <p className="text-muted-foreground">Subject: “Catalogue delivery”</p>
          </InfoCard>
          <InfoCard label="Takedowns and updates">
            <p>
              <Email />
            </p>
            <p className="text-muted-foreground">
              Subject: “Takedown” or “Release update”, with the UPC
            </p>
          </InfoCard>
        </div>
        <p>
          Independent artist? You don’t need a distributor: apply at{" "}
          <L href="/join-artist">Join as an artist</L> and upload in Artist
          Studio.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
