"use client";

import { useEffect } from "react";
import { Button } from "@/components/glass/button";
import { TextField } from "@/components/glass/fields";
import { Surface } from "@/components/glass/surface";
import { NOTE } from "./look";
import { selectManualLink } from "./selectors";
import { LINK_CONTENTS } from "./share-flow";
import { useController, useStudio } from "./use-studio";

const FIELD_ID = "share-link";

/** The share link to copy by hand, shown when the clipboard refused it. */
export function SharePanel() {
  const controller = useController();
  const link = useStudio(selectManualLink);
  useEffect(() => {
    if (link === null) return;
    const field = document.getElementById(FIELD_ID);
    if (field instanceof HTMLInputElement) {
      field.focus();
      field.select();
    }
  }, [link]);
  if (link === null) return null;
  return (
    <Surface className="rounded-2xl">
      <section aria-label="Share link" className="flex flex-col gap-3 p-4">
        <TextField
          id={FIELD_ID}
          label="Copy this link by hand"
          size="md"
          readOnly
          clearable={false}
          value={link}
        />
        <p className={NOTE}>{LINK_CONTENTS}</p>
        <Button
          size="sm"
          className="self-start pointer-coarse:h-12"
          onClick={() => {
            controller.share.closePanel();
          }}
        >
          Close
        </Button>
      </section>
    </Surface>
  );
}
