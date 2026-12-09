"use client";

import { type ReactNode, useState } from "react";
import { Button } from "@/components/glass/button";
import { Surface } from "@/components/glass/surface";
import { mixableKeys } from "@/engine/tools/keys";
import type { Analysis } from "@/engine/types";
import {
  analysisNotes,
  bpmText,
  gridText,
  keyConfidenceText,
  shiftTempo,
  type TempoMult,
  tempoReadout,
} from "./format";

/** Which finder shows the card: the BPM finder leads with the tempo, the key finder with the key. */
export type AnalyzeKind = "bpm" | "key";

/** One file in a finder's list. */
export interface Entry {
  readonly id: string;
  readonly name: string;
  readonly status: string;
  readonly analysis: Analysis | null;
  readonly failed: boolean;
}

function Figure({
  term,
  main = false,
  wide = false,
  children,
}: {
  readonly term: string;
  readonly main?: boolean;
  readonly wide?: boolean;
  readonly children: ReactNode;
}) {
  const size = main ? "text-heading-5" : "text-title-3";
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${wide ? "col-span-full" : ""}`}>
      <dt className="text-caption-2 text-muted">{term}</dt>
      <dd className={`${size} tabular-nums`}>{children}</dd>
    </div>
  );
}

const keyText = (analysis: Analysis): string => `${analysis.key.name} (${analysis.key.camelot})`;

const HALF_DOUBLE = "h-11! min-w-11";

/** The tempo with Half and Double, which switch between the two speeds a song can be counted at. */
function TempoFigures({ analysis }: { readonly analysis: Analysis }) {
  const [mult, setMult] = useState<TempoMult>(1);
  const shift = (direction: "half" | "double") => (): void => {
    setMult((now) => shiftTempo(now, direction));
  };
  const beat = analysis.beatMethod !== "none";
  return (
    <>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Figure term="Tempo" main>
          <span aria-live="polite">{tempoReadout(analysis, mult)}</span>
        </Figure>
        <Figure term="Key">{keyText(analysis)}</Figure>
        <Figure term="Beat grid">{gridText(analysis.beatQuality)}</Figure>
      </dl>
      {mult === 1 ? null : (
        <p className="text-body-6 text-muted">Detected as {bpmText(analysis.bpm)}</p>
      )}
      {beat ? (
        <div className="flex flex-wrap gap-3">
          <Button
            size="sm"
            className={HALF_DOUBLE}
            disabled={mult === 0.5}
            focusableWhenDisabled
            onClick={shift("half")}
          >
            Half
          </Button>
          <Button
            size="sm"
            className={HALF_DOUBLE}
            disabled={mult === 2}
            focusableWhenDisabled
            onClick={shift("double")}
          >
            Double
          </Button>
        </div>
      ) : null}
    </>
  );
}

function KeyFigures({ analysis }: { readonly analysis: Analysis }) {
  const mixes = mixableKeys(analysis.key.camelot).map((k) => `${k.name} (${k.camelot})`);
  return (
    <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
      <Figure term="Key" main>
        {keyText(analysis)}
      </Figure>
      <Figure term="Confidence">{keyConfidenceText(analysis.key.confidence)}</Figure>
      <Figure term="Tempo">{tempoReadout(analysis)}</Figure>
      <Figure term="Mixes well with" wide>
        {mixes.join(", ")}
      </Figure>
    </dl>
  );
}

function Figures({ kind, analysis }: { readonly kind: AnalyzeKind; readonly analysis: Analysis }) {
  return kind === "bpm" ? <TempoFigures analysis={analysis} /> : <KeyFigures analysis={analysis} />;
}

/** What a screen reader hears when a file is done. */
export function resultSummary(kind: AnalyzeKind, analysis: Analysis): string {
  return kind === "bpm" ? `${tempoReadout(analysis)}, ${analysis.key.name}` : keyText(analysis);
}

/** A file's card: its name, then progress, the readings, or what went wrong. */
export function ResultCard({ kind, entry }: { readonly kind: AnalyzeKind; readonly entry: Entry }) {
  const { analysis } = entry;
  const notes = analysis === null ? "" : analysisNotes(analysis).join(" ");
  return (
    <li>
      <Surface className="flex flex-col gap-4 p-5 max-sm:p-4" data-failed={entry.failed}>
        <p className="min-w-0 text-title-3 break-words">{entry.name}</p>
        {entry.status === "" ? null : (
          <p className={`text-body-6 ${entry.failed ? "text-danger" : "text-muted"}`}>
            {entry.status}
          </p>
        )}
        {analysis === null ? null : <Figures kind={kind} analysis={analysis} />}
        {notes === "" ? null : <p className="text-body-6">{notes}</p>}
      </Surface>
    </li>
  );
}
