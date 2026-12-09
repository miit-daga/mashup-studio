import type { Analysis } from "@/engine/types";
import { parseTime } from "./time";

/** Wording for the tool pages' readouts. Pure, so every threshold is tested. */

/** Below this share of beats with a clear hit, the tempo reading is called unsure. */
const UNSURE_GRID = 0.5;
/** Key margins measured on test songs: correct keys came in from about 0.03 up to 0.23. */
const CLEAR_KEY = 0.1;
const UNSURE_KEY = 0.02;

export type TempoMult = 0.5 | 1 | 2;

export function bpmText(bpm: number, mult: TempoMult = 1): string {
  const rounded = Math.round(bpm * mult * 10) / 10;
  return `${Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)} BPM`;
}

export function tempoReadout(analysis: Analysis, mult: TempoMult = 1): string {
  return analysis.beatMethod === "none" ? "No steady beat" : bpmText(analysis.bpm, mult);
}

export function gridText(quality: number): string {
  const share = `${String(Math.round(quality * 100))}% of beats line up`;
  return quality >= UNSURE_GRID ? `Steady, ${share}` : `Unsure, ${share}`;
}

export function keyConfidenceText(confidence: number): string {
  if (confidence >= CLEAR_KEY) return "High";
  return confidence >= UNSURE_KEY ? "Medium" : "Low";
}

/** Notes under a result when a reading should be checked by ear. */
export function analysisNotes(analysis: Analysis): string[] {
  const notes: string[] = [];
  if (analysis.beatMethod === "none") {
    notes.push("No steady beat was found, so there is no tempo to show.");
  } else if (analysis.beatQuality < UNSURE_GRID) {
    notes.push(
      "The tempo is unsure: fewer than half of the beats line up with a clear hit. Check it by ear, or try half or double.",
    );
  }
  if (analysis.key.confidence < UNSURE_KEY) {
    notes.push("The key is unsure: the song may change key or have little harmony.");
  }
  return notes;
}

/** The next tempo reading when the visitor asks for half or double, kept within half to double. */
export function shiftTempo(mult: TempoMult, direction: "half" | "double"): TempoMult {
  if (direction === "half") return mult === 2 ? 1 : 0.5;
  return mult === 0.5 ? 1 : 2;
}

/** "My Song.mp3" to "My Song", for naming downloads. */
export function baseName(fileName: string): string {
  return fileName.replace(/\.[a-z0-9]{1,5}$/i, "").trim() || "audio";
}

/** The audio cutter's form, as typed. */
export interface CutForm {
  readonly start: string;
  readonly end: string;
  readonly fadeIn: string;
  readonly fadeOut: string;
}

export interface CutTimes {
  readonly start: number;
  readonly end: number;
  readonly fadeIn: number;
  readonly fadeOut: number;
}

/** Fade seconds from a number field: blank or nonsense is no fade, and at most 30 s. */
export function fadeSeconds(text: string): number {
  const value = Number(text);
  return Number.isFinite(value) ? Math.min(30, Math.max(0, value)) : 0;
}

/** The cut the form describes, or null and what is wrong with it. */
export interface CutReading {
  readonly cut: CutTimes | null;
  readonly problem: string;
}

const problem = (text: string): CutReading => ({ cut: null, problem: text });

/** Reads the cutter form. An end past the song means the end of the song. */
export function readCut(form: CutForm, duration: number): CutReading {
  const start = parseTime(form.start);
  const end = parseTime(form.end);
  if (start === null || end === null) return problem("Enter times like 1:05 or 1:05.5.");
  if (start >= duration) return problem("The start is after the end of the song.");
  if (end <= start) return problem("The end must come after the start.");
  const cut = {
    start,
    end: Math.min(end, duration),
    fadeIn: fadeSeconds(form.fadeIn),
    fadeOut: fadeSeconds(form.fadeOut),
  };
  return { cut, problem: "" };
}
