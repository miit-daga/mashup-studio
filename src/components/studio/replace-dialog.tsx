"use client";

import {
  Dialog,
  DialogAction,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/glass/dialog";
import { selectQuestion } from "./selectors";
import { questionText } from "./share-flow";
import { useController, useStudio } from "./use-studio";

/**
 * Asks before a shared link replaces the songs here or makes the helper download YouTube songs.
 * Escape answers like the first button: nothing changes.
 */
export function ReplaceDialog() {
  const controller = useController();
  const question = useStudio(selectQuestion);
  const replacing = question?.replacing ?? false;
  return (
    <Dialog
      alert
      open={question !== null}
      onOpenChange={(open) => {
        if (!open) controller.share.respond(false);
      }}
    >
      <DialogContent>
        <DialogTitle>Open the shared medley?</DialogTitle>
        <DialogDescription>{question === null ? "" : questionText(question)}</DialogDescription>
        <DialogFooter>
          <DialogAction
            onClick={() => {
              controller.share.respond(false);
            }}
          >
            {replacing ? "Keep my songs" : "Not now"}
          </DialogAction>
          <DialogAction
            primary
            onClick={() => {
              controller.share.respond(true);
            }}
          >
            {replacing ? "Replace my songs" : "Open the medley"}
          </DialogAction>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
