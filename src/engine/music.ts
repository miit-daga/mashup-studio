import type { Mode } from "./types";

const PITCHES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"] as const;

// Camelot wheel number for each tonic pitch class.
const CAMELOT_MAJOR = [8, 3, 10, 5, 12, 7, 2, 9, 4, 11, 6, 1] as const;
const CAMELOT_MINOR = [5, 12, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10] as const;

const pitchClass = (tonic: number): number => ((tonic % 12) + 12) % 12;

export function keyName(tonic: number, mode: Mode): string {
  return `${PITCHES[pitchClass(tonic)] ?? "C"} ${mode}`;
}

export function camelot(tonic: number, mode: Mode): string {
  const wheel = mode === "major" ? CAMELOT_MAJOR : CAMELOT_MINOR;
  return `${String(wheel[pitchClass(tonic)] ?? 1)}${mode === "major" ? "B" : "A"}`;
}

/**
 * Same or adjacent Camelot number, either letter. Key detection often reports the relative
 * minor or major (same number, other letter), so the letter is not trusted.
 */
export function camelotCompatible(a: string, b: string): boolean {
  const diff = (((Number.parseInt(a, 10) - Number.parseInt(b, 10)) % 12) + 12) % 12;
  return diff === 0 || diff === 1 || diff === 11;
}

/** Brings a tempo into [80, 160) by octaves, so half- and double-time readings compare. */
export function foldBpm(bpm: number): number {
  let b = bpm;
  while (b < 80) b *= 2;
  while (b >= 160) b /= 2;
  return b;
}
