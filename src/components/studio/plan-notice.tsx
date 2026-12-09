"use client";

import { selectNotice } from "./selectors";
import { useStudio } from "./use-studio";

/** Why there is no mix yet ("Song 2 needs a start and an end time."), announced as it changes. */
export function PlanNotice() {
  const text = useStudio(selectNotice);
  return (
    <p
      role="status"
      className={
        text === ""
          ? "sr-only"
          : "rounded-control border border-line-strong bg-surface/80 px-4 py-3 text-body-6 text-fg"
      }
    >
      {text}
    </p>
  );
}
