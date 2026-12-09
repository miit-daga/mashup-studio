import type { Analysis } from "@/engine/types";

/** The cutter's waveform: the chosen part lit, bar lines, and the start and end handles. */

/** The part of a 2D canvas context the waveform draws with. */
export interface Painter {
  fillStyle: string | CanvasGradient | CanvasPattern;
  fillRect: (x: number, y: number, w: number, h: number) => void;
}

export interface WaveView {
  readonly analysis: Analysis;
  /** Seconds, or null while a field holds something that is not a time. */
  readonly start: number | null;
  readonly end: number | null;
  readonly width: number;
  readonly height: number;
}

const LIT = "#f0efea";
const DIM = "#4a4940";
const BAR_LINE = "rgba(255,255,255,0.06)";
const PART = "rgba(240,239,234,0.15)";

function drawPeaks(ctx: Painter, view: WaveView, span: readonly [number, number] | null): void {
  const { peaks, peaksPerSecond, duration } = view.analysis;
  const { width, height } = view;
  const x = (t: number): number => (t / duration) * width;
  for (let px = 0; px < width; px++) {
    const a = Math.floor((px / width) * duration * peaksPerSecond);
    const b = Math.max(a + 1, Math.floor(((px + 1) / width) * duration * peaksPerSecond));
    const m = Math.max(0, ...peaks.slice(a, b));
    const inside = span !== null && px >= x(span[0]) && px <= x(span[1]);
    ctx.fillStyle = inside ? LIT : DIM;
    const h = Math.max(1, m * (height - 8));
    ctx.fillRect(px, height / 2 - h / 2, 1, h);
  }
}

/** Draws the waveform into a `width` by `height` area of `ctx`. */
export function paintWave(ctx: Painter, view: WaveView): void {
  const { width, height, start, end } = view;
  const { duration, beats, downbeatPhase } = view.analysis;
  const x = (t: number): number => (t / duration) * width;
  const span: readonly [number, number] | null =
    start !== null && end !== null && end > start ? [start, end] : null;
  if (span !== null) {
    ctx.fillStyle = PART;
    ctx.fillRect(x(span[0]), 0, x(span[1]) - x(span[0]), height);
  }
  ctx.fillStyle = BAR_LINE;
  for (let k = downbeatPhase; k < beats.length; k += 4) {
    ctx.fillRect(Math.round(x(beats[k] ?? 0)), 0, 1, height);
  }
  drawPeaks(ctx, view, span);
  ctx.fillStyle = LIT;
  for (const t of [start, end]) {
    if (t === null) continue;
    ctx.fillRect(Math.round(x(t)) - 1, 0, 2, height);
    ctx.fillRect(Math.round(x(t)) - 4, 0, 8, 6);
  }
}

export type Handle = "start" | "end";

const HANDLES: readonly Handle[] = ["start", "end"];

/** Pixels from a handle that still grab it; wide enough for a finger. */
const GRAB = 16;

/** The handle under the pointer at `px` (of `width`), the closer one when both are near. */
export function handleNear(
  px: number,
  width: number,
  duration: number,
  times: Readonly<Record<Handle, number | null>>,
): Handle | null {
  let best: Handle | null = null;
  let bestDistance = GRAB;
  for (const field of HANDLES) {
    const t = times[field];
    const distance = t === null ? Infinity : Math.abs((t / duration) * width - px);
    if (distance <= bestDistance) [best, bestDistance] = [field, distance];
  }
  return best;
}
