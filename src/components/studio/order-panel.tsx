"use client";

import { useState } from "react";
import { Button } from "@/components/glass/button";
import { Toggle } from "@/components/glass/fields";
import { Surface } from "@/components/glass/surface";
import { NOTE } from "./look";
import { selectOrder } from "./selectors";
import { useController, useStudio } from "./use-studio";

export const ORDER_NOTE =
  "Experimental: orders songs so tempo and key change smoothly. Check it by ear.";

/** "Suggest an order", offered once there are three songs, usable once three have audio. */
export function OrderPanel() {
  const controller = useController();
  const { shown, enabled, text, canUndo } = useStudio(selectOrder);
  const [keepFirst, setKeepFirst] = useState(false);
  return (
    <div hidden={!shown}>
      <Surface className="rounded-2xl">
        <div className="flex flex-col gap-2 p-4">
          <div className="flex flex-wrap items-center gap-4">
            <Button
              disabled={!enabled}
              onClick={() => {
                controller.order.suggest(keepFirst);
              }}
            >
              Suggest an order
            </Button>
            <Toggle label="Keep song 1 first" checked={keepFirst} onChange={setKeepFirst} />
          </div>
          <p className={NOTE}>{ORDER_NOTE}</p>
          <div className="flex min-h-0 flex-wrap items-center gap-3">
            <p role="status" className="text-body-6">
              {text}
            </p>
            {canUndo ? (
              <Button
                size="sm"
                className="pointer-coarse:h-12"
                onClick={() => {
                  controller.order.undo();
                }}
              >
                Undo
              </Button>
            ) : null}
          </div>
        </div>
      </Surface>
    </div>
  );
}
