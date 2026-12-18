import type { Metadata } from "next";
import {
  B,
  Bullets,
  Email,
  L,
  LegalPage,
  LegalSection,
  Steps,
  Sub,
  section,
} from "@/components/legal/legal-page";

export const metadata: Metadata = {
  title: "Acceptable Use Policy — Serika",
  description:
    "The rules for listeners, artists and developers on Serika Music (Musicy): rights, fake streams, scraping, impersonation, harmful content, platform abuse, and how we enforce them.",
  alternates: { canonical: "/acceptable-use" },
};

const TOC = [
  { id: "why", title: "Why these rules exist" },
  { id: "rights", title: "Respect other people’s rights" },
  { id: "streams", title: "No fake streams or engagement" },
  { id: "access", title: "No ripping, scraping or bypassing" },
  { id: "impersonation", title: "Be who you say you are" },
  { id: "content", title: "Names, images and text" },
  { id: "artists", title: "Rules for artists" },
  { id: "developers", title: "Rules for developers" },
  { id: "security", title: "Don’t attack the Service" },
  { id: "reporting", title: "Reporting a problem" },
  { id: "enforcement", title: "How we enforce" },
  { id: "appeals", title: "Appeals" },
] as const;

const s = (id: (typeof TOC)[number]["id"]) => section(TOC, id);

