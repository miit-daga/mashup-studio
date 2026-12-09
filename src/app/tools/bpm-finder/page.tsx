import { AnalyzeTool } from "@/components/tools/analyze-tool";
import { BPM_COPY } from "@/components/tools/tool-copy";
import { SingleToolPage } from "@/components/tools/tool-page";
import { metadataFor } from "@/content/page-data";
import { bpmFinder } from "@/content/tool-pages";

export const metadata = metadataFor(bpmFinder);

export default function BpmFinderPage() {
  return (
    <SingleToolPage page={bpmFinder} copy={BPM_COPY}>
      <AnalyzeTool kind="bpm" />
    </SingleToolPage>
  );
}
