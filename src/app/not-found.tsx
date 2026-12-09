import type { Metadata } from "next";
import { ButtonLink } from "@/components/glass/button-link";
import { DocPage, DocText } from "@/components/site/doc-page";
import { SiteShell } from "@/components/site/site-shell";

export const metadata: Metadata = {
  title: { absolute: "Page not found · Mashup Studio" },
  description: "This page does not exist.",
  robots: { index: false },
};

export default function NotFound() {
  return (
    <SiteShell>
      <DocPage title="This page does not exist">
        <DocText>The link may be old, or the address may have a typo.</DocText>
        <div className="mt-4 flex flex-wrap gap-3">
          <ButtonLink href="/" variant="primary">
            Go to the home page
          </ButtonLink>
          <ButtonLink href="/studio/">Open the studio</ButtonLink>
        </div>
      </DocPage>
    </SiteShell>
  );
}
