import type { Analysis, Plan } from "../../engine/types";
import { fitTransitions, type Row, type Saved, type Transition } from "./model";

/** All studio state in one place. Views read it and call `changed()` after edits. */

export type RowStatus = "empty" | "loading" | "ready" | "missing" | "error";

export interface RowRuntime {
  status: RowStatus;
  message: string;
  progress: number;
  analysis: Analysis | null;
  /** The original audio, for "Play section". */
  url: string | null;
  /** Start and end were filled in from the suggested part and not edited since. */
  suggested: boolean;
}

export interface RenderOutput {
  readonly key: string;
  readonly wavUrl: string;
  readonly mp3Url: string | null;
  readonly duration: number;
  readonly lufs: number | null;
  readonly peakDb: number;
}

/** A slowed copy of the medley for practising, at `speed`. */
export interface PracticeOutput {
  readonly key: string;
  readonly speed: number;
  readonly url: string;
  readonly extension: "mp3" | "wav";
}

export class Studio {
  saved: Saved;
  readonly runtime = new Map<string, RowRuntime>();
  plan: Plan | null = null;
  planProblem: string | null = null;
  output: RenderOutput | null = null;
  rendering: { fraction: number; message: string } | null = null;
  renderError: string | null = null;
  /** null until the helper has been checked; it is only checked when someone uses a YouTube link. */
  helperOnline: boolean | null = null;
  /** Practice speed for playback and practice copies, 1 = as rendered; kept for this visit only. */
  speed = 1;
  practice: PracticeOutput | null = null;
  private readonly listeners = new Set<(structural: boolean) => void>();

  constructor(saved: Saved) {
    this.saved = saved;
  }

  onChange(listener: (structural: boolean) => void): void {
    this.listeners.add(listener);
  }

  /** `structural` = rows were added, removed or reordered, so views rebuild instead of patching. */
  changed(structural = false): void {
    for (const listener of this.listeners) listener(structural);
  }

  runtimeOf(key: string): RowRuntime {
    let found = this.runtime.get(key);
    if (found === undefined) {
      found = {
        status: "empty",
        message: "",
        progress: 0,
        analysis: null,
        url: null,
        suggested: false,
      };
      this.runtime.set(key, found);
    }
    return found;
  }

  ready(key: string): boolean {
    return this.runtimeOf(key).status === "ready";
  }

  updateRow(index: number, patch: Partial<Row>): void {
    const rows = this.saved.rows.map((row, i) => (i === index ? { ...row, ...patch } : row));
    this.saved = { ...this.saved, rows };
  }

  updateTransition(index: number, patch: Partial<Transition>): void {
    const transitions = fitTransitions(this.saved.rows.length, this.saved.transitions).map(
      (t, i) => (i === index ? { ...t, ...patch } : t),
    );
    this.saved = { ...this.saved, transitions };
  }

  setRows(rows: readonly Row[], transitions: readonly Transition[] = this.saved.transitions): void {
    this.saved = { ...this.saved, rows, transitions: fitTransitions(rows.length, transitions) };
  }
}
