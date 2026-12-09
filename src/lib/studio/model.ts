import type {
  Analysis,
  MixSettings,
  ProjectInput,
  SongInput,
  TransitionInput,
  TransitionType,
} from "../../engine/types";

import { formatTime, parseTime } from "../time";

export { formatTime, moveItem, parseTime } from "../time";

/** Studio state that is saved between visits, and the pure helpers around it. */

type SourceKind = "file" | "youtube";

export interface Row {
  readonly key: string;
  readonly source: SourceKind | null;
  /** File name or YouTube link the song came from. */
  readonly origin: string;
  readonly title: string;
  readonly start: string;
  readonly end: string;
  readonly pitch: number;
  readonly tempoMult: 0.5 | 1 | 2 | null;
  readonly barPhase: number | null;
  readonly keepTempo: boolean;
}

export interface Transition {
  readonly type: TransitionType;
  readonly bars: number;
  readonly riser: boolean;
}

export interface Saved {
  readonly rows: readonly Row[];
  readonly transitions: readonly Transition[];
  readonly settings: MixSettings;
}

export const DEFAULT_SETTINGS: MixSettings = {
  tempoMatch: false,
  targetBpm: null,
  maxStretch: 0.08,
  snap: "bar",
  introBars: 0,
  outro: "fade",
  outroBars: 4,
  loudness: -14,
  songLoudness: -16,
};

export const DEFAULT_TRANSITION: Transition = { type: "auto", bars: 2, riser: false };

let counter = 0;
export function newRow(): Row {
  counter += 1;
  return {
    key: `${Date.now().toString(36)}-${counter.toString(36)}`,
    source: null,
    origin: "",
    title: "",
    start: "",
    end: "",
    pitch: 0,
    tempoMult: null,
    barPhase: null,
    keepTempo: false,
  };
}

/** Keep one transition between each pair of rows, preserving existing choices. */
export function fitTransitions(rows: number, transitions: readonly Transition[]): Transition[] {
  const need = Math.max(0, rows - 1);
  return Array.from({ length: need }, (_, i) => transitions[i] ?? DEFAULT_TRANSITION);
}

export type ProjectProblem =
  | { readonly kind: "not-ready"; readonly row: number }
  | { readonly kind: "times"; readonly row: number };

/** Build the engine's input from saved state, or say which row is missing something. */
export function buildProject(
  saved: Saved,
  ready: (key: string) => boolean,
): { readonly project: ProjectInput } | { readonly problem: ProjectProblem } {
  const songs: SongInput[] = [];
  for (const [row, item] of saved.rows.entries()) {
    if (!ready(item.key)) return { problem: { kind: "not-ready", row } };
    const start = parseTime(item.start);
    const end = parseTime(item.end);
    if (start === null || end === null) return { problem: { kind: "times", row } };
    songs.push({
      id: item.key,
      title: item.title,
      start,
      end,
      pitch: item.pitch,
      tempoMult: item.tempoMult,
      barPhase: item.barPhase,
      keepTempo: item.keepTempo,
    });
  }
  const transitions: TransitionInput[] = fitTransitions(saved.rows.length, saved.transitions);
  return { project: { songs, transitions, settings: saved.settings } };
}

/** Without a suggested part that fits, a song plays a minute from its start. */
const FALLBACK_SECTION = 60;

export interface FilledTimes {
  readonly start: string;
  readonly end: string;
  /** The suggested part gave at least one of the two. */
  readonly suggested: boolean;
}

type Part = Analysis["highlight"];

interface Filled {
  readonly seconds: number;
  readonly suggested: boolean;
}

/** For an empty start: the suggested part's start, if it comes before the end already set. */
function emptyStart(end: string, part: Part): Filled {
  const until = end.trim() === "" ? Number.POSITIVE_INFINITY : parseTime(end);
  return part !== null && until !== null && part.start < until
    ? { seconds: part.start, suggested: true }
    : { seconds: 0, suggested: false };
}

/** For an empty end: the suggested part's end, if it comes after `from`. */
function emptyEnd(from: number, part: Part, duration: number): Filled {
  return part !== null && part.end > from
    ? { seconds: part.end, suggested: true }
    : { seconds: Math.min(duration, from + FALLBACK_SECTION), suggested: false };
}

/**
 * A song's start and end with only the empty ones filled: from its suggested part where that
 * fits around a time already set, otherwise from 0:00 and a minute after the start. Times that
 * are set stay exactly as written. null when neither is empty.
 */
export function fillEmptyTimes(
  row: Pick<Row, "start" | "end">,
  analysis: Pick<Analysis, "duration" | "highlight">,
): FilledTimes | null {
  const startEmpty = row.start.trim() === "";
  const endEmpty = row.end.trim() === "";
  if (!startEmpty && !endEmpty) return null;
  const { highlight: part, duration } = analysis;
  const start = startEmpty ? emptyStart(row.end, part) : null;
  const from = start?.seconds ?? parseTime(row.start) ?? 0;
  const end = endEmpty ? emptyEnd(from, part, duration) : null;
  return {
    start: start === null ? row.start : formatTime(start.seconds),
    end: end === null ? row.end : formatTime(end.seconds),
    suggested: (start?.suggested ?? false) || (end?.suggested ?? false),
  };
}
