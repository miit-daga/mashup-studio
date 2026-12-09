import { BackHome, DocHeading, DocPage, DocText } from "@/components/site/doc-page";
import { SiteShell } from "@/components/site/site-shell";
import { privacy } from "@/content/doc-pages";
import { metadataFor } from "@/content/page-data";

export const metadata = metadataFor(privacy);

export default function PrivacyPage() {
  return (
    <SiteShell>
      <DocPage title="Privacy">
        <DocText>Mashup Studio has no accounts and no cookies.</DocText>
        <DocHeading>Your songs</DocHeading>
        <DocText>
          Audio files you add are read, analyzed, mixed and exported inside your browser. They are
          never uploaded. A copy of each file and your song list are kept in this browser’s storage
          so a reload doesn’t ask for them again; Start over in the studio removes them, and so does
          clearing this site’s data in your browser.
        </DocText>
        <DocHeading>YouTube links</DocHeading>
        <DocText>
          YouTube links are handled by the helper you install on your own computer. It downloads the
          song’s audio from YouTube and hands it to this page; the song never passes through our
          servers. The helper keeps its downloads in a cache folder in your home directory.
        </DocText>
        <DocHeading>Hosting</DocHeading>
        <DocText>
          The website itself is served by Vercel, which keeps standard server logs of page requests.
        </DocText>
        <DocHeading>Visit counts and page speed</DocHeading>
        <DocText>
          We use Vercel Web Analytics and Speed Insights to count page views, see which pages people
          visit and where they come from, and measure how fast pages load. They set no cookies and
          store nothing in your browser. Visitors are told apart only by a hash that changes every
          day, so no one can be followed across days or sites. Nothing about your songs or your mix
          is sent.
        </DocText>
        <BackHome />
      </DocPage>
    </SiteShell>
  );
}
