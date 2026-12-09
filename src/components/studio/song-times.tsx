"use client";

import { Button } from "@/components/glass/button";
import { TextField } from "@/components/glass/fields";
import { parseTime, type Row } from "@/lib/studio/model";
import { NOTE } from "./look";
import { selectRuntime } from "./selectors";
import { useController, useStudioOf } from "./use-studio";

export const SUGGEST_NOTE =
  "Experimental: picks a loud part that repeats, usually the chorus. Check it by ear.";

type Field = "start" | "end";

const LABELS: Record<Field, { readonly label: string; readonly example: string }> = {
  start: { label: "Start", example: "0:00" },
  end: { label: "End", example: "1:30" },
};

const invalid = (text: string): boolean => text.trim() !== "" && parseTime(text) === null;

function TimeField({ row, field }: { readonly row: Row; readonly field: Field }) {
  const controller = useController();
  const id = `${row.key}-${field}`;
  const wrong = invalid(row[field]);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <TextField
        id={id}
        label={LABELS[field].label}
        size="md"
        inputMode="decimal"
        autoComplete="off"
        placeholder={LABELS[field].example}
        clearable={false}
        shake={false}
        value={row[field]}
        aria-invalid={wrong ? true : undefined}
        aria-describedby={wrong ? `${id}-error` : undefined}
        onValueChange={(text) => {
          controller.editRow(row.key, { [field]: text });
        }}
      />
      {wrong ? (
        <p id={`${id}-error`} className="text-body-6 text-danger">
          Write a time like 1:30 or 90.
        </p>
      ) : null}
    </div>
  );
}

/** The kept part of the song: start and end, and the suggested part. */
export function SongTimes({ row }: { readonly row: Row }) {
  const controller = useController();
  const runtime = useStudioOf(selectRuntime, row.key);
  const canSuggest = (runtime.analysis?.highlight ?? null) !== null;
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 items-start gap-3 sm:grid-cols-[repeat(2,minmax(0,9rem))_auto]">
        <TimeField row={row} field="start" />
        <TimeField row={row} field="end" />
        <Button
          size="sm"
          className="col-span-2 self-end pointer-coarse:h-12 sm:col-span-1 sm:justify-self-start"
          disabled={!canSuggest}
          onClick={() => {
            controller.suggestPart(row.key);
          }}
        >
          Suggest a part
        </Button>
      </div>
      {runtime.suggested ? <p className={NOTE}>{SUGGEST_NOTE}</p> : null}
    </div>
  );
}