export default function AcceptableUsePage() {
  return (
    <LegalPage
      title="Acceptable Use"
      current="/acceptable-use"
      toc={TOC}
      lead={
        <p>
          The rules for everyone on Serika Music: listeners, artists, labels
          and developers. They are part of our{" "}
          <L href="/terms">Terms of Service</L>.
        </p>
      }
      summary={
        <ul>
          <li>Only share what you have the right to share.</li>
          <li>
            Plays, listeners, followers and likes must come from real people
            listening because they want to.
          </li>
          <li>
            Don’t rip, scrape or mirror the catalogue, or get around ads and
            limits.
          </li>
          <li>Don’t pretend to be someone you’re not.</li>
          <li>
            Keep names, images and descriptions free of hate, harassment,
            sexual content involving minors, and illegal material.
          </li>
        </ul>
      }
    >
      <LegalSection {...s("why")}>
        <p>
          Musicy works because listeners trust that what they hear is
          legitimate and that the numbers they see are real, and because
          artists trust that their work is protected. These rules protect
          that. They apply to everything you do on music.serika.dev, in the
          apps, through embeds and through the API.
        </p>
        <p>
          The examples below aren’t a complete list. If something is clearly
          against the spirit of these rules, it isn’t allowed, even if it
          isn’t named here.
        </p>
      </LegalSection>

      <LegalSection {...s("rights")}>
        <p>Don’t upload, post or share anything you don’t have the right to, including:</p>
        <Bullets>
          <li>
            recordings, remixes, covers, samples, interpolations or
            compositions you don’t own or haven’t cleared;
          </li>
          <li>
            cover art, photos or logos taken from elsewhere without permission,
            including as playlist covers, profile photos and banners;
          </li>
          <li>
            lyrics you don’t have the right to publish, if you are an artist
            adding them; or
          </li>
          <li>
            someone else’s private information, such as their address, phone
            number or private messages.
          </li>
        </Bullets>
        <p>
          Rights holders can report infringement through our{" "}
          <L href="/copyright">Copyright &amp; DMCA</L> process. Accounts that
          infringe repeatedly are closed.
        </p>
      </LegalSection>

      <LegalSection {...s("streams")}>
        <p>
          Plays, listener counts, followers, likes and saves feed artists’
          figures in Artist Studio, public play counts, mixes and
          recommendations. Faking them misleads everyone. Don’t:
        </p>
        <Bullets>
          <li>
            use bots, scripts, emulators, browser automation or the API to
            generate plays, follows, likes or saves;
          </li>
          <li>
            leave tracks looping on muted devices, or run many devices or
            accounts at once, to inflate plays;
          </li>
          <li>
            buy, sell or trade plays, followers or playlist placements, or
            take part in “stream for stream” schemes;
          </li>
          <li>
            send fake scrobble events, or fake ad impressions or clicks; or
          </li>
          <li>
            create accounts in bulk, or use other people’s accounts, to do any
            of the above.
          </li>
        </Bullets>
        <p>
          Artists are responsible for promotion done on their behalf. If a
          promoter you paid uses fake streams, your releases can be affected.
          We may remove plays and other figures we believe are not genuine.
        </p>
      </LegalSection>

      <LegalSection {...s("access")}>
        <p>Don’t:</p>
        <Bullets>
          <li>
            record, rip, capture or download audio, artwork or lyrics except
            through the downloads feature in the apps;
          </li>
          <li>
            scrape, crawl, mirror or bulk-download the catalogue, metadata,
            lyrics or user profiles, by any means including the API;
          </li>
          <li>
            use content from Musicy to train or evaluate machine-learning or
            AI models;
          </li>
          <li>
            get around access controls, private playlists, hidden releases,
            quality limits or ads, for example with modified
            apps, ad-blocking scripts aimed at Musicy’s audio ads, or direct
            links to storage;
          </li>
          <li>share your account, sign-in or API keys with other people; or</li>
          <li>
            resell access to Musicy or play it in public or commercial places
            without the necessary licences.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("impersonation")}>
        <Bullets>
          <li>
            Don’t pretend to be an artist, label, distributor, journalist,
            Serika staff member or anyone else, in your name, photo, bio,
            playlists or messages.
          </li>
          <li>
            Don’t apply to run, or claim, an artist profile that isn’t yours
            or that you aren’t authorised to manage.
          </li>
          <li>
            Don’t upload music under another artist’s name, or tag tracks with
            artists who didn’t take part, to ride on their popularity.
          </li>
          <li>
            Parody and fan accounts must say so clearly in their name and bio.
          </li>
          <li>
            Don’t use usernames to squat on artist or brand names, or to sell
            them.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("content")}>
        <p>
          The text and images you add are seen by others: usernames and
          display names, profile photos and banners, playlist names,
          descriptions and covers, and artist bios and images. Don’t use them
          for:
        </p>
        <Bullets>
          <li>
            <B>Child sexual abuse material</B>, or any content that sexualises
            minors. We remove it, close the account and report it to the
            relevant authorities.
          </li>
          <li>
            <B>Hate</B>: attacks on people because of their race, ethnicity,
            national origin, religion, caste, sexual orientation, sex, gender
            identity, disability or serious illness.
          </li>
          <li>
            <B>Harassment</B>: targeting, threatening, doxxing or bullying
            anyone, including artists and other listeners.
          </li>
          <li>
            <B>Violence</B>: threats, incitement or glorification of violence
            or terrorism, and graphic violent imagery.
          </li>
          <li>
            <B>Sexual content</B>: pornographic or sexually explicit images.
          </li>
          <li>
            <B>Self-harm</B>: content that encourages suicide, self-harm or
            eating disorders.
          </li>
          <li>
            <B>Illegal activity</B>: selling drugs, weapons, counterfeit goods
            or stolen accounts, or anything else that’s illegal where you or
            we are.
          </li>
          <li>
            <B>Spam and scams</B>: advertising, links to malware or phishing,
            or misleading schemes, including in playlist names and
            descriptions.
          </li>
        </Bullets>
        <p>
          Music is art, and songs deal with difficult subjects. These rules
          are about the names, images and text people add around the music.
          Music itself is covered by the rules for artists below and by the
          law.
        </p>
      </LegalSection>

      <LegalSection {...s("artists")}>
        <p>
          In addition to the <L href="/artist-terms">Artist Terms</L>, artists
          and labels must not:
        </p>
        <Bullets>
          <li>
            upload anything they don’t own or control the rights to, including
            uncleared samples;
          </li>
          <li>
            upload the same recording again as a duplicate, or as a slightly
            changed version (sped up, slowed down, pitched, with noise added),
            to fill the catalogue or game recommendations;
          </li>
          <li>
            upload content made mainly to farm plays, such as silence, white
            noise loops or very short tracks with no artistic purpose;
          </li>
          <li>
            use misleading titles, artist names, credits, genres or cover art,
            for example naming a track after a popular song it isn’t;
          </li>
          <li>
            put audio, artwork or lyrics on Musicy that are illegal, or that
            promote violence against people; or
          </li>
          <li>
            put personal information about other people in bios, links or
            artwork.
          </li>
        </Bullets>
        <p>
          Recordings created with AI tools are allowed only where you have
          the rights to everything that went into them and they don’t imitate
          a real artist’s voice or identity without their permission. Say so
          in the credits or bio if a release is substantially AI-generated.
        </p>
      </LegalSection>

      <LegalSection {...s("developers")}>
        <p>
          Using the API, embeds or oEmbed means following the{" "}
          <L href="/terms#developers">developer terms</L> and the{" "}
          <L href="/developers/docs">docs</L>. In particular, don’t:
        </p>
        <Bullets>
          <li>
            collect other people’s Musicy passwords, or ask users to paste API
            keys into a service you run;
          </li>
          <li>re-host audio, or build a competing streaming service;</li>
          <li>change, hide or strip the embedded player, its attribution or its ads;</li>
          <li>
            send so many requests that the Service slows down for others; or
          </li>
          <li>misrepresent your app as made or endorsed by Serika.</li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("security")}>
        <p>Don’t:</p>
        <Bullets>
          <li>
            access, or try to access, accounts, data, admin tools, internal
            endpoints or storage you aren’t authorised to use;
          </li>
          <li>
            probe, scan or test the Service for vulnerabilities in a way that
            harms it or other users. Report what you find to <Email />{" "}
            instead;
          </li>
          <li>
            overload the Service, for example with denial-of-service attacks
            or uploads designed to break processing;
          </li>
          <li>upload malware or files designed to exploit anyone; or</li>
          <li>
            interfere with other people’s use of the Service, including their
            playback on linked devices.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("reporting")}>
        <p>
          If you see something that breaks these rules, email <Email /> with:
        </p>
        <Steps>
          <li>
            the link to the track, album, artist, playlist or profile;
          </li>
          <li>what is wrong, and which rule you think it breaks; and</li>
          <li>anything else that helps us check, such as screenshots.</li>
        </Steps>
        <p>
          For copyright, please use the{" "}
          <L href="/copyright">Copyright &amp; DMCA</L> process instead, which
          has specific requirements. If someone is in immediate danger,
          contact your local emergency services first.
        </p>
      </LegalSection>

      <LegalSection {...s("enforcement")}>
        <p>
          We look at each case and act in proportion to it, taking into
          account how serious it is, whether it was deliberate, and the
          account’s history. We may:
        </p>
        <Bullets>
          <li>ask you to change something;</li>
          <li>
            change or remove a name, image, description, playlist or release,
            or make it private;
          </li>
          <li>remove plays, followers or other figures that aren’t genuine;</li>
          <li>revoke API keys or limit features;</li>
          <li>take an artist profile out of your control; or</li>
          <li>suspend or close your account.</li>
        </Bullets>
        <p>
          Some things, such as content that sexually exploits children,
          serious threats or deliberate large-scale fraud, lead to immediate
          closure without a warning. Where it is reasonable and safe, we’ll
          tell you what we did and why.
        </p>
      </LegalSection>

      <LegalSection {...s("appeals")}>
        <Sub>Think we got it wrong?</Sub>
        <p>
          Reply to our message, or email <Email /> from the address on your
          account, explaining why. Someone who wasn’t involved in the
          original decision will look at it where possible. For copyright
          removals, use a <L href="/copyright#counter-notice">counter-notice</L>{" "}
          instead.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
