import { Cutter } from "@/components/tools/cutter";
import { CUT_COPY } from "@/components/tools/tool-copy";
import { SingleToolPage } from "@/components/tools/tool-page";
import { metadataFor } from "@/content/page-data";
import { audioCutter } from "@/content/tool-pages";

export const metadata = metadataFor(audioCutter);

export default function AudioCutterPage() {
  return (
    <SingleToolPage page={audioCutter} copy={CUT_COPY}>
      <Cutter />
    </SingleToolPage>
  );
}
