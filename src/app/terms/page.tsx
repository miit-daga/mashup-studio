import { BackHome, DocHeading, DocLink, DocPage, DocText } from "@/components/site/doc-page";
import { SiteShell } from "@/components/site/site-shell";
import { terms } from "@/content/doc-pages";
import { metadataFor } from "@/content/page-data";

export const metadata = metadataFor(terms);

export default function TermsPage() {
  return (
    <SiteShell>
      <DocPage title="Terms">
        <DocText>
          Mashup Studio is free to use and is provided as it is, without any warranty. Its source
          code can be read on{" "}
          <DocLink href="https://github.com/miit-daga/mashup-studio">GitHub</DocLink>, but it is not
          open source: copyright © 2026 Miit Daga, all rights reserved. You may install and run the
          helper to use it with this site; copying or reusing the code needs written permission.
        </DocText>
        <DocHeading>The songs you use</DocHeading>
        <DocText>
          Songs keep their copyright when they go into a medley. You are responsible for having the
          right to use the songs you add, for following YouTube’s terms when you use the helper, and
          for the rules of any platform where you post a medley.
        </DocText>
        <DocHeading>Your medleys</DocHeading>
        <DocText>
          Files the studio exports are created on your computer and are yours to keep, within the
          rights of the songs they contain.
        </DocText>
        <BackHome />
      </DocPage>
    </SiteShell>
  );
}
