"use client";

import { Button } from "@/components/glass/button";
import { Select, Toggle } from "@/components/glass/fields";
import { Surface } from "@/components/glass/surface";
import type { TransitionPlan, TransitionType } from "@/engine/types";
import { NOTE } from "./look";
import { selectTransition } from "./selectors";
import { useController, useStudioOf } from "./use-studio";

/** The transition between two songs: its type, length, riser and a preview of it. */

const TYPE_NAMES: Record<TransitionPlan["type"], string> = {
  fade: "crossfade",
  blend: "blend",
  filter: "filter sweep",
  echo: "echo out",
  cut: "cut",
};

const KINDS: readonly { readonly value: TransitionType; readonly label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "fade", label: "Crossfade" },
  { value: "blend", label: "Blend, bass swap" },
  { value: "filter", label: "Filter sweep" },
  { value: "echo", label: "Echo out" },
  { value: "cut", label: "Cut on the beat" },
];

const LENGTHS = [1, 2, 4, 8, 16].map((bars) => ({
  value: String(bars),
  label: `${String(bars)} bar${bars > 1 ? "s" : ""}`,
}));

/** The type list, with Auto saying what it picked once there is a plan. */
export function typeOptions(plan: TransitionPlan | undefined) {
  return KINDS.map((kind) =>
    kind.value === "auto" && plan?.requested === "auto"
      ? { ...kind, label: `Auto (${TYPE_NAMES[plan.type]})` }
      : kind,
  );
}

export function transitionNote(plan: TransitionPlan | undefined): string {
  const parts = [...(plan?.warnings ?? [])];
  if (plan !== undefined && plan.type !== "fade" && plan.type !== "cut" && !plan.keyOk) {
    parts.push(`Keys clash (${plan.keyFrom} and ${plan.keyTo}).`);
  }
  return parts.join(" ");
}

const kindOf = (value: string | null): TransitionType =>
  KINDS.find((kind) => kind.value === value)?.value ?? "auto";

export function TransitionRow({ index }: { readonly index: number }) {
  const controller = useController();
  const { transition, plan, previewBusy } = useStudioOf(selectTransition, index);
  const note = transitionNote(plan);
  const name = `Transition from song ${String(index + 1)} to song ${String(index + 2)}`;
  return (
    <Surface className="ms-3 rounded-2xl sm:ms-6" role="group" aria-label={name}>
      <div className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <Select
            label="Transition"
            className="w-full! sm:w-52!"
            options={typeOptions(plan)}
            value={transition.type}
            onValueChange={(value) => {
              controller.editTransition(index, { type: kindOf(value) });
            }}
          />
          <Select
            label="Length"
            className="w-[calc(50%-0.375rem)]! sm:w-32!"
            options={LENGTHS}
            value={String(transition.bars)}
            onValueChange={(value) => {
              controller.editTransition(index, { bars: Number(value ?? 2) });
            }}
          />
          <div className="flex min-h-12 items-center">
            <Toggle
              label="Riser"
              checked={transition.riser}
              onChange={(riser) => {
                controller.editTransition(index, { riser });
              }}
            />
          </div>
          <Button
            className="ms-auto"
            disabled={plan === undefined || previewBusy}
            onClick={() => controller.output.preview(index)}
          >
            Preview
          </Button>
        </div>
        {note === "" ? null : <p className={NOTE}>{note}</p>}
      </div>
    </Surface>
  );
}
