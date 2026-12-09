"use client";

import { type PointerEvent, useEffect, useRef } from "react";
import type { Analysis } from "@/engine/types";
import { type Handle, handleNear, paintWave } from "./wave-paint";

export interface CutWaveProps {
  readonly analysis: Analysis;
  readonly start: number | null;
  readonly end: number | null;
  /** A handle was dragged to `seconds`. */
  readonly onMove: (handle: Handle, seconds: number) => void;
  /** The waveform was tapped away from the handles. */
  readonly onListen: (seconds: number) => void;
}

/** Sizes the canvas for the screen's pixel density and paints the waveform into it. */
function draw(canvas: HTMLCanvasElement, props: Pick<CutWaveProps, "analysis" | "start" | "end">) {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const ctx = canvas.getContext("2d");
  if (ctx === null || width === 0) return;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  paintWave(ctx, { ...props, width, height });
}

/**
 * The song's waveform with the start and end handles. Drag a handle to move it; tap anywhere
 * else to listen from there. The Start and End fields do the same from the keyboard.
 * Vertical swipes still scroll the page on a phone; sideways ones move a handle.
 */
export function CutWave({ analysis, start, end, onMove, onListen }: CutWaveProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const dragging = useRef<Handle | null>(null);

  useEffect(() => {
    const node = canvas.current;
    if (node === null) return undefined;
    const paint = (): void => {
      draw(node, { analysis, start, end });
    };
    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [analysis, start, end]);

  const place = (event: PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const seconds = Math.min(analysis.duration, Math.max(0, (px / rect.width) * analysis.duration));
    const near = handleNear(px, rect.width, analysis.duration, { start, end });
    return { seconds, near };
  };

  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label="Waveform of the song with the start and end handles"
      className="block h-32 w-full cursor-pointer touch-pan-y rounded-control max-sm:h-24"
      onPointerDown={(event) => {
        dragging.current = place(event).near;
        if (dragging.current !== null) event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const { seconds, near } = place(event);
        if (dragging.current !== null) onMove(dragging.current, seconds);
        else event.currentTarget.style.cursor = near === null ? "pointer" : "ew-resize";
      }}
      onPointerUp={(event) => {
        if (dragging.current === null) onListen(place(event).seconds);
        dragging.current = null;
      }}
      onPointerCancel={() => {
        dragging.current = null;
      }}
    />
  );
}
