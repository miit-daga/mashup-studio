import {
  BackHome,
  Code,
  CodeBlock,
  DocHeading,
  DocLink,
  DocPage,
  DocText,
} from "@/components/site/doc-page";
import { SiteShell } from "@/components/site/site-shell";
import { helper } from "@/content/doc-pages";
import { metadataFor } from "@/content/page-data";

export const metadata = metadataFor(helper);

const WINDOWS_INSTALL = `uv tool install --python 3.12 git+https://github.com/miit-daga/mashup-studio
mashup-helper`;

export default function HelperPage() {
  return (
    <SiteShell>
      <DocPage title="Use YouTube links">
        <DocText>
          Websites aren’t allowed to download YouTube audio, so the studio asks a small helper on
          your own computer to do it. The helper only answers this site and pages on your computer,
          and nothing it downloads leaves your machine.
        </DocText>
        <DocHeading>macOS and Linux</DocHeading>
        <DocText>Open Terminal and run:</DocText>
        <CodeBlock label="Install command">
          curl -fsSL https://mashup.miitdaga.in/install.sh | sh
        </CodeBlock>
        <DocText>Then start the helper and keep that window open while you use the studio:</DocText>
        <CodeBlock label="Start command">mashup-helper</CodeBlock>
        <DocText>
          The script installs ffmpeg, a JavaScript runtime and <Code>uv</Code> if they are missing,
          then the helper itself. Run it again any time to update.
        </DocText>
        <DocHeading>Windows</DocHeading>
        <DocText>
          Install{" "}
          <DocLink href="https://docs.astral.sh/uv/getting-started/installation/">uv</DocLink>,{" "}
          <DocLink href="https://ffmpeg.org/download.html">ffmpeg</DocLink> and{" "}
          <DocLink href="https://deno.com/">Deno</DocLink>, then in PowerShell run:
        </DocText>
        <CodeBlock label="Windows install commands">{WINDOWS_INSTALL}</CodeBlock>
        <DocHeading>Check it works</DocHeading>
        <DocText>
          With the helper running, open the <DocLink href="/studio/">studio</DocLink>. The YouTube
          link box on each song becomes active. If your browser asks whether this site may access
          devices on your local network, allow it: that is how the page reaches the helper.
        </DocText>
        <BackHome />
      </DocPage>
    </SiteShell>
  );
}
