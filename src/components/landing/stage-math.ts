import { formatTime } from "@/lib/time";
import type { Medley } from "./medley-data";

/** Pure maths for the landing page's scroll moment. */

/** Keeps a number and its unit on one line. */
const NBSP = String.fromCharCode(160);

export const clamp = (value: number, low = 0, high = 1): number =>
  Math.min(high, Math.max(low, value));
export const range = (value: number, low: number, high: number): number =>
  clamp((value - low) / (high - low));

/**
 * Maps scroll progress (0 to 1) to mix time, lingering around each change of song:
 * time near a switch gets 6x the scroll of time in the middle of a song.
 */
export function speedRamp(
  duration: number,
  switches: readonly number[],
  steps = 1000,
): (q: number) => number {
  const cumulative = new Float64Array(steps + 1);
  for (let k = 0; k < steps; k++) {
    const t = ((k + 0.5) / steps) * duration;
    const weight = switches.reduce((w, at) => w + 5 * Math.exp(-(((t - at) / 5) ** 2)), 1);
    cumulative[k + 1] = (cumulative[k] ?? 0) + weight;
  }
  const total = cumulative[steps] ?? 1;
  for (let k = 0; k <= steps; k++) cumulative[k] = (cumulative[k] ?? 0) / total;
  return (q) => {
    let low = 0;
    let high = steps;
    while (high - low > 1) {
      const mid = (low + high) >> 1;
      if ((cumulative[mid] ?? 0) < q) low = mid;
      else high = mid;
    }
    const a = cumulative[low] ?? 0;
    const b = cumulative[high] ?? 1;
    return ((low + clamp((q - a) / Math.max(1e-9, b - a))) / steps) * duration;
  };
}

/** The inverse of a ramp from `speedRamp`: the share (0 to 1) at which it reaches time `t`. */
export function shareAt(timeAt: (q: number) => number, t: number): number {
  let low = 0;
  let high = 1;
  for (let step = 0; step < 40; step++) {
    const mid = (low + high) / 2;
    if (timeAt(mid) < t) low = mid;
    else high = mid;
  }
  return high;
}

export interface Caption {
  readonly key: string;
  /** How many progress bars are lit (1-based song count). */
  readonly bars: number;
  readonly title: string;
  readonly body: string;
}

export function describe(data: Medley, t: number): Caption {
  for (const [i, tr] of data.transitions.entries()) {
    const a = data.songs[i];
    const b = data.songs[i + 1];
    if (
      a !== undefined &&
      b !== undefined &&
      t >= tr.at - tr.fade_out &&
      t <= tr.at + tr.fade_in / 2
    ) {
      return {
        key: `t${String(i)}`,
        bars: i + 2,
        title: `Crossfade into ${b.title}`,
        body: `${a.title} fades out over ${tr.fade_out.toFixed(1)}${NBSP}seconds as ${b.title} comes up.`,
      };
    }
  }
  const index = Math.max(
    0,
    data.songs.findIndex((s) => t >= s.on && t < s.off),
  );
  const found = t >= (data.songs.at(-1)?.off ?? 0) ? data.songs.length - 1 : index;
  const song = data.songs[found];
  if (song === undefined) return { key: "none", bars: 0, title: "", body: "" };
  return {
    key: `s${String(found)}`,
    bars: found + 1,
    title: song.title,
    body: `Plays ${formatTime(song.start, 0)} to ${formatTime(song.end, 0)} of the original at ${String(Math.round(song.bpm))}${NBSP}BPM.`,
  };
}

export const LANES = [100, 260] as const;
const AMP = 64;
export const VIEW = { width: 1200, height: 360 } as const;

export const gainY = (lane: number, gain: number): number => lane - 18 - gain * (AMP + 4);

export interface SongPaths {
  readonly wave: string;
  readonly gain: string;
}

/** SVG paths for one song: a mirrored waveform and the gain line above it. */
export function songPaths(
  amp: readonly number[],
  gain: readonly number[],
  lane: number,
): SongPaths | null {
  const first = gain.findIndex((g) => g > 0);
  const last = gain.findLastIndex((g) => g > 0);
  if (first < 0) return null;
  const x = (k: number): string => ((k / (gain.length - 1)) * VIEW.width).toFixed(1);
  const top: string[] = [];
  const bottom: string[] = [];
  const line: string[] = [];
  for (let k = first; k <= last; k++) {
    const h = Math.max(0.6, (amp[k] ?? 0) * AMP);
    top.push(`${k === first ? "M" : "L"}${x(k)} ${(lane - h).toFixed(1)}`);
    bottom.unshift(`L${x(k)} ${(lane + h).toFixed(1)}`);
    line.push(`${k === first ? "M" : "L"}${x(k)} ${gainY(lane, gain[k] ?? 0).toFixed(1)}`);
  }
  return { wave: `${top.join("")}${bottom.join("")}Z`, gain: line.join("") };
}

/** Index of the loudest song at sample k, and its gain. */
export function loudest(
  data: Medley,
  k: number,
): { readonly index: number; readonly gain: number } {
  let best = { index: 0, gain: 0 };
  for (const [index, song] of data.songs.entries()) {
    const gain = song.gain[k] ?? 0;
    if (gain > best.gain) best = { index, gain };
  }
  return best;
}
