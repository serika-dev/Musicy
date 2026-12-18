import type { Metadata } from "next";
import {
  B,
  Bullets,
  Callout,
  Email,
  L,
  LegalPage,
  LegalSection,
  Sub,
  section,
} from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Artist Terms — Serika",
  description:
    "Extra terms for artists who run a profile and upload music in Artist Studio on Serika Music (Musicy): applications, rights and warranties, the licence you grant, releases, credits, stats, takedowns and leaving.",
  alternates: { canonical: "/artist-terms" },
};

const TOC = [
  { id: "scope", title: "What these terms cover" },
  { id: "applying", title: "Applying and verification" },
  { id: "profile", title: "Running your profile" },
  { id: "rights", title: "Your rights and promises" },
  { id: "licence", title: "The licence you give us" },
  { id: "releases", title: "Uploading releases" },
  { id: "credits", title: "Credits, metadata and lyrics" },
  { id: "visibility", title: "Publishing, hiding and removing" },
  { id: "stats", title: "Stats" },
  { id: "money", title: "Payments" },
  { id: "promotion", title: "Promotion and use of your name" },
  { id: "disputes", title: "Disputes and takedowns" },
  { id: "teams", title: "Labels, managers and teams" },
  { id: "leaving", title: "Leaving or losing access" },
  { id: "changes", title: "Changes and contact" },
] as const;

const s = (id: (typeof TOC)[number]["id"]) => section(TOC, id);

