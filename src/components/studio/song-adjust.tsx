"use client";

import { Select, Toggle } from "@/components/glass/fields";
import type { Row } from "@/lib/studio/model";
import { useController } from "./use-studio";

/** "Tempo, key and bar start": corrections for a song the analysis read wrong. */

export function semitoneLabel(semitones: number): string {
  if (semitones === 0) return "None";
  const size = Math.abs(semitones);
  return `${semitones > 0 ? "+" : "−"}${String(size)} semitone${size > 1 ? "s" : ""}`;
}

/** The choice that leaves a reading to the analysis. */
const AUTO = "auto";

const PITCHES = Array.from({ length: 13 }, (_, i) => {
  const semitones = i - 6;
  return { value: String(semitones), label: semitoneLabel(semitones) };
});

const MULTIPLIERS = [
  { value: AUTO, label: "Auto" },
  { value: "0.5", label: "Half-time" },
  { value: "1", label: "As detected" },
  { value: "2", label: "Double-time" },
];

const PHASES = [
  { value: AUTO, label: "Auto" },
  { value: "0", label: "Beat 1" },
  { value: "1", label: "Beat 2" },
  { value: "2", label: "Beat 3" },
  { value: "3", label: "Beat 4" },
];

function multiplier(value: string | null): Row["tempoMult"] {
  if (value === "0.5") return 0.5;
  if (value === "1") return 1;
  if (value === "2") return 2;
  return null;
}

const phase = (value: string | null): number | null =>
  value === null || value === AUTO ? null : Number(value);

export function SongAdjust({ row }: { readonly row: Row }) {
  const controller = useController();
  const edit = (patch: Partial<Row>): void => {
    controller.editRow(row.key, patch);
  };
  return (
    <details className="group rounded-control">
      <summary className="flex min-h-11 cursor-pointer items-center text-title-4 text-muted hover:text-fg">
        Tempo, key and bar start
      </summary>
      <div className="grid gap-4 pt-3 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))_auto] lg:items-end">
        <Select
          label="Tempo reading"
          className="w-full!"
          options={MULTIPLIERS}
          value={row.tempoMult === null ? AUTO : String(row.tempoMult)}
          onValueChange={(value) => {
            edit({ tempoMult: multiplier(value) });
          }}
        />
        <Select
          label="Key shift"
          className="w-full!"
          options={PITCHES}
          value={String(row.pitch)}
          onValueChange={(value) => {
            edit({ pitch: Number(value ?? 0) });
          }}
        />
        <Select
          label="Bar starts on"
          className="w-full!"
          options={PHASES}
          value={row.barPhase === null ? AUTO : String(row.barPhase)}
          onValueChange={(value) => {
            edit({ barPhase: phase(value) });
          }}
        />
        <div className="flex min-h-12 items-center">
          <Toggle
            label="Keep its own tempo"
            checked={row.keepTempo}
            onChange={(keepTempo) => {
              edit({ keepTempo });
            }}
          />
        </div>
      </div>
    </details>
  );
}
