"use client";

import { type PointerEvent, type RefObject, useCallback, useEffect, useRef } from "react";
import type { Analysis, SongPlan } from "@/engine/types";
import { formatTime, parseTime, type Row } from "@/lib/studio/model";
import { drawWave } from "@/lib/studio/wave";
import { colorOf } from "./look";
import { selectSectionPlaying } from "./selectors";
import type { StudioController } from "./studio-controller";
import { useController, useStudioOf } from "./use-studio";

/**
 * One song's waveform: the kept section, bar lines and the start and end handles. Drag a handle
 * to move it, or press anywhere else to listen from there; the Start and End fields do the same
 * without a pointer. It paints a canvas through refs, so the playhead never re-renders React.
 */

type Handle = "start" | "end";

/** How close (px) a press must land to grab a handle: a fingertip needs more room than a mouse. */
const GRAB = { mouse: 8, touch: 20 } as const;

interface Drawn {
  readonly analysis: Analysis;
  readonly row: Row;
  readonly plan: SongPlan | undefined;
  readonly color: string;
}

interface Press {
  readonly clientX: number;
  readonly pointerType: string;
}

function timeAt(canvas: HTMLCanvasElement, clientX: number, duration: number): number {
  const rect = canvas.getBoundingClientRect();
  const fraction = rect.width > 0 ? (clientX - rect.left) / rect.width : 0;
  return Math.min(duration, Math.max(0, fraction * duration));
}

/** The handle within reach of a press, the nearer one when both are. */
export function handleNear(
  canvas: HTMLCanvasElement,
  press: Press,
  row: Row,
  duration: number,
): Handle | null {
  const rect = canvas.getBoundingClientRect();
  const px = press.clientX - rect.left;
  let best: Handle | null = null;
  let bestDistance: number = press.pointerType === "mouse" ? GRAB.mouse : GRAB.touch;
  for (const field of ["start", "end"] as const) {
    const t = parseTime(row[field]);
    const distance = t === null ? Infinity : Math.abs((t / duration) * rect.width - px);
    if (distance <= bestDistance) [best, bestDistance] = [field, distance];
  }
  return best;
}

/** Pointer handlers: drag a handle to move start or end, press elsewhere to listen from there. */
function useWavePointer(drawn: RefObject<Drawn>, controller: StudioController) {
  const dragging = useRef<Handle | null>(null);
  const at = (event: PointerEvent<HTMLCanvasElement>): number =>
    timeAt(event.currentTarget, event.clientX, drawn.current.analysis.duration);
  return {
    onPointerDown: (event: PointerEvent<HTMLCanvasElement>) => {
      const { row, analysis } = drawn.current;
      dragging.current = handleNear(event.currentTarget, event, row, analysis.duration);
      if (dragging.current !== null) event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: (event: PointerEvent<HTMLCanvasElement>) => {
      const target = event.currentTarget;
      const handle = dragging.current;
      if (handle === null) {
        const near = handleNear(target, event, drawn.current.row, drawn.current.analysis.duration);
        target.style.cursor = near === null ? "pointer" : "ew-resize";
        return;
      }
      controller.dragTime(drawn.current.row.key, handle, formatTime(at(event), 1));
    },
    onPointerUp: (event: PointerEvent<HTMLCanvasElement>) => {
      if (dragging.current === null) controller.listen(drawn.current.row.key, at(event));
      else controller.dragEnd();
      dragging.current = null;
    },
    onPointerCancel: () => {
      if (dragging.current !== null) controller.dragEnd();
      dragging.current = null;
    },
  };
}

interface WaveProps {
  readonly row: Row;
  readonly index: number;
  readonly analysis: Analysis;
  readonly plan: SongPlan | undefined;
}

export function SongWave({ row, index, analysis, plan }: WaveProps) {
  const controller = useController();
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawn = useRef<Drawn>({ analysis, row, plan, color: colorOf(index) });
  const playing = useStudioOf(selectSectionPlaying, row.key);
  const paint = useCallback(() => {
    const target = canvas.current;
    const input = drawn.current;
    if (target === null) return;
    const playhead = controller.section.positionOf(input.row.key);
    drawWave(target, { ...input, playhead });
  }, [controller]);
  useEffect(() => {
    drawn.current = { analysis, row, plan, color: colorOf(index) };
    paint();
  }, [analysis, row, plan, index, paint]);
  useEffect(() => {
    const target = canvas.current;
    if (target === null || typeof ResizeObserver !== "function") return undefined;
    const observer = new ResizeObserver(paint);
    observer.observe(target);
    return () => {
      observer.disconnect();
    };
  }, [paint]);
  useEffect(() => {
    if (!playing) return undefined;
    let frame = 0;
    const tick = (): void => {
      paint();
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(frame);
      paint();
    };
  }, [playing, paint]);
  const handlers = useWavePointer(drawn, controller);
  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label="Waveform. Drag the handles to set start and end, or press to listen from there."
      className="block h-16 w-full touch-pan-y rounded-control bg-ground/60"
      {...handlers}
    />
  );
}
