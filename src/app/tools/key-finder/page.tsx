import { AnalyzeTool } from "@/components/tools/analyze-tool";
import { KEY_COPY } from "@/components/tools/tool-copy";
import { SingleToolPage } from "@/components/tools/tool-page";
import { metadataFor } from "@/content/page-data";
import { keyFinder } from "@/content/tool-pages";

export const metadata = metadataFor(keyFinder);

export default function KeyFinderPage() {
  return (
    <SingleToolPage page={keyFinder} copy={KEY_COPY}>
      <AnalyzeTool kind="key" />
    </SingleToolPage>
  );
}
