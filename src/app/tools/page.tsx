import { TOOLS_QUESTIONS, ToolLinks } from "@/components/tools/tool-index";
import {
  ToolActions,
  ToolHeading,
  ToolPage,
  ToolQuestions,
  ToolText,
} from "@/components/tools/tool-page";
import { metadataFor } from "@/content/page-data";
import { tools } from "@/content/tool-pages";

export const metadata = metadataFor(tools);

export default function ToolsPage() {
  return (
    <ToolPage
      page={tools}
      title="Free audio tools"
      lead="Small tools that each do one job. They run in your browser, so your files never leave your computer."
      after={
        <>
          <ToolQuestions questions={TOOLS_QUESTIONS} />
          <ToolHeading>Make a medley</ToolHeading>
          <ToolText>
            To pick a part of each song, cut every part on the bar and crossfade them into one
            track, use the studio.
          </ToolText>
          <ToolActions allTools={false} />
        </>
      }
    >
      <ToolLinks />
    </ToolPage>
  );
}
