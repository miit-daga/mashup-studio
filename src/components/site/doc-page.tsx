import Link from "next/link";
import type { ReactNode } from "react";

/** A plain reading page (privacy, terms, helper, not found): one column, 728 px at most. */
export function DocPage({
  title,
  children,
}: {
  readonly title: string;
  readonly children: ReactNode;
}) {
  return (
    <main
      id="main"
      className="mx-auto flex w-full max-w-doc flex-col gap-6 px-6 pt-36 pb-24 max-sm:px-4"
    >
      <h1 className="text-heading-3">{title}</h1>
      {children}
    </main>
  );
}

export function DocHeading({ children }: { readonly children: ReactNode }) {
  return <h2 className="mt-6 text-heading-5">{children}</h2>;
}

export function DocText({
  children,
  plain = false,
}: {
  readonly children: ReactNode;
  readonly plain?: boolean;
}) {
  return <p className={`text-body-3 ${plain ? "" : "text-muted"}`}>{children}</p>;
}

/** A link inside running text. Internal paths go through next/link. */
export function DocLink({
  href,
  children,
}: {
  readonly href: string;
  readonly children: ReactNode;
}) {
  return href.startsWith("/") ? (
    <Link href={href} className="prose-link">
      {children}
    </Link>
  ) : (
    <a href={href} className="prose-link">
      {children}
    </a>
  );
}

/**
 * A command to copy. Scrolls sideways on narrow screens instead of breaking the command, so it
 * takes focus and a name: keyboard users can scroll it too.
 */
export function CodeBlock({
  label,
  children,
}: {
  readonly label: string;
  readonly children: string;
}) {
  return (
    <pre
      tabIndex={0}
      role="region"
      aria-label={label}
      className="overflow-x-auto rounded-code border border-line bg-surface p-4 font-mono text-[0.875rem] leading-normal text-fg"
    >
      <code>{children}</code>
    </pre>
  );
}

/** Inline code in a sentence. */
export function Code({ children }: { readonly children: string }) {
  return <code className="font-mono text-[0.875rem] text-fg">{children}</code>;
}

export function BackHome() {
  return (
    <DocText plain>
      <DocLink href="/">Back to the home page</DocLink>
    </DocText>
  );
}
