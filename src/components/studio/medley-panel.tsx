"use client";

import { useEffect } from "react";
import { Button } from "@/components/glass/button";
import { Surface } from "@/components/glass/surface";
import { NOTE, PLAY_MIX_ID } from "./look";
import type { MedleyTone } from "./medley-flow";
import { selectMedley } from "./selectors";
import { useController, useStudio } from "./use-studio";

export const MEDLEY_NOTE =
  "Fills empty times with each song's best part, keeps your order, then renders.";

const TONES: Record<MedleyTone, string> = {
  info: "text-muted",
  error: "text-danger",
  done: "text-fg",
};

/** "Make my medley", above the songs once one has been added. */
export function MedleyPanel() {
  const controller = useController();
  const { shown, busy, text, tone, made } = useStudio(selectMedley);
  useEffect(() => {
    // The medley is ready in the mix bar: put focus on its play button, which also brings the
    // bar into view where it sits at the end of the page.
    if (made > 0) document.getElementById(PLAY_MIX_ID)?.focus();
  }, [made]);
  return (
    <div hidden={!shown}>
      <Surface className="rounded-2xl">
        <div className="flex flex-col gap-2 p-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button
              variant="primary"
              disabled={busy}
              // Pressed while songs load, it waits and keeps focus; the status line says why.
              focusableWhenDisabled
              onClick={() => controller.medley.make()}
            >
              Make my medley
            </Button>
            <p className={`${NOTE} min-w-[min(100%,16rem)] flex-1`}>{MEDLEY_NOTE}</p>
          </div>
          <p role="status" className={`text-body-6 ${TONES[tone]}`} data-medley-status>
            {text}
          </p>
        </div>
      </Surface>
    </div>
  );
}
