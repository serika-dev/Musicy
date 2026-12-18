import type { Metadata } from "next";
import {
  B,
  Bullets,
  Callout,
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
  title: "Copyright & DMCA — Serika",
  description:
    "How to report copyright infringement on Serika Music (Musicy), what a DMCA takedown notice must include, how counter-notices work, and our repeat-infringer policy.",
  alternates: { canonical: "/copyright" },
};

const TOC = [
  { id: "overview", title: "Overview" },
  { id: "before", title: "Before you send a notice" },
  { id: "notice", title: "What a notice must include" },
  { id: "where", title: "Where to send it" },
  { id: "after-notice", title: "What happens next" },
  { id: "counter-notice", title: "Counter-notices" },
  { id: "after-counter", title: "After a counter-notice" },
  { id: "repeat-infringers", title: "Repeat infringers" },
  { id: "misrepresentation", title: "False claims" },
  { id: "podcasts", title: "Podcasts" },
  { id: "outside-us", title: "Rights holders outside the US" },
  { id: "other", title: "Trademarks and other complaints" },
] as const;

const s = (id: (typeof TOC)[number]["id"]) => section(TOC, id);

const NOTICE_SUBJECT = "DMCA notice";
const COUNTER_SUBJECT = "DMCA counter-notice";

export default function CopyrightPage() {
  return (
    <LegalPage
      title="Copyright & DMCA"
      current="/copyright"
      toc={TOC}
      lead={
        <p>
          How to tell us that something on Serika Music infringes your
          copyright, how to respond if your content was removed, and what we
          do about people who infringe repeatedly.
        </p>
      }
      summary={
        <ul>
          <li>
            Email a notice to {SUPPORT_EMAIL} with “{NOTICE_SUBJECT}” in the
            subject, including the six things listed in{" "}
            <a href="#notice" className="underline underline-offset-4">
              section 3
            </a>
            .
          </li>
          <li>
            We remove or disable the content quickly and tell the person who
            posted it.
          </li>
          <li>
            If your content was removed by mistake, you can send a
            counter-notice. Unless the claimant tells us they have gone to
            court, the content can come back in 10 to 14 business days.
          </li>
          <li>Accounts that infringe repeatedly are closed.</li>
          <li>
            Knowingly false notices or counter-notices can make you liable for
            damages.
          </li>
        </ul>
      }
    >
      <LegalSection {...s("overview")}>
        <p>
          Serika respects the work of artists, songwriters, labels,
          publishers and podcasters, and expects everyone who uses Serika
          Music (Musicy) to do the same. Music on Musicy is uploaded by
          approved artists and their representatives, delivered by labels
          and distributors, or added by our team. Listeners can add their own
          images and playlist text.
        </p>
        <p>
          We respond to notices of alleged copyright infringement that comply
          with the United States Digital Millennium Copyright Act (“DMCA”),
          17 U.S.C. § 512, and to equivalent notices under other laws. This
          page applies to everything on music.serika.dev, the Musicy apps,
          embeds and the API, including:
        </p>
        <Bullets>
          <li>tracks, albums, cover art and lyrics;</li>
          <li>artist names, bios, photos and banners;</li>
          <li>
            playlist names, descriptions and covers, and profile photos and
            banners; and
          </li>
          <li>podcast listings and artwork (see section 10 for episodes).</li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("before")}>
        <Bullets>
          <li>
            <B>Is it really yours?</B> Only the copyright owner, or someone
            authorised to act for them, can send a notice.
          </li>
          <li>
            <B>Is it an artist you represent?</B> If you are the artist and
            just want to manage your own releases, you may not need a notice
            at all. Apply to run your artist profile at{" "}
            <L href="/join-artist">Join as an artist</L>, or claim the
            existing one, and you can hide releases yourself in Artist
            Studio.
          </li>
          <li>
            <B>Is it a wrong credit or a metadata mistake?</B> Email us
            normally at <Email /> and we’ll fix it. You don’t need a legal
            notice.
          </li>
          <li>
            <B>Could it be fair use or licensed?</B> Please consider whether
            the use might be authorised, licensed or allowed by law before
            sending a notice.
          </li>
          <li>
            <B>Are you a label or distributor managing a catalogue?</B> See{" "}
            <L href="/distributors">For Distributors</L>. Partners who deliver
            content can ask us to take down or update releases directly.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("notice")}>
        <p>
          Under 17 U.S.C. § 512(c)(3), a notice must be in writing and
          include all of the following. Notices missing any of them may not
          be valid, and we may ask you to complete them before acting.
        </p>
        <Steps>
          <li>
            <B>Your signature.</B> A physical or electronic signature of the
            copyright owner or of a person authorised to act on their behalf.
            Typing your full legal name at the end of the email is enough.
          </li>
          <li>
            <B>The copyrighted work.</B> Identification of the work you claim
            is infringed, for example the song title, the artist, the release
            and, if you have them, the ISRC or a link to an authorised copy.
            If one notice covers several works, list each one.
          </li>
          <li>
            <B>The infringing material and where it is.</B> Identification of
            the material you want removed, with enough information for us to
            find it. The best way is the full Musicy link to each item, such
            as <B>music.serika.dev/tracks/…</B>, <B>/albums/…</B>,{" "}
            <B>/artists/…</B>, <B>/playlists/…</B> or <B>/profile/…</B>,
            plus a note of what on that page is infringing (the audio, the
            cover art, the bio, a photo).
          </li>
          <li>
            <B>How to reach you.</B> Your name, postal address, telephone
            number and email address.
          </li>
          <li>
            <B>Good-faith statement.</B> A statement that you have a good
            faith belief that use of the material in the manner complained of
            is not authorised by the copyright owner, its agent or the law.
          </li>
          <li>
            <B>Accuracy and authority statement.</B> A statement that the
            information in the notice is accurate and, under penalty of
            perjury, that you are the copyright owner or authorised to act on
            the owner’s behalf.
          </li>
        </Steps>
        <Callout title="You can copy this into your email">
          <p>
            “I have a good faith belief that use of the material described
            above in the manner complained of is not authorized by the
            copyright owner, its agent, or the law. The information in this
            notice is accurate, and under penalty of perjury, I am the owner,
            or authorized to act on behalf of the owner, of an exclusive right
            that is allegedly infringed.”
          </p>
        </Callout>
        <p>
          If you’re acting for someone else, such as a label, publisher,
          collecting society or anti-piracy service, please say who the
          rights owner is and how you are connected to them.
        </p>
      </LegalSection>

      <LegalSection {...s("where")}>
        <div className="grid gap-4 sm:grid-cols-2">
          <InfoCard label="By email (fastest)">
            <p>
              <Email />
            </p>
            <p className="text-muted-foreground">
              Subject: “{NOTICE_SUBJECT}”, or “{COUNTER_SUBJECT}” for a
              counter-notice.
            </p>
          </InfoCard>
          <InfoCard label="Language and format">
            <p>
              Plain text in the body of the email is best. If you attach a PDF,
              please also include the links in the email body.
            </p>
          </InfoCard>
        </div>
        <p>
          Please send one notice per rights owner. You can include many
          links in it. Notices sent through GitHub issues, social media or
          the community chat aren’t valid and may expose your details
          publicly.
        </p>
      </LegalSection>

      <LegalSection {...s("after-notice")}>
        <Steps>
          <li>
            <B>We check the notice</B> for the required elements. If anything
            is missing, we’ll ask you for it.
          </li>
          <li>
            <B>We act quickly.</B> We remove or disable access to the
            material. For a track or album that usually means taking it off
            Musicy; for an image or text it means removing or replacing it.
            Downloads of removed tracks stop playing.
          </li>
          <li>
            <B>We tell the person who posted it</B>, the artist account or
            partner who uploaded it, or the account owner, that it was removed
            because of a copyright notice. We may give them a copy of the
            notice, including your name and the details of the claim, so
            they can respond. Tell us if you need your personal contact
            details left out; we’ll pass on what the law requires.
          </li>
          <li>
            <B>We record a strike</B> against that account under our{" "}
            <L href="#repeat-infringers">repeat-infringer policy</L>.
          </li>
          <li>
            <B>We confirm to you</B> what we did.
          </li>
        </Steps>
      </LegalSection>

      <LegalSection {...s("counter-notice")}>
        <p>
          If your content was removed because of a copyright notice and you
          believe that was a mistake or a misidentification, for example
          because you own the rights, you have a licence, or the use is
          allowed by law, you can send a counter-notice under 17 U.S.C. §
          512(g)(3). It must include:
        </p>
        <Steps>
          <li>
            <B>Your signature</B>, physical or electronic (your full legal
            name typed at the end is fine).
          </li>
          <li>
            <B>What was removed and where it was</B>: the Musicy link or a
            clear description of the material, and where it appeared before
            it was removed.
          </li>
          <li>
            <B>A statement under penalty of perjury</B> that you have a good
            faith belief the material was removed or disabled as a result of
            mistake or misidentification of the material.
          </li>
          <li>
            <B>Your details and consent to jurisdiction</B>: your name,
            address and telephone number, and a statement that you consent to
            the jurisdiction of the Federal District Court for the judicial
            district in which your address is located (or, if your address is
            outside the United States, any judicial district in which Serika
            may be found), and that you will accept service of process from
            the person who provided the original notice or their agent.
          </li>
        </Steps>
        <p>
          Send it to <Email /> with “{COUNTER_SUBJECT}” in the subject line,
          from the email address on the affected account if you can.
        </p>
        <Callout tone="warning" title="Your details will be shared">
          <p>
            By law we forward your counter-notice, including your name,
            address and other details, to the person who sent the original
            notice. Only send one if you are prepared for that and believe
            the removal was wrong.
          </p>
        </Callout>
      </LegalSection>

      <LegalSection {...s("after-counter")}>
        <p>
          When we receive a complete counter-notice, we forward a copy to the
          person who sent the original notice and tell them that we will
          restore the material in 10 business days. We restore it, or stop
          disabling it, no less than 10 and no more than 14 business days
          after we receive the counter-notice, unless the original sender
          first tells us they have filed a court action seeking to stop the
          alleged infringement on Musicy.
        </p>
        <p>
          A restored item doesn’t count as a strike for the repeat-infringer
          policy. We’re not a judge of who is right. If the two of you
          disagree, the courts will decide.
        </p>
      </LegalSection>

      <LegalSection {...s("repeat-infringers")}>
        <p>
          We terminate, in appropriate circumstances, the accounts of users
          who are repeat infringers. In practice:
        </p>
        <Bullets>
          <li>
            Each valid notice that leads to removal is a <B>strike</B> against
            the account that posted or uploaded the material. A notice that
            covers several items posted at the same time usually counts as
            one strike.
          </li>
          <li>
            Strikes are removed if a counter-notice restores the material or
            the notice is withdrawn.
          </li>
          <li>
            Accounts with <B>three strikes</B> are closed. For artist
            accounts, that includes losing control of the artist profiles they
            run in Artist Studio.
          </li>
          <li>
            We may close an account, or remove artist access, sooner, for
            example after a single serious case such as uploading a whole
            album that is plainly someone else’s, or when an account was
            obviously created to infringe.
          </li>
          <li>
            People whose accounts are closed under this policy may not create
            new ones.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("misrepresentation")}>
        <p>
          Under 17 U.S.C. § 512(f), anyone who knowingly and materially
          misrepresents that material is infringing, or that it was removed by
          mistake or misidentification, may be liable for damages, including
          costs and legal fees, incurred by the alleged infringer, by the
          copyright owner or its licensee, or by Serika. Laws outside the US
          have similar rules.
        </p>
        <p>
          We may ignore notices that are clearly abusive, for example notices
          sent to silence criticism, to target a competitor, or by someone
          who isn’t the rights owner, and we may close the accounts of people
          who send them.
        </p>
      </LegalSection>

      <LegalSection {...s("podcasts")}>
        <p>
          Podcasts on Musicy come from their publishers’ public RSS feeds.{" "}
          <B>Episode audio isn’t hosted by Musicy</B>: it is streamed straight
          from the publisher’s host. We store the show’s title, description,
          episode list and a copy of its artwork.
        </p>
        <Bullets>
          <li>
            If an episode infringes your rights, the most effective step is
            to contact the podcast’s publisher or hosting company, since they
            control the audio file everywhere it is published.
          </li>
          <li>
            You can also send us a notice as described above. We’ll remove the
            episode, or the whole show, from Musicy.
          </li>
          <li>
            If you publish a podcast and don’t want it on Musicy at all, email{" "}
            <Email /> from an address connected to the feed and we’ll remove
            it.
          </li>
        </Bullets>
      </LegalSection>

      <LegalSection {...s("outside-us")}>
        <p>
          You don’t need to be in the United States, or rely on US law, to
          report infringement. We accept notices under the laws of other
          countries, such as the EU Digital Services Act and copyright
          directives or the UK’s notice-and-takedown rules, if they give us
          the same information listed in{" "}
          <L href="#notice">What a notice must include</L>: who you are, what
          work is affected, where the material is on Musicy, why you believe
          it infringes, and a statement that the notice is accurate and that
          you are authorised.
        </p>
        <p>
          You may write in any language, but English helps us act faster. If
          your notice relies on a law that requires a particular response, say
          which one.
        </p>
      </LegalSection>

      <LegalSection {...s("other")}>
        <p>
          For trademark complaints, impersonation of an artist or label,
          disputes about who should run an artist profile, wrong credits, or
          other content that breaks the{" "}
          <L href="/acceptable-use">Acceptable Use Policy</L>, email <Email />{" "}
          with the links and an explanation. These aren’t handled under the
          DMCA, so you don’t need the formal statements above, but please
          include enough detail for us to check your claim.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
