import type { Analysis, SongPlan } from "../../engine/types";
import { parseTime, type Row } from "./model";

/** One song's waveform: the section, bar lines, draggable start/end handles and a playhead. */

export interface WaveInput {
  readonly analysis: Analysis;
  readonly row: Row;
  readonly plan: SongPlan | undefined;
  readonly color: string;
  readonly playhead: number | null;
}

/** The part of a 2D canvas context the waveform draws with. */
interface Painter {
  fillStyle: string | CanvasGradient | CanvasPattern;
  fillRect: (x: number, y: number, w: number, h: number) => void;
}

interface Size {
  readonly w: number;
  readonly h: number;
}

/** The part of a canvas element the waveform needs: its size and a 2D context. */
interface Canvas {
  readonly clientWidth: number;
  readonly clientHeight: number;
  width: number;
  height: number;
  getContext(kind: "2d"): (Painter & { scale: (x: number, y: number) => void }) | null;
}

function context(canvas: Canvas): { ctx: Painter; w: number; h: number } | null {
  const ratio = window.devicePixelRatio || 1;
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  const ctx = canvas.getContext("2d");
  if (ctx === null || w === 0) return null;
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  ctx.scale(ratio, ratio);
  return { ctx, w, h };
}

function section(input: WaveInput): readonly [number, number] | null {
  const a = input.plan?.start ?? parseTime(input.row.start);
  const b = input.plan?.end ?? parseTime(input.row.end);
  return a !== null && b !== null && b > a ? [a, b] : null;
}

function drawPeaks(ctx: Painter, input: WaveInput, size: Size): void {
  const { peaks, peaksPerSecond, duration } = input.analysis;
  const span = section(input);
  const x = (t: number): number => (t / duration) * size.w;
  for (let px = 0; px < size.w; px++) {
    const a = Math.floor((px / size.w) * duration * peaksPerSecond);
    const b = Math.max(a + 1, Math.floor(((px + 1) / size.w) * duration * peaksPerSecond));
    const m = Math.max(0, ...peaks.slice(a, b));
    const inside = span !== null && px >= x(span[0]) && px <= x(span[1]);
    ctx.fillStyle = inside ? input.color : "#4a4940";
    const height = Math.max(1, m * (size.h - 8));
    ctx.fillRect(px, size.h / 2 - height / 2, 1, height);
  }
}

export function drawWave(canvas: Canvas, input: WaveInput): void {
  const target = context(canvas);
  if (target !== null) paintWave(target.ctx, target, input);
}

/** Draws the waveform into a `size.w` by `size.h` area of `ctx`. */
function paintWave(ctx: Painter, size: Size, input: WaveInput): void {
  const { w, h } = size;
  const { duration, beats } = input.analysis;
  const x = (t: number): number => (t / duration) * w;
  const span = section(input);
  if (span !== null) {
    ctx.fillStyle = `${input.color}26`;
    ctx.fillRect(x(span[0]), 0, x(span[1]) - x(span[0]), h);
  }
  ctx.fillStyle = "rgba(255,255,255,0.06)";
  const phase = input.plan?.barPhase ?? input.analysis.downbeatPhase;
  for (let k = phase; k < beats.length; k += 4) ctx.fillRect(Math.round(x(beats[k] ?? 0)), 0, 1, h);
  drawPeaks(ctx, input, size);
  ctx.fillStyle = "#f0efea";
  for (const t of [parseTime(input.row.start), parseTime(input.row.end)]) {
    if (t === null) continue;
    ctx.fillRect(Math.round(x(t)) - 1, 0, 2, h);
    ctx.fillRect(Math.round(x(t)) - 4, 0, 8, 6);
  }
  if (input.playhead !== null) ctx.fillRect(Math.round(x(input.playhead)), 0, 1, h);
}
