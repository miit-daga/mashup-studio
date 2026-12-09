import { camelot, camelotCompatible } from "../music";
import type { Mode } from "../types";
import { round2 } from "./format";

/** Beat-grid multipliers tried when matching a song to the shared tempo (half, as is, double). */
const MULTIPLIERS = [0.5, 1, 2] as const;

/** Brings a tempo into [80, 160) by octaves, so half- and double-time readings compare. */
export function foldBpm(bpm: number): number {
  let b = bpm;
  while (b < 80) b *= 2;
  while (b >= 160) b /= 2;
  return b;
}

/** The multiplier that puts `bpm` closest to `target` on a log scale (first wins ties). */
export function bestMult(bpm: number, target: number): number {
  let best: number = MULTIPLIERS[0];
  let bestCost = Number.POSITIVE_INFINITY;
  for (const m of MULTIPLIERS) {
    const cost = Math.abs(Math.log(target / (bpm * m)));
    if (cost < bestCost) {
      best = m;
      bestCost = cost;
    }
  }
  return best;
}

function median(sorted: readonly number[]): number {
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? 0;
  return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

interface Candidate {
  readonly count: number;
  readonly cost: number;
  readonly tempo: number;
}

function candidate(tempo: number, bpms: readonly number[], maxStretch: number): Candidate {
  const matched = bpms
    .map((b) => b * bestMult(b, tempo))
    .filter((m) => Math.abs(tempo / m - 1) <= maxStretch)
    .sort((a, b) => a - b);
  const mid = median(matched);
  const cost = matched.reduce((sum, m) => sum + Math.abs(Math.log(mid / m)), 0);
  return { count: matched.length, cost, tempo: mid };
}

/** The tempo that lets the most songs be stretched onto it, with the least stretch. */
export function chooseTarget(bpms: readonly number[], maxStretch: number): number {
  const positive = bpms.filter((b) => b > 0);
  let best: Candidate | null = null;
  for (const tempo of positive.map(foldBpm)) {
    const c = candidate(tempo, positive, maxStretch);
    const better =
      best === null || c.count > best.count || (c.count === best.count && c.cost < best.cost);
    if (c.count > 0 && better) best = c;
  }
  return best === null ? 120 : round2(best.tempo);
}

/** Smallest shift (0, -1, 1, -2, 2 semitones) that puts the key next to `previous` on the wheel. */
export function suggestPitch(previous: string, tonic: number, mode: Mode): number | null {
  for (const shift of [0, -1, 1, -2, 2]) {
    if (camelotCompatible(previous, camelot(tonic + shift, mode))) return shift;
  }
  return null;
}
