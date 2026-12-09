import { type KeyboardEvent, type PointerEvent, type RefObject, useMemo, useRef } from "react";
import { clamp } from "./stage-math";

/**
 * Dragging across the example's mix moves its playhead. A mouse or pen scrubs from the moment
 * it is pressed. A finger scrubs only once it moves sideways (or on a tap), so a vertical swipe
 * over the mix still scrolls the page.
 */

/** Sideways travel, in px, before a touch counts as scrubbing. */
const TOUCH_SLOP = 8;
/** Seconds per arrow key and per Page Up/Down. */
const STEP = 5;
const PAGE = 15;

interface Gesture {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  scrubbing: boolean;
}

/** What the slider moves: the running stage. */
export interface ScrubTarget {
  /** Length of the mix in seconds. */
  readonly duration: number;
  /** Mix time the playhead shows now. */
  readonly now: () => number;
  readonly seek: (t: number) => void;
}

/** The time a key moves the playhead to, or null for keys the slider ignores. */
function keyTarget(key: string, now: number, duration: number): number | null {
  const moves: Record<string, number> = {
    ArrowLeft: now - STEP,
    ArrowDown: now - STEP,
    ArrowRight: now + STEP,
    ArrowUp: now + STEP,
    PageDown: now - PAGE,
    PageUp: now + PAGE,
    Home: 0,
    End: duration,
  };
  const to = moves[key];
  return to === undefined ? null : clamp(to, 0, duration);
}

/** Has this touch moved far enough sideways (and more sideways than down) to scrub? */
function isSideways(gesture: Gesture, x: number, y: number): boolean {
  const dx = Math.abs(x - gesture.x);
  return dx >= TOUCH_SLOP && dx >= Math.abs(y - gesture.y);
}

function isTap(gesture: Gesture, event: PointerEvent<HTMLElement>): boolean {
  return (
    Math.abs(event.clientX - gesture.x) < TOUCH_SLOP &&
    Math.abs(event.clientY - gesture.y) < TOUCH_SLOP
  );
}

/** Pointer and key handlers for the mix map; they read the stage only when an event fires. */
export function useScrub(stageRef: RefObject<ScrubTarget | null>) {
  const gestureRef = useRef<Gesture | null>(null);
  return useMemo(() => {
    const seekAt = (event: PointerEvent<HTMLElement>): void => {
      const stage = stageRef.current;
      if (stage === null) return;
      const box = event.currentTarget.getBoundingClientRect();
      stage.seek(clamp((event.clientX - box.left) / Math.max(1, box.width)) * stage.duration);
    };
    const end = (event: PointerEvent<HTMLElement>): void => {
      const gesture = gestureRef.current;
      if (gesture?.id !== event.pointerId) return;
      // A tap (a touch that barely moved) jumps to where it landed; a swipe that ended here doesn't.
      if (event.type === "pointerup" && !gesture.scrubbing && isTap(gesture, event)) seekAt(event);
      gestureRef.current = null;
    };
    return {
      onPointerDown: (event: PointerEvent<HTMLElement>): void => {
        if (event.pointerType === "mouse" && event.button !== 0) return;
        const scrubbing = event.pointerType !== "touch";
        gestureRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY, scrubbing };
        if (!scrubbing) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        event.preventDefault();
        seekAt(event);
      },
      onPointerMove: (event: PointerEvent<HTMLElement>): void => {
        const gesture = gestureRef.current;
        if (gesture?.id !== event.pointerId) return;
        if (!gesture.scrubbing) {
          if (!isSideways(gesture, event.clientX, event.clientY)) return;
          gesture.scrubbing = true;
          event.currentTarget.setPointerCapture(event.pointerId);
        }
        seekAt(event);
      },
      onPointerUp: end,
      onPointerCancel: end,
      onKeyDown: (event: KeyboardEvent<HTMLElement>): void => {
        const stage = stageRef.current;
        const to = stage === null ? null : keyTarget(event.key, stage.now(), stage.duration);
        if (to === null) return;
        event.preventDefault();
        stage?.seek(to);
      },
    };
  }, [stageRef]);
}

export type ScrubHandlers = ReturnType<typeof useScrub>;
