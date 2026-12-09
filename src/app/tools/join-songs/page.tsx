import { Joiner } from "@/components/tools/joiner";
import { JOIN_COPY } from "@/components/tools/tool-copy";
import { SingleToolPage } from "@/components/tools/tool-page";
import { metadataFor } from "@/content/page-data";
import { joinSongs } from "@/content/tool-pages";

export const metadata = metadataFor(joinSongs);

export default function JoinSongsPage() {
  return (
    <SingleToolPage page={joinSongs} copy={JOIN_COPY}>
      <Joiner />
    </SingleToolPage>
  );
}
