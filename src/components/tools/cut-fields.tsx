"use client";

import { TextField, type TextFieldProps } from "@/components/glass/fields";
import type { CutForm } from "./format";

type Extra = Pick<
  TextFieldProps,
  "inputMode" | "autoComplete" | "spellCheck" | "type" | "min" | "max" | "step"
>;

const TIME: Extra = { inputMode: "decimal", autoComplete: "off", spellCheck: false };
const FADE: Extra = { type: "number", min: 0, max: 30, step: 0.5, inputMode: "decimal" };

export interface CutFieldsProps {
  readonly form: CutForm;
  readonly onChange: (field: keyof CutForm, value: string) => void;
}

/** Start and end in minutes and seconds, and the two fades in seconds. */
export function CutFields({ form, onChange }: CutFieldsProps) {
  return (
    <div className="grid grid-cols-2 gap-4 max-[400px]:grid-cols-1 sm:grid-cols-4">
      <TextField
        id="cut-start"
        label="Start"
        clearable={false}
        value={form.start}
        onValueChange={(value) => {
          onChange("start", value);
        }}
        {...TIME}
      />
      <TextField
        id="cut-end"
        label="End"
        clearable={false}
        value={form.end}
        onValueChange={(value) => {
          onChange("end", value);
        }}
        {...TIME}
      />
      <TextField
        id="cut-fade-in"
        label="Fade in, seconds"
        clearable={false}
        value={form.fadeIn}
        onValueChange={(value) => {
          onChange("fadeIn", value);
        }}
        {...FADE}
      />
      <TextField
        id="cut-fade-out"
        label="Fade out, seconds"
        clearable={false}
        value={form.fadeOut}
        onValueChange={(value) => {
          onChange("fadeOut", value);
        }}
        {...FADE}
      />
    </div>
  );
}