export default function ArtistTermsPage() {
  return (
    <LegalPage
      eyebrow="For artists"
      title="Artist Terms"
      current="/artist-terms"
      toc={TOC}
      lead={
        <p>
          The extra terms that apply when you run an artist profile or upload
          music in Artist Studio. They add to the{" "}
          <L href="/terms">Terms of Service</L> and the{" "}
          <L href="/acceptable-use">Acceptable Use Policy</L>.
        </p>
      }
      summary={
        <ul>
          <li>
            Only upload what you own or control, and you’re responsible for
            clearing it.
          </li>
          <li>
            You keep your rights. You let Serika store, convert and stream your
            music on Musicy, its apps, embeds and API while it’s up.
          </li>
          <li>
            You can publish or hide releases yourself at any time. For
            permanent removal or changes, email us.
          </li>
          <li>
            Artist Studio shows totals: listeners, plays and followers. It
            doesn’t show who listened.
          </li>
          <li>
            There are no payouts in Artist Studio unless you have a separate
            written agreement with Serika.
          </li>
        </ul>
      }
    >
      <LegalSection {...s("scope")}>
        <p>
          These Artist Terms apply to you if you apply to run an artist on
          Musicy, if your application is approved, or if you upload or manage
          releases in <L href="/studio">Artist Studio</L>, whether you are
          the artist yourself or act for them (for example as a band member,
          manager or label). “Your music” means the recordings, compositions,
          lyrics, artwork, photos, text and other material you upload or add.
        </p>
        <p>
          Where these Artist Terms and the Terms of Service disagree about
          artist content, these Artist Terms win. A separate written agreement
          between you and Serika wins over both where it says so.
        </p>
      </LegalSection>

      <LegalSection {...s("applying")}>
        <p>
          You apply at <L href="/join-artist">Join as an artist</L>, either
          for a new artist or to claim one already in the catalogue that
          nobody runs yet. You give us the artist name, links where we can
          hear the music or see the artist’s profiles, and optionally a bio
          and a message. You can have one application waiting at a time.
        </p>
        <Bullets>
          <li>
            Someone on our team reviews every application by hand. We may
            approve or reject it at our discretion and may ask you to prove
            that you are the artist or authorised to act for them.
          </li>
          <li>
            When we approve it, your account becomes the one that runs the
            artist, and the artist gets a <B>verified</B> badge.
          </li>
          <li>
            Everything you tell us must be true. Applying for an artist you
            don’t represent is impersonation and breaks these terms.
          </li>
          <li>
            If someone already runs an artist you believe is yours, email{" "}
            <Email /> instead of applying again.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("profile")}>
        <p>
          In Artist Studio you can edit the artist’s bio, website, photo and
          banner. Everything on the artist page is public.
        </p>
        <Bullets>
          <li>
            Keep the profile accurate and about the artist. Don’t use it to
            advertise unrelated products or to post other people’s personal
            information.
          </li>
          <li>
            Only use photos and artwork you have the right to use, including
            the rights of the people shown in them.
          </li>
          <li>
            The artist name and verified badge are managed by us. To change
            the name, email us.
          </li>
          <li>
            We may edit or remove profile content that breaks these terms or
            the Acceptable Use Policy.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("rights")}>
        <p>
          Every time you upload or add anything, you promise to Serika that:
        </p>
        <Bullets>
          <li>
            you own, or have all the licences, permissions and consents needed
            for, the master recording, the underlying composition and lyrics,
            any samples or interpolations, the artwork and the photos;
          </li>
          <li>
            you have the right to give Serika the licence below without
            needing anyone else’s further permission, and the right to make
            your music available in every country where Musicy is available;
          </li>
          <li>
            Serika won’t have to pay anyone (including performers, producers,
            songwriters, publishers, labels, sample owners or collecting
            societies) because of your upload, except as agreed in a separate
            written agreement with Serika or as required by law;
          </li>
          <li>
            your music doesn’t infringe anyone’s copyright, trademark, privacy,
            publicity or other rights, and isn’t defamatory or illegal;
          </li>
          <li>
            the credits and metadata you give are accurate, and you’re not
            using another artist’s name, likeness or voice without their
            permission; and
          </li>
          <li>
            you’ll tell us straight away if any of this stops being true, for
            example if a licence ends.
          </li>
        </Bullets>
        <Callout tone="warning" title="If you’re signed to a label or distributor">
          <p>
            Check that your contract lets you upload directly. Many record and
            distribution deals give the label exclusive rights to streaming
            services. If it doesn’t, your label or distributor should deliver
            the release instead: see <L href="/distributors">For
            Distributors</L>.
          </p>
        </Callout>
        <p>
          You are responsible for any claim that arises because one of these
          promises isn’t true, and you agree to indemnify Serika for it as
          described in the <L href="/terms#indemnity">Terms of Service</L>.
        </p>
      </LegalSection>

      <LegalSection {...s("licence")}>
        <p>
          You keep ownership of your music. While it is on Musicy, you give
          Serika a worldwide, non-exclusive, royalty-free licence to:
        </p>
        <Bullets>
          <li>
            store your music and make copies for backup and delivery;
          </li>
          <li>
            convert it into other formats and qualities, such as lossless FLAC
            and 320, 192 and 128 kbps MP3, and resize or re-encode artwork;
          </li>
          <li>
            stream it to listeners, and let them save it for offline listening
            in the Musicy apps, on music.serika.dev, the Android and iOS apps
            and the embeddable player;
          </li>
          <li>
            show artwork, titles, credits, lyrics, bios and photos, and make
            them available in link previews, embeds, oEmbed and the developer
            API;
          </li>
          <li>
            include your music in search, recommendations, daily mixes,
            autoplay and playlists, including playlists made by other users;
            and
          </li>
          <li>
            use short excerpts, artwork and the artist name to show and
            promote your music on Musicy and in Serika’s channels (for example
            an announcement of a new release).
          </li>
        </Bullets>
        <p>
          The licence doesn’t let Serika sell copies of your music, license it
          to anyone else for their own use, or use it to train AI models.
          It ends when your music is removed from Musicy. At that point it is
          taken out of playlists, embeds on other sites stop playing it, and
          any remaining copies in storage or backups are deleted over time.
        </p>
        <p>
          On the free tier, ads may play before or after your music. That
          doesn’t change the licence above.
        </p>
      </LegalSection>

      <LegalSection {...s("releases")}>
        <p>
          Artist Studio lets you upload releases one track at a time and
          group them into albums, EPs, singles, compilations and mixtapes.
        </p>
        <Bullets>
          <li>
            <B>Audio.</B> Upload lossless masters (FLAC, WAV or ALAC) wherever
            you can: listeners only get lossless playback when the file you
            upload is lossless. Each file can be up to 140 MB. MP3, AAC, OGG
            and Opus are accepted, but play only at their own quality.
          </li>
          <li>
            <B>Cover art.</B> JPG, PNG or WebP, up to 15 MB. Use a square
            image of at least 1400 × 1400 pixels. If you don’t add a cover,
            we use the artwork embedded in the file.
          </li>
          <li>
            <B>Tags.</B> Titles, track numbers, disc numbers, artists, year
            and genre are read from the file’s tags. Tag your files carefully
            before uploading.
          </li>
          <li>
            <B>Ownership.</B> Everything you upload in Artist Studio belongs to
            the artist you are managing, whatever the file’s tags say.
            Featured artists are linked only if they’re already on Musicy.
          </li>
          <li>
            <B>Duplicates.</B> A track with the same title by the same artist
            is treated as a duplicate and isn’t uploaded twice.
          </li>
        </Bullets>
        <p>
          We may refuse, re-encode, re-tag or remove an upload that is
          corrupt, mislabelled, a duplicate, or that breaks these terms.
        </p>
      </LegalSection>

      <LegalSection {...s("credits")}>
        <p>
          Credits tell listeners who made the music. Each track and release
          can list several artists in order, each with a role such as
          primary, featured, remixer, producer, composer, lyricist, vocalist
          or “with”. Credit people accurately and only with their agreement.
        </p>
        <p>
          Lyrics can come from you or from public lyric databases such as
          LRCLib, and can be synced to the music. Romanized lyrics for
          Japanese, Korean and Hindi are generated automatically. If your
          lyrics are wrong, or you don’t want them shown, email <Email />.
        </p>
        <p>
          We may correct obvious mistakes, merge duplicate artists or albums,
          and add alternate names (such as a romanized name) so listeners can
          find you.
        </p>
      </LegalSection>

      <LegalSection {...s("visibility")}>
        <Bullets>
          <li>
            <B>Publish and hide.</B> You can upload a release hidden and make
            it public on release day, and hide it again at any time in Artist
            Studio. Hidden releases don’t appear to listeners.
          </li>
          <li>
            <B>Permanent removal, replacing audio or fixing metadata.</B> Email{" "}
            <Email /> from the account that runs the artist. Tell us which
            release and what you need.
          </li>
          <li>
            <B>What removal means.</B> Removed tracks disappear from Musicy
            and from every playlist, and can no longer be streamed or
            downloaded, and their plays no longer count in Artist Studio.
          </li>
          <li>
            <B>When we remove.</B> We may hide or remove releases ourselves in
            response to a copyright notice, a dispute over who runs the
            artist, a breach of these terms, or a legal requirement.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("stats")}>
        <p>Artist Studio shows:</p>
        <Bullets>
          <li>followers;</li>
          <li>all-time plays across your tracks;</li>
          <li>
            plays and the number of different listeners in the last 28 days,
            compared with the 28 days before; and
          </li>
          <li>your top songs and your releases.</li>
        </Bullets>
        <p>
          Stats are counts only. They never identify listeners, and you may
          not try to work out who listened. We may correct stats, for example
          by removing plays we believe aren’t genuine. Stats are for your
          information and may not match other services’ figures.
        </p>
      </LegalSection>

      <LegalSection {...s("money")}>
        <p>
          Artist Studio doesn’t include royalty payments, payouts or revenue
          sharing. Uploading music to Musicy doesn’t entitle you to any
          payment unless you have a separate written agreement with Serika
          that says otherwise. If we introduce a payment programme, it will
          have its own terms that you can choose to accept.
        </p>
        <p>
          Musicy doesn’t collect or pay performance or mechanical royalties
          for you. If you’re a member of a collecting society, you are
          responsible for any registrations and reporting your membership
          requires.
        </p>
      </LegalSection>

      <LegalSection {...s("promotion")}>
        <p>
          You allow Serika to use the artist name, approved photos, artwork
          and short excerpts of your music to present your music on Musicy and
          in Serika’s own channels, such as release announcements and
          editorial playlists. We won’t suggest that you endorse a product or
          advertiser without your written permission.
        </p>
        <p>
          You may link to your Musicy artist page, embed your music and use
          the Musicy name to tell people where to listen. Don’t use Serika or
          Musicy logos in a way that suggests a partnership we haven’t agreed.
        </p>
      </LegalSection>

      <LegalSection {...s("disputes")}>
        <Bullets>
          <li>
            <B>Copyright notices</B> about your music are handled under our{" "}
            <L href="/copyright">Copyright &amp; DMCA</L> policy. We’ll tell
            you if something is removed and how to respond with a
            counter-notice. Strikes count towards the repeat-infringer policy.
          </li>
          <li>
            <B>Disputes over who runs an artist</B>, for example between band
            members or between an artist and a former label, are for you to
            settle. While it’s unresolved we may hide releases, freeze changes
            or remove everyone’s access to the profile.
          </li>
          <li>
            <B>Disputes over credits or ownership</B> between collaborators:
            we may remove a release until the people involved agree.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("teams")}>
        <p>
          Each artist in Artist Studio is run by one Musicy account, and one
          account can run several artists. If you act for an artist, a band
          or a label roster, you confirm that you are authorised to do so,
          and you are responsible for everything done through your account.
          The artist may ask us to move their profile to a different account
          if your authority ends, and we may do so once we’ve checked their
          request.
        </p>
      </LegalSection>

      <LegalSection {...s("leaving")}>
        <Bullets>
          <li>
            <B>Leaving.</B> To stop running an artist, or to remove an artist
            and their releases from Musicy, email <Email />. If you delete
            your account, the artist stays on Musicy without an owner unless
            you also ask us to remove its releases.
          </li>
          <li>
            <B>Losing access.</B> We may remove your access to an artist, or
            close your account, if you break these terms, the Terms of
            Service or the Acceptable Use Policy, or if the real artist or
            rights holder shows us that you aren’t authorised.
          </li>
          <li>
            <B>What stays.</B> Your promises in{" "}
            <L href="#rights">section 4</L>, the indemnity, and anything that
            needs to continue to deal with claims survive after you leave.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("changes")}>
        <Sub>Changes</Sub>
        <p>
          We may update these Artist Terms. We’ll change the date at the top
          and, for significant changes, tell artists in Artist Studio or by
          email before they take effect. If you don’t agree, you can hide or
          remove your releases.
        </p>
        <Sub>Contact</Sub>
        <p>
          Artist questions, takedowns and changes: <Email />. Labels and
          distributors: see <L href="/distributors">For Distributors</L>.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
