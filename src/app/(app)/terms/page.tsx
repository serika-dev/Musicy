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
  title: "Terms of Service — Serika",
  description:
    "The terms for using Serika Music (Musicy): accounts, free and Premium plans, ads, offline downloads, artist uploads, podcasts, the developer API, acceptable use, copyright and termination.",
  alternates: { canonical: "/terms" },
};

const TOC = [
  { id: "about", title: "About these terms" },
  { id: "eligibility", title: "Who can use Musicy" },
  { id: "account", title: "Your account" },
  { id: "serika-account", title: "Serika Account" },
  { id: "service", title: "What Musicy offers" },
  { id: "plans", title: "Free and Premium" },
  { id: "ads", title: "Ads on the free tier" },
  { id: "licence", title: "Your licence to listen" },
  { id: "downloads", title: "Offline downloads" },
  { id: "your-content", title: "Your content" },
  { id: "artists", title: "Artists and Artist Studio" },
  { id: "podcasts", title: "Podcasts" },
  { id: "lyrics", title: "Lyrics, romanization and metadata" },
  { id: "developers", title: "API, embeds and oEmbed" },
  { id: "other-serika", title: "Other Serika products" },
  { id: "acceptable-use", title: "Acceptable use" },
  { id: "copyright", title: "Copyright and repeat infringers" },
  { id: "our-rights", title: "Serika’s rights and open source" },
  { id: "feedback", title: "Feedback and bug reports" },
  { id: "termination", title: "Suspension and termination" },
  { id: "availability", title: "Changes and availability" },
  { id: "disclaimers", title: "Disclaimers" },
  { id: "liability", title: "Limitation of liability" },
  { id: "indemnity", title: "Indemnity" },
  { id: "disputes", title: "Disputes" },
  { id: "changes", title: "Changes to these terms" },
  { id: "general", title: "General" },
  { id: "contact", title: "Contact" },
] as const;

