import type {
  MixSettings,
  ProjectInput,
  SongInput,
  TransitionInput,
  TransitionType,
} from "../engine/types";

/** Studio state that is saved between visits, and the pure helpers around it. */

export type SourceKind = "file" | "youtube";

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

/** "1:23", "83", "1:02:03.5" to seconds; null when empty or not a time. */
export function parseTime(text: string): number | null {
  const trimmed = text.trim();
  if (trimmed === "" || !/^\d+(:\d+)*(\.\d+)?$/.test(trimmed)) return null;
  return trimmed.split(":").reduce((total, part) => total * 60 + Number(part), 0);
}

/** Seconds to "m:ss.dd" (decimals = 2) or "m:ss" (decimals = 0). */
export function formatTime(seconds: number, decimals: 0 | 1 | 2 = 2): string {
  const safe = Math.max(0, seconds);
  const minutes = Math.floor(safe / 60);
  const rest = safe - minutes * 60;
  const width = decimals === 0 ? 2 : 3 + decimals;
  const text = decimals === 0 ? String(Math.floor(rest)) : rest.toFixed(decimals);
  return `${String(minutes)}:${text.padStart(width, "0")}`;
}

/** Keep one transition between each pair of rows, preserving existing choices. */
export function fitTransitions(rows: number, transitions: readonly Transition[]): Transition[] {
  const need = Math.max(0, rows - 1);
  return Array.from({ length: need }, (_, i) => transitions[i] ?? DEFAULT_TRANSITION);
}

export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
  const copy = [...items];
  const [item] = copy.splice(from, 1);
  if (item === undefined || to < 0 || to > copy.length) return [...items];
  copy.splice(to, 0, item);
  return copy;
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
