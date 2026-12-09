import type { Analysis, SongPlan } from "../../engine/types";
import { formatTime, parseTime, type Row } from "./model";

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

function context(
  canvas: HTMLCanvasElement,
): { ctx: CanvasRenderingContext2D; w: number; h: number } | null {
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

export function drawWave(canvas: HTMLCanvasElement, input: WaveInput): void {
  const target = context(canvas);
  if (target !== null) paintWave(target.ctx, target, input);
}

/** Draws the waveform into a `size.w` by `size.h` area of `ctx`. */
export function paintWave(ctx: Painter, size: Size, input: WaveInput): void {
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

type Handle = "start" | "end";

export interface WaveHandlers {
  readonly duration: () => number;
  readonly row: () => Row;
  readonly setTime: (field: Handle, text: string) => void;
  readonly dragEnd: () => void;
  readonly listenFrom: (seconds: number) => void;
}

/** Pointer handling: drag a handle to move start/end, click elsewhere to listen from there. */
export function bindWave(canvas: HTMLCanvasElement, handlers: WaveHandlers): void {
  let dragging: Handle | null = null;
  const timeAt = (event: PointerEvent): number => {
    const rect = canvas.getBoundingClientRect();
    return Math.min(
      handlers.duration(),
      Math.max(0, ((event.clientX - rect.left) / rect.width) * handlers.duration()),
    );
  };
  const handleNear = (event: PointerEvent): Handle | null => {
    const rect = canvas.getBoundingClientRect();
    const px = event.clientX - rect.left;
    let best: Handle | null = null;
    let bestDistance = 8;
    for (const field of ["start", "end"] as const) {
      const t = parseTime(handlers.row()[field]);
      const distance =
        t === null ? Infinity : Math.abs((t / handlers.duration()) * rect.width - px);
      if (distance <= bestDistance) [best, bestDistance] = [field, distance];
    }
    return best;
  };
  canvas.addEventListener("pointermove", (event) => {
    if (dragging === null)
      canvas.style.cursor = handleNear(event) === null ? "pointer" : "ew-resize";
    else handlers.setTime(dragging, formatTime(timeAt(event), 1));
  });
  canvas.addEventListener("pointerdown", (event) => {
    dragging = handleNear(event);
    if (dragging !== null) canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointerup", (event) => {
    if (dragging === null) handlers.listenFrom(timeAt(event));
    else handlers.dragEnd();
    dragging = null;
  });
  canvas.addEventListener("pointercancel", () => {
    dragging = null;
  });
}