const s = (id: (typeof TOC)[number]["id"]) => section(TOC, id);

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      current="/terms"
      toc={TOC}
      lead={
        <p>
          The agreement between you and Serika for using Serika Music, also
          called Musicy: the website at music.serika.dev, the Android and iOS
          apps, embeds and the developer API.
        </p>
      }
      summary={
        <ul>
          <li>
            Musicy is for personal listening. Don’t rip, resell or publicly
            broadcast what you stream.
          </li>
          <li>
            The free tier is supported by audio and display ads from Serika
            Ads. Premium comes through your Serika Account and has no ads.
          </li>
          <li>
            Playlists, photos and anything else you add stay yours. You give us
            the permission we need to store and show them.
          </li>
          <li>
            Artists must own or control the rights to everything they upload,
            and stay responsible for it.
          </li>
          <li>
            Copyright complaints go through our{" "}
            <L href="/copyright">Copyright &amp; DMCA</L> process, and repeat
            infringers lose their accounts.
          </li>
          <li>
            The service is provided as it is. Our liability is limited as far
            as the law allows.
          </li>
        </ul>
      }
    >
      <LegalSection {...s("about")}>
        <p>
          These Terms of Service (the “Terms”) are an agreement between you and
          Serika (“Serika”, “we”, “us”). They cover your use of Serika Music,
          which also goes by Musicy (the “Service”). The Service includes the
          website at <L href="https://music.serika.dev">music.serika.dev</L>,
          the native Android and iOS apps, the embeddable player, oEmbed, the
          developer API and Artist Studio.
        </p>
        <p>
          By creating an account, signing in, or using the Service without an
          account (for example by playing an embed or browsing the catalogue),
          you agree to these Terms. If you don’t agree, please don’t use the
          Service.
        </p>
        <p>These pages also form part of the Terms:</p>
        <Bullets>
          <li>
            the <L href="/acceptable-use">Acceptable Use Policy</L>, which sets
            out what you may and may not do;
          </li>
          <li>
            the <L href="/copyright">Copyright &amp; DMCA Policy</L>, which
            explains how we handle infringement notices and counter-notices;
          </li>
          <li>
            the <L href="/artist-terms">Artist Terms</L>, if you run an artist
            profile or upload music in Artist Studio; and
          </li>
          <li>
            the <L href="/developers/docs">developer documentation</L>, if you
            use the API, embeds or oEmbed.
          </li>
        </Bullets>
        <p>
          Our <L href="/privacy">Privacy Policy</L> and{" "}
          <L href="/cookies">Cookies &amp; Storage</L> page explain how we
          handle personal information. They aren’t contract terms, but please
          read them.
        </p>
        <p>
          If these Terms and one of the pages above disagree, the more specific
          page wins on its own topic. For example, the Artist Terms win on
          artist uploads.
        </p>
      </LegalSection>

      <LegalSection {...s("eligibility")}>
        <p>To use Musicy you must:</p>
        <Bullets>
          <li>
            be at least 13 years old, or the minimum age in your country for
            using an online service like this without a parent’s permission
            if that is higher;
          </li>
          <li>
            if you are under the age of legal adulthood where you live, have a
            parent or guardian who has read and agreed to these Terms for you;
          </li>
          <li>
            not have been barred from the Service before, unless we have told
            you in writing that you may come back; and
          </li>
          <li>
            not be prohibited from using the Service by the laws that apply to
            you.
          </li>
        </Bullets>
        <p>
          If you use Musicy on behalf of a company, label, distributor or other
          organisation, you confirm that you are authorised to accept these
          Terms for it, and “you” includes that organisation.
        </p>
      </LegalSection>

      <LegalSection {...s("account")}>
        <p>
          You can create an account with an email address, a username, a
          display name and a password. Where it is switched on, you can also
          sign in with Google. You can listen to some things, such as embeds
          and public pages, without an account, but most features need one.
        </p>
        <Sub>Keep it accurate and keep it safe</Sub>
        <Bullets>
          <li>
            Give us a real email address that you control. We use it to
            identify your account, and it is how you prove the account is yours
            if you ask us to change or delete it.
          </li>
          <li>
            Use a strong password that you don’t use anywhere else. We store
            passwords only as salted hashes, so we can never tell you what
            yours is.
          </li>
          <li>
            Don’t share your password, session or API keys. Anything done
            through your account, its keys or a signed-in app is treated as
            done by you.
          </li>
          <li>
            Tell us straight away at <Email /> if you think someone else has
            got into your account.
          </li>
        </Bullets>
        <Sub>One person, one account</Sub>
        <p>
          Accounts are personal. Don’t sell, rent, transfer or share yours, and
          don’t create extra accounts to get around limits, inflate plays,
          follows or likes, or come back after being suspended. Artists and
          labels who run several artist profiles do that from one account
          through Artist Studio, not with an account per artist.
        </p>
        <Sub>Usernames and display names</Sub>
        <p>
          Your username and display name are public. Don’t choose a name that
          impersonates someone, infringes a trademark, or is abusive. We may
          change or reclaim a name that breaks these Terms or the{" "}
          <L href="/acceptable-use">Acceptable Use Policy</L>, or that is
          plainly being squatted, and we’ll tell you when we do.
        </p>
      </LegalSection>

      <LegalSection {...s("serika-account")}>
        <p>
          Musicy is part of the Serika family of products. From{" "}
          <L href="/settings?section=account">Settings → Serika Account</L> you
          can link your Musicy account to a Serika Account. Linking is
          optional, and you can unlink at any time from the same place.
        </p>
        <p>When you link a Serika Account:</p>
        <Bullets>
          <li>
            we store your Serika Account ID and username next to your Musicy
            account, and Serika Accounts records which Musicy account it is
            linked to;
          </li>
          <li>
            your Premium status follows your Serika Account, so a Premium
            subscription bought there unlocks Premium here; and
          </li>
          <li>
            a Serika Account that has been suspended can’t be linked.
          </li>
        </Bullets>
        <p>
          Your use of Serika Accounts itself, including how you pay for a
          subscription, is covered by the terms you accepted there.
        </p>
      </LegalSection>

      <LegalSection {...s("service")}>
        <p>Musicy is a music streaming service. Today it includes:</p>
        <Bullets>
          <li>
            streaming of the catalogue in lossless FLAC where we have a
            lossless master, with Auto, Low, Medium and High quality settings
            for slower connections;
          </li>
          <li>
            synced and plain lyrics, with optional romanization for Japanese,
            Korean and Hindi;
          </li>
          <li>
            your library: liked songs, playlists (including collaborative
            ones), saved albums, followed artists and followed podcasts;
          </li>
          <li>
            daily mixes, recommendations, autoplay, “Jump back in” and listening
            stats built from what you play;
          </li>
          <li>
            playback across your devices, where one device can control what
            another is playing;
          </li>
          <li>
            offline downloads in the web app and the native apps;
          </li>
          <li>podcasts imported from their publishers’ RSS feeds;</li>
          <li>public profiles you can follow;</li>
          <li>
            Artist Studio, for approved artists to run their profile and
            upload releases; and
          </li>
          <li>a developer API, oEmbed and an embeddable player.</li>
        </Bullets>
        <p>
          The catalogue changes. Rights holders add and remove music, artists
          hide or take down releases, and podcast publishers change their
          feeds. We don’t promise that any particular track, album, artist or
          episode will be available, or will stay available.
        </p>
      </LegalSection>

      <LegalSection {...s("plans")}>
        <Sub>Free</Sub>
        <p>
          A free account can use Musicy at no charge. To keep it that way,
          the free tier is supported by advertising (see the{" "}
          <L href="#ads">next section</L>). We may set reasonable limits on
          free accounts and change them over time. If we take a feature away
          from free accounts, we’ll say so in the app or on this site first.
        </p>
        <Sub>Premium</Sub>
        <p>
          Premium is an account status that removes ads. You get it through a
          Premium subscription on your linked Serika Account, or when we grant
          it to you directly (for example to an artist, a partner or a tester).
          Your Premium badge appears on your public profile.
        </p>
        <Bullets>
          <li>
            <B>Buying, billing and cancelling.</B> Musicy doesn’t take payments
            itself. Prices, payment, renewals, cancellations and refunds for a
            Premium subscription are handled by Serika Accounts under the
            terms shown when you subscribe there.
          </li>
          <li>
            <B>When Premium ends.</B> If your subscription ends, lapses or is
            refunded, Serika Accounts tells Musicy and your account goes back
            to free. Your library stays as it is, and ads return until you
            subscribe again.
          </li>
          <li>
            <B>Unlinking.</B> If you unlink your Serika Account, Premium no
            longer syncs to Musicy.
          </li>
          <li>
            <B>Granted Premium.</B> Premium we grant directly is a courtesy. We
            may end it at any time unless we agreed otherwise in writing.
          </li>
        </Bullets>
        <p>
          What Premium includes beyond removing ads can change. We’ll describe
          the current benefits wherever we offer Premium.
        </p>
      </LegalSection>

      <LegalSection {...s("ads")}>
        <p>
          On the free tier, Musicy may play audio ads between tracks and show
          display ads in the app. Ads are served by{" "}
          <B>Serika Ads</B>, Serika’s own advertising platform, not by an
          outside ad network.
        </p>
        <Bullets>
          <li>
            Ads are chosen from coarse, non-identifying details of the request,
            such as your country, device type (desktop, mobile, tablet or TV),
            where in the app the ad appears and the time of day. They are not
            chosen from your listening history, your playlists or your profile.
          </li>
          <li>
            Serika Ads doesn’t set cookies or other identifiers on the people
            who see ads. The <L href="/privacy#ads">Privacy Policy</L> explains
            exactly what it records and for how long.
          </li>
          <li>
            Don’t block, skip, mute, hide or tamper with ads using scripts,
            modified clients or other tricks the app doesn’t offer, and don’t
            fake impressions or clicks.
          </li>
          <li>
            Advertisers are responsible for their ads. An ad on Musicy is not
            an endorsement by Serika or by the artist you were listening to.
            If an ad looks misleading or offensive, tell us at <Email />.
          </li>
        </Bullets>
        <p>Premium accounts don’t get ads.</p>
      </LegalSection>

      <LegalSection {...s("licence")}>
        <p>
          Subject to these Terms, Serika gives you a personal, limited,
          non-exclusive, non-transferable and revocable licence to use the
          Service and to stream, and where offered download, the content on
          it, for your own personal, non-commercial listening.
        </p>
        <p>That licence does not let you:</p>
        <Bullets>
          <li>
            copy, record, rip, capture, convert or save audio, artwork or
            lyrics outside the downloads feature the apps provide;
          </li>
          <li>
            redistribute, re-upload, sell, rent, sublicense or otherwise make
            content from Musicy available to anyone else;
          </li>
          <li>
            play Musicy in public or commercial settings, such as a shop, bar,
            restaurant, gym, venue, radio or TV broadcast, livestream, or a
            DJ set, unless the rights holders have licensed you separately to
            do so;
          </li>
          <li>
            use music, lyrics, artwork or metadata from Musicy to train,
            fine-tune or evaluate machine-learning or AI models, or to build a
            competing catalogue or dataset;
          </li>
          <li>
            get around any technical limit on access, quality, downloads, ads
            or availability; or
          </li>
          <li>
            remove or change any copyright, trademark or attribution notice.
          </li>
        </Bullets>
        <p>
          Music, artwork, lyrics and podcast episodes belong to the artists,
          labels, songwriters, publishers and podcasters who made them, or to
          their licensors. Nothing in these Terms gives you ownership of any of
          it.
        </p>
      </LegalSection>

      <LegalSection {...s("downloads")}>
        <p>
          You can save tracks for offline listening. In the web app downloads
          are stored in your browser’s storage on that device. In the Android
          and iOS apps they are stored in the app’s own storage.
        </p>
        <Bullets>
          <li>
            Downloads are for listening in Musicy on that device only. They are
            covered by the licence in the previous section, and you may not
            copy them out of the app or share them.
          </li>
          <li>
            A download may stop playing, or be removed, if the track is taken
            down or made private, or if your account is suspended or
            closed.
          </li>
          <li>
            Downloads use space on your device and can be cleared by your
            browser or operating system. Deleting them is up to you, and we
            can’t restore them.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("your-content")}>
        <p>
          “Your content” is anything you add to Musicy: playlists, their names,
          descriptions and cover images; your profile photo and banner; your
          username and display name; and, if you are an artist, your bio,
          images, links and uploads (the <L href="/artist-terms">Artist
          Terms</L> add more rules for those).
        </p>
        <Sub>You keep ownership</Sub>
        <p>
          You keep whatever rights you have in your content. You give Serika a
          worldwide, non-exclusive, royalty-free licence to host, store, copy,
          resize, transcode, display, perform and distribute your content,
          only as needed to run, secure, show and improve the Service. That
          includes showing public content to anyone, on Musicy, in embeds, in
          link previews and through the API. The licence ends when you delete
          the content or your account, except for copies that other people
          have legitimately saved (for example a collaborative playlist you
          added tracks to), copies kept in backups for a limited time, and
          anything we must keep by law.
        </p>
        <Sub>Public and private</Sub>
        <Bullets>
          <li>
            New playlists are public unless you make them private. Anyone can
            see a public playlist, including its name, description, cover,
            tracks and your name as its owner.
          </li>
          <li>
            In a collaborative playlist, the people you invite can add and
            sometimes remove tracks. You are responsible for whom you invite.
          </li>
          <li>
            Your profile, with your username, display name, photo, banner,
            Premium badge, join date, public playlists and follower counts, is
            public.
          </li>
        </Bullets>
        <Sub>Your promises about your content</Sub>
        <p>
          You confirm that you have the right to post your content and to give
          us the licence above, and that it doesn’t break the law, these Terms
          or the <L href="/acceptable-use">Acceptable Use Policy</L>. Cover
          images and profile photos you didn’t make, such as album art you
          found online, are your responsibility. We may remove content that we
          believe breaks these rules.
        </p>
      </LegalSection>

      <LegalSection {...s("artists")}>
        <p>
          Artists apply to run a profile at{" "}
          <L href="/join-artist">Join as an artist</L>. Someone on our team
          reviews every application by hand. We may approve, reject or ask
          for more information at our discretion, and an approval can be
          reversed if it turns out to be wrong.
        </p>
        <p>
          Once approved, you can run the artist in{" "}
          <L href="/studio">Artist Studio</L>: edit the bio, photo, banner and
          website, upload releases, publish or hide them, and see your
          listeners, plays and followers. The{" "}
          <L href="/artist-terms">Artist Terms</L> apply in addition to these
          Terms and cover, among other things:
        </p>
        <Bullets>
          <li>
            the promises you make about owning or controlling every recording,
            composition, artwork and lyric you upload;
          </li>
          <li>
            the licence you give Serika to store, transcode and stream your
            releases;
          </li>
          <li>credits, metadata and lyrics;</li>
          <li>takedowns, disputes and what happens if you leave; and</li>
          <li>
            the fact that Artist Studio does not include payouts unless you
            have a separate written agreement with Serika.
          </li>
        </Bullets>
        <p>
          Labels and distributors delivering a catalogue should read{" "}
          <L href="/distributors">For Distributors</L>.
        </p>
      </LegalSection>

      <LegalSection {...s("podcasts")}>
        <p>
          Podcasts on Musicy come from their publishers’ public RSS feeds. We
          fetch each feed from our servers, keep a copy of the show’s details,
          episode list and artwork, and refresh it regularly.{" "}
          <B>Episode audio is not hosted by Musicy</B>: it plays straight from
          the publisher’s own host.
        </p>
        <Bullets>
          <li>
            Podcasts and their episodes belong to their creators. The
            publisher is responsible for what an episode says, its ads and its
            availability.
          </li>
          <li>
            Because audio comes from the publisher’s host, that host receives
            your request, as it would in any podcast app. See the{" "}
            <L href="/privacy#podcasts">Privacy Policy</L>.
          </li>
          <li>
            If you publish a podcast and want it removed from Musicy, or want to
            report an episode, email <Email /> from an address connected to the
            feed.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("lyrics")}>
        <p>
          Lyrics come from artists, from our team, and from public lyric
          databases such as LRCLib. Romanized lyrics are generated
          automatically. Genres, credits and other metadata come from the
          files and information that artists and rights holders give us.
        </p>
        <p>
          We work to get these right, but lyrics, timings, romanizations and
          metadata can be wrong or incomplete. They are provided for your
          personal enjoyment while listening and are covered by the licence
          in <L href="#licence">section 8</L>. Report mistakes at <Email />.
        </p>
      </LegalSection>

      <LegalSection {...s("developers")}>
        <p>
          The <L href="/developers">developer portal</L> offers a Web API,
          personal API keys, oEmbed, an embeddable player and an iframe SDK.
          By using them you agree to these Terms and to the{" "}
          <L href="/developers/docs">documentation</L>. In particular:
        </p>
        <Bullets>
          <li>
            <B>Keys are passwords.</B> An API key acts as your account and can
            read and change your library. Keep keys on your own server, never
            in browser code or a public repository, and revoke any key that
            leaks from the <L href="/developers/dashboard">dashboard</L>.
          </li>
          <li>
            <B>Your users’ trust.</B> Never ask other people for their Musicy
            password. The sign-in endpoint for apps is only for apps you ship
            to your own listeners, as the docs explain.
          </li>
          <li>
            <B>Embeds and oEmbed.</B> You may embed public tracks, albums,
            artists and playlists with the official player or oEmbed, with
            their artwork and links back to Musicy intact. Don’t change the
            player, hide its attribution, strip ads, autoplay in a misleading
            way or extract the audio stream from it.
          </li>
          <li>
            <B>Fair use of the API.</B> Don’t use the API to download or mirror
            the catalogue, re-host audio, build a competing streaming service,
            fake plays, train AI models on content, or send so many requests
            that the Service slows down for others. We may rate-limit,
            restrict or revoke access to protect the Service.
          </li>
          <li>
            <B>Your app is yours.</B> You are responsible for your
            integration, its users and its privacy notices. Don’t imply that
            Serika endorses it, and don’t use Serika or Musicy logos except to
            link to us accurately.
          </li>
          <li>
            <B>MCP endpoint.</B> The MCP endpoint is for administrators of the
            Service. MCP keys may only be used by the admin who created them.
          </li>
        </Bullets>
        <p>
          We may change, version or retire API endpoints. We’ll try to give
          notice in the docs before breaking changes, but we can’t promise it
          when security or legal reasons require quick action.
        </p>
      </LegalSection>

      <LegalSection {...s("other-serika")}>
        <p>
          If you link a Serika Account, other Serika products you use with
          that same account can show a short summary of your recent listening,
          such as your top artists and tracks of the last 30 days, where that
          product offers it (for example on a Serika Dating profile). Private
          tracks are never included. Turning on{" "}
          <B>Private session</B> in{" "}
          <L href="/settings?section=privacy">Settings → Privacy</L> stops the
          summary from being shared, and unlinking your Serika Account stops
          it completely. The <L href="/privacy#serika-account">Privacy
          Policy</L> has the details.
        </p>
      </LegalSection>

      <LegalSection {...s("acceptable-use")}>
        <p>
          The full rules are in the{" "}
          <L href="/acceptable-use">Acceptable Use Policy</L>. In short, don’t:
        </p>
        <Bullets>
          <li>upload or share content you don’t have the rights to;</li>
          <li>
            manipulate plays, listeners, followers, likes or charts, whether by
            bots, scripts, looped playback, click farms or paid schemes;
          </li>
          <li>
            scrape, mirror or bulk-download the catalogue, or get around access
            controls, quality limits or ads;
          </li>
          <li>
            impersonate an artist, a label, Serika or anyone else, or claim an
            artist profile that isn’t yours;
          </li>
          <li>
            harass people, or post hateful, sexually exploitative, violent or
            illegal content in names, bios, playlist titles, descriptions or
            images;
          </li>
          <li>
            attack, probe or overload the Service, or use it to spread malware
            or spam.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("copyright")}>
        <p>
          We respect the rights of creators and expect you to do the same. If
          you believe something on Musicy infringes your copyright, send us a
          notice as described on the{" "}
          <L href="/copyright">Copyright &amp; DMCA</L> page. If your content
          was removed and you believe that was a mistake, the same page
          explains how to send a counter-notice.
        </p>
        <p>
          <B>Repeat infringers.</B> We terminate, in appropriate
          circumstances, the accounts of people who repeatedly infringe
          copyright. That includes listeners who post infringing images or
          playlists and artists who upload music they don’t control. How we
          count strikes is explained on the{" "}
          <L href="/copyright#repeat-infringers">Copyright &amp; DMCA</L>{" "}
          page.
        </p>
      </LegalSection>

      <LegalSection {...s("our-rights")}>
        <p>
          Apart from your content and content owned by artists, labels,
          podcasters and other third parties, the Service, including its
          design, branding, the names “Serika”, “Serika Music” and “Musicy”,
          logos and compiled data such as playlists we curate, belongs to
          Serika or its licensors. These Terms don’t give you any right to use
          our names or logos.
        </p>
        <p>
          The Musicy software is open source. Its source code is published
          under the GNU Lesser General Public License, version 2.1, and that
          licence, not these Terms, governs what you may do with the code.
          These Terms govern the hosted Service at music.serika.dev and its
          apps. The <L href="/licenses">Licenses</L> page lists the
          third-party software we use.
        </p>
      </LegalSection>

      <LegalSection {...s("feedback")}>
        <p>
          We welcome ideas and bug reports, by email or on{" "}
          <L href="https://github.com/serika-dev/Musicy/issues">GitHub</L>.
          If you send us feedback, we may use it without owing you anything.
          Reports filed on GitHub are public, so never include passwords, API
          keys or other personal information in them.
        </p>
        <p>
          If you find a security vulnerability, please email <Email />{" "}
          privately instead of opening a public issue, and give us a fair
          chance to fix it before you tell anyone else. Don’t access, change
          or delete other people’s data while testing.
        </p>
      </LegalSection>

      <LegalSection {...s("termination")}>
        <Sub>Leaving</Sub>
        <p>
          You can stop using Musicy at any time. To delete your account,
          follow <L href="/how-to-delete">How to delete your account</L>. If
          you have Premium, cancel the subscription in your Serika Account
          too: deleting your Musicy account doesn’t cancel billing there.
        </p>
        <Sub>When we act</Sub>
        <p>
          We may warn you, remove content, limit features, reset counts,
          remove an artist profile from your control, or suspend or close
          your account if:
        </p>
        <Bullets>
          <li>you break these Terms or any page that forms part of them;</li>
          <li>we must, by law or by order of a court or authority; or</li>
          <li>
            your use creates a risk or legal exposure for Serika, artists or
            other users.
          </li>
        </Bullets>
        <p>
          Where it’s reasonable, we’ll tell you what we did and why, and you
          can reply to <Email /> if you think we got it wrong. We won’t give
          notice where that would help someone cause harm, break the law or
          get around our systems.
        </p>
        <Sub>What happens next</Sub>
        <p>
          When your account is closed, your licence to use the Service ends,
          your downloads stop working, and we delete or anonymise your data as
          described in the <L href="/privacy#retention">Privacy Policy</L>.
          Sections that by their nature should continue (for example on
          content licences already granted to others, disclaimers, liability,
          indemnity and disputes) survive.
        </p>
      </LegalSection>

      <LegalSection {...s("availability")}>
        <p>
          We are always working on Musicy. We may add, change or remove
          features, change quality options, or change how the free tier and
          Premium work. If a change takes away something important that you
          rely on, we’ll try to tell you in advance.
        </p>
        <p>
          We aim to keep Musicy running, but we don’t promise that it will
          always be available, fast or error-free. It may be unavailable
          during maintenance, upgrades, outages at our providers, or for
          reasons outside our control. We may also show a maintenance page
          while we work on it.
        </p>
      </LegalSection>

      <LegalSection {...s("disclaimers")}>
        <p>
          The Service is provided <B>“as is” and “as available”</B>. To the
          fullest extent the law allows, Serika gives no warranties or
          conditions, whether express or implied, including those of
          merchantability, satisfactory quality, fitness for a particular
          purpose, non-infringement, accuracy and uninterrupted or secure
          operation.
        </p>
        <p>
          We don’t control, endorse or take responsibility for content
          provided by artists, labels, podcast publishers, advertisers or
          other users, or for third-party services such as Serika Accounts,
          Google sign-in, web scrobblers or podcast hosts. Your use of those
          services is between you and them.
        </p>
        <Callout title="Your legal rights still apply">
          <p>
            Some countries don’t allow certain warranties to be excluded or
            liability to be limited. Where that’s the case, these Terms limit
            them only as far as the law allows, and nothing in these Terms
            takes away rights you have as a consumer that can’t be waived by
            contract.
          </p>
        </Callout>
      </LegalSection>

      <LegalSection {...s("liability")}>
        <p>To the fullest extent the law allows:</p>
        <Bullets>
          <li>
            Serika is not liable for any indirect, incidental, special,
            consequential, exemplary or punitive damages, or for loss of
            profits, revenue, data, goodwill or opportunity, arising from or
            relating to the Service or these Terms, even if we were told it
            could happen.
          </li>
          <li>
            Serika’s total liability for all claims relating to the Service or
            these Terms is limited to the amount you paid Serika for Premium in
            the 12 months before the event that gave rise to the claim, if
            any.
          </li>
        </Bullets>
        <p>
          These limits apply whatever the legal theory, whether contract, tort
          (including negligence), statute or anything else. They don’t limit
          liability for death or personal injury caused by our negligence, for
          fraud, or for anything else that can’t be limited by law.
        </p>
      </LegalSection>

      <LegalSection {...s("indemnity")}>
        <p>
          If someone brings a claim against Serika because of your content,
          your uploads, your use of the API or embeds, or your breach of these
          Terms or of someone else’s rights, you agree to defend and
          indemnify Serika against that claim and the losses, damages and
          reasonable costs (including legal fees) that result, to the extent
          the law allows. We’ll tell you about the claim, let you control the
          defence where that’s reasonable, and cooperate with you at your
          expense. This section doesn’t apply to consumers where the law
          doesn’t allow it.
        </p>
      </LegalSection>

      <LegalSection {...s("disputes")}>
        <p>
          Most problems can be solved quickly. If you have a complaint or a
          dispute with us, please email <Email /> first, describe the problem
          and what you’d like us to do, and give us a chance to put it right.
          We’ll do the same before bringing any claim against you.
        </p>
        <p>
          If we can’t resolve it informally, either of us may take the dispute
          to the courts that have jurisdiction under the law that applies to
          you. If you are a consumer, you keep the protection of the mandatory
          laws of the country where you live and can bring proceedings in its
          courts.
        </p>
      </LegalSection>

      <LegalSection {...s("changes")}>
        <p>
          We may update these Terms as Musicy changes or as the law requires.
          When we do, we’ll change the “last updated” date at the top. If a
          change is significant, we’ll also tell you in the app or by email
          before it takes effect, unless it has to happen straight away for
          legal or security reasons.
        </p>
        <p>
          If you keep using Musicy after a change takes effect, you accept the
          new Terms. If you don’t agree, stop using the Service and delete
          your account.
        </p>
      </LegalSection>

      <LegalSection {...s("general")}>
        <Bullets>
          <li>
            <B>Whole agreement.</B> These Terms, with the pages listed in{" "}
            <L href="#about">section 1</L>, are the whole agreement between
            you and Serika about the Service. A separate written agreement
            (for example with a label or distributor) wins where it says so.
          </li>
          <li>
            <B>Severability.</B> If a court finds part of these Terms
            unenforceable, that part is changed as little as needed to make it
            enforceable, and the rest stays in force.
          </li>
          <li>
            <B>No waiver.</B> If we don’t enforce a term straight away, we can
            still enforce it later.
          </li>
          <li>
            <B>Assignment.</B> You may not transfer your rights under these
            Terms. We may transfer ours, for example as part of a
            reorganisation or sale of the Service, and we’ll tell you if we
            do.
          </li>
          <li>
            <B>Events outside our control.</B> We aren’t responsible for
            delays or failures caused by things we can’t reasonably control,
            such as outages at our hosting or storage providers, network
            failures, or natural disasters.
          </li>
          <li>
            <B>Notices.</B> We’ll send notices to the email address on your
            account or show them in the app. Send yours to <Email />.
          </li>
          <li>
            <B>Language.</B> These Terms are written in English. If we provide
            a translation and they differ, the English version applies.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("contact")}>
        <p>
          Questions about these Terms? Email <Email /> or use the{" "}
          <L href="/contact">contact page</L>. For copyright notices, follow the
          steps on the <L href="/copyright">Copyright &amp; DMCA</L> page so we
          get everything we need the first time.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
