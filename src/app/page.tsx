import { Benefits, Statement } from "@/components/landing/benefits";
import { Closing } from "@/components/landing/closing";
import { Credits } from "@/components/landing/credits";
import { ExampleStage } from "@/components/landing/example-stage";
import { Faq } from "@/components/landing/faq";
import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { Transitions } from "@/components/landing/transitions";
import { JsonLd } from "@/components/site/json-ld";
import { SiteShell } from "@/components/site/site-shell";
import { home } from "@/content/app-pages";
import { metadataFor } from "@/content/page-data";

export const metadata = metadataFor(home);

export default function HomePage() {
  return (
    <SiteShell>
      <JsonLd blocks={home.jsonLd} />
      <main id="main">
        <Hero />
        <ExampleStage />
        <Credits />
        <Statement />
        <Benefits />
        <HowItWorks />
        <Transitions />
        <Faq />
        <Closing />
      </main>
    </SiteShell>
  );
}
