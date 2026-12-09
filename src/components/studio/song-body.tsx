"use client";

import { Button } from "@/components/glass/button";
import type { Analysis, SongPlan } from "@/engine/types";
import { formatTime, type Row } from "@/lib/studio/model";
import { NOTE } from "./look";
import { selectSectionPlaying, selectSongPlan } from "./selectors";
import { SongAdjust } from "./song-adjust";
import { SongWave } from "./song-wave";
import { useController, useStudioOf } from "./use-studio";

/** Tempo, key, section and place in the mix of a song with audio, and its waveform. */

function tempoText(analysis: Analysis, plan: SongPlan | undefined): string {
  if (plan === undefined) return `${analysis.bpm.toFixed(1)} BPM`;
  if (plan.matched && Math.abs(plan.rate - 1) > 0.001) {
    return `${(plan.nativeBpm * plan.mult).toFixed(1)} → ${plan.effectiveBpm.toFixed(1)} BPM`;
  }
  return `${plan.nativeBpm.toFixed(1)} BPM`;
}

/** The readouts under the waveform, in order. */
export function facts(analysis: Analysis, plan: SongPlan | undefined) {
  return [
    { term: "Tempo", value: tempoText(analysis, plan) },
    {
      term: "Key",
      value:
        plan === undefined
          ? `${analysis.key.name} (${analysis.key.camelot})`
          : `${plan.key} (${plan.camelot})`,
    },
    {
      term: "Section",
      value: plan === undefined ? "" : `${formatTime(plan.start)}–${formatTime(plan.end)}`,
    },
    {
      term: "In the mix",
      value: plan === undefined ? "" : `${formatTime(plan.outOn, 0)}–${formatTime(plan.outOff, 0)}`,
    },
  ] as const;
}

/** The plan's warnings, and a word when the beat grid is unsure. */
export function songNotes(analysis: Analysis, plan: SongPlan | undefined): string {
  const notes = [...(plan?.warnings ?? [])];
  if (analysis.beatQuality < 0.5) {
    notes.push("The beat grid is unsure for this song, so cuts may land off the bar.");
  }
  return notes.join(" ");
}

const tooFar = (plan: SongPlan | undefined): boolean =>
  plan?.warnings.some((warning) => warning.includes("too far")) ?? false;

interface SongBodyProps {
  readonly row: Row;
  readonly index: number;
  readonly analysis: Analysis;
}

export function SongBody({ row, index, analysis }: SongBodyProps) {
  const controller = useController();
  const plan = useStudioOf(selectSongPlan, index);
  const playing = useStudioOf(selectSectionPlaying, row.key);
  const notes = songNotes(analysis, plan);
  return (
    <div className="flex flex-col gap-4">
      <SongWave row={row} index={index} analysis={analysis} plan={plan} />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <dl className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4">
          {facts(analysis, plan).map(({ term, value }) => (
            <div key={term} className="flex min-w-0 flex-col gap-0.5">
              <dt className="text-body-6 text-muted">{term}</dt>
              <dd
                className={`text-studio tabular-nums ${term === "Tempo" && tooFar(plan) ? "text-danger" : ""}`}
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>
        <Button
          size="sm"
          className="pointer-coarse:h-12"
          onClick={() => {
            controller.toggleSection(row.key);
          }}
        >
          {playing ? "Pause" : "Play section"}
        </Button>
      </div>
      {notes === "" ? null : <p className={NOTE}>{notes}</p>}
      <SongAdjust row={row} />
    </div>
  );
}
