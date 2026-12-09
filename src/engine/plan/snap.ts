import type { Snap } from "../types";
import { roundHalfEven } from "./format";

export interface SnapInput {
  readonly beats: readonly number[];
  /** Index of the first beat that starts a bar. */
  readonly phase: number;
  readonly start: number;
  readonly end: number;
  readonly snap: Snap;
}

export interface Section {
  readonly start: number;
  readonly end: number;
  readonly warnings: readonly string[];
}

/** Index of the grid point closest to t (the earlier one on a tie). */
export function nearestIndex(grid: readonly number[], t: number): number {
  let best = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  grid.forEach((g, i) => {
    const d = Math.abs(g - t);
    if (d < bestDistance) {
      best = i;
      bestDistance = d;
    }
  });
  return best;
}

function snapToBars(input: SnapInput): Section {
  const downbeats = input.beats.filter((_, i) => i >= input.phase && (i - input.phase) % 4 === 0);
  if (downbeats.length < 2) return { start: input.start, end: input.end, warnings: [] };
  const si = nearestIndex(downbeats, input.start);
  let ei = nearestIndex(downbeats, input.end);
  if (ei <= si) ei = Math.min(si + 1, downbeats.length - 1);
  if (input.snap === "phrase") {
    // Whole 4-bar phrases, at least one.
    const bars = Math.max(4, roundHalfEven((ei - si) / 4) * 4);
    if (si + bars < downbeats.length) ei = si + bars;
  }
  if (ei === si) {
    return {
      start: input.start,
      end: input.end,
      warnings: ["Section is shorter than a bar, so it was not snapped"],
    };
  }
  return { start: downbeats[si] ?? input.start, end: downbeats[ei] ?? input.end, warnings: [] };
}

function snapToBeats(input: SnapInput): Section {
  const si = nearestIndex(input.beats, input.start);
  const ei = nearestIndex(input.beats, input.end);
  if (input.beats.length < 2 || ei <= si) {
    return { start: input.start, end: input.end, warnings: [] };
  }
  return { start: input.beats[si] ?? input.start, end: input.beats[ei] ?? input.end, warnings: [] };
}

/** Moves the section's start and end onto the nearest bar, phrase or beat. */
export function snapSection(input: SnapInput): Section {
  switch (input.snap) {
    case "bar":
    case "phrase":
      return snapToBars(input);
    case "beat":
      return snapToBeats(input);
    case "off":
      return { start: input.start, end: input.end, warnings: [] };
  }
}
