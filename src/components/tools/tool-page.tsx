import type { ReactNode } from "react";
import { ButtonLink } from "@/components/glass/button-link";
import { FaqList, type Question } from "@/components/landing/faq-list";
import { JsonLd } from "@/components/site/json-ld";
import { SiteShell } from "@/components/site/site-shell";
import type { PageData } from "@/content/page-data";
import type { ToolCopy } from "./tool-copy";

export interface ToolPageProps {
  readonly page: PageData;
  readonly title: string;
  readonly lead: string;
  readonly children: ReactNode;
  /** Explanations, questions and the way on to the studio, below the tool. */
  readonly after: ReactNode;
}

/** A single tool's page: its words from `copy`, the tool itself as the children. */
export function SingleToolPage({
  page,
  copy,
  children,
}: {
  readonly page: PageData;
  readonly copy: ToolCopy;
  readonly children: ReactNode;
}) {
  return (
    <ToolPage page={page} title={copy.title} lead={copy.lead} after={<ToolSections copy={copy} />}>
      {children}
    </ToolPage>
  );
}

/** A tool page's frame: one column the width of a reading page, the tool right under the lead. */
export function ToolPage({ page, title, lead, children, after }: ToolPageProps) {
  return (
    <SiteShell>
      <JsonLd blocks={page.jsonLd} />
      <main
        id="main"
        className="mx-auto flex w-full max-w-doc flex-col gap-6 px-6 pt-36 pb-24 max-sm:px-4 max-sm:pt-28"
      >
        <h1 className="text-heading-3">{title}</h1>
        <p className="text-lead text-muted">{lead}</p>
        {children}
        {after}
      </main>
    </SiteShell>
  );
}

export function ToolHeading({ children }: { readonly children: string }) {
  return <h2 className="mt-6 text-heading-5">{children}</h2>;
}

export function ToolText({ children }: { readonly children: string }) {
  return <p className="text-body-3 text-muted">{children}</p>;
}

export function ToolQuestions({ questions }: { readonly questions: readonly Question[] }) {
  return (
    <>
      <ToolHeading>Questions</ToolHeading>
      <FaqList questions={questions} />
    </>
  );
}

/** Open the studio, and on a single tool's page the way back to all tools. */
export function ToolActions({ allTools = true }: { readonly allTools?: boolean }) {
  return (
    <div className="flex flex-wrap gap-3">
      <ButtonLink href="/studio/" variant="primary">
        Open the studio
      </ButtonLink>
      {allTools ? <ButtonLink href="/tools/">All tools</ButtonLink> : null}
    </div>
  );
}

/** Everything under a tool: how it works, the questions and the way on to the studio. */
function ToolSections({ copy }: { readonly copy: ToolCopy }) {
  return (
    <>
      <ToolHeading>How it works</ToolHeading>
      {copy.how.map((text) => (
        <ToolText key={text}>{text}</ToolText>
      ))}
      <ToolQuestions questions={copy.questions} />
      <ToolHeading>{copy.closing.title}</ToolHeading>
      <ToolText>{copy.closing.body}</ToolText>
      <ToolActions />
    </>
  );
}
