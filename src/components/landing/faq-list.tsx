import type { ReactNode } from "react";
import { Surface } from "@/components/glass/surface";

export interface Question {
  readonly question: string;
  readonly answer: ReactNode;
}

/**
 * Questions as glass tiles that open in place. Built on <details>, so it needs no script, opens
 * from the keyboard, and find-in-page and search engines still read the closed answers; keep the
 * text in step with the page's FAQPage data.
 */
export function FaqList({ questions }: { readonly questions: readonly Question[] }) {
  return (
    <div className="flex flex-col gap-3">
      {questions.map((item) => (
        <Surface key={item.question} className="rounded-[20px]">
          <details className="group">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-[20px] px-5 py-4 text-title-3 [&::-webkit-details-marker]:hidden">
              {item.question}
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                className="size-4 shrink-0 text-muted transition-transform duration-200 ease-out group-open:rotate-180 motion-reduce:transition-none"
              >
                <path
                  d="M3.5 6 8 10.5 12.5 6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </summary>
            <div className="max-w-[60ch] px-5 pb-5 text-body-3 text-muted">{item.answer}</div>
          </details>
        </Surface>
      ))}
    </div>
  );
}
