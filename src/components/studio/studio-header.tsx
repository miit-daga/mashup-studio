"use client";

import { Button } from "@/components/glass/button";
import { Brand } from "@/components/site/brand";
import { selectResetArmed } from "./selectors";
import { useController, useStudio } from "./use-studio";

/** The studio's own top bar: the name, linking home, then Share and Start over. */
export function StudioHeader() {
  const controller = useController();
  const armed = useStudio(selectResetArmed);
  return (
    <header className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-3 pt-4 sm:px-6">
      <h1 className="text-title-3">
        <Brand />
      </h1>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" className="pointer-coarse:h-12" onClick={() => controller.share.share()}>
          Share
        </Button>
        <Button
          size="sm"
          className={`pointer-coarse:h-12 ${armed ? "text-danger!" : ""}`}
          onClick={() => {
            controller.startOver();
          }}
        >
          {armed ? "Press again to remove all songs" : "Start over"}
        </Button>
      </div>
    </header>
  );
}
