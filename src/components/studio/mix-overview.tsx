"use client";

import { type KeyboardEvent, type MouseEvent, type RefObject, useEffect, useRef } from "react";
import type { Plan } from "@/engine/types";
import { formatTime } from "@/lib/studio/model";
import { colorOf } from "./look";
import type { StudioController } from "./studio-controller";
import { useController } from "./use-studio";

/**
 * The medley at a glance: each song a block on one of two lanes in its colour, a line at each
 * switch, and the playhead. Press it (or use the arrow keys) to jump in the rendered mix.
 */

const STEP_SECONDS = 5;

const pct = (part: number, whole: number): string => `${String((part / whole) * 100)}%`;

function Blocks({ plan }: { readonly plan: Plan }) {
  const at = (t: number): string => pct(t, plan.duration);
  return (
    <>
      {plan.songs.map((song) => {
        const top = song.index % 2 === 0 ? "2px" : "20px";
        const color = colorOf(song.index);
        const audibleTo = song.outStart + (song.inEnd - song.inStart) / song.rate;
        return (
          <div key={song.id} data-overview-song>
            <div
              className="absolute h-[18px] rounded-sm opacity-40"
              style={{
                left: at(song.outStart),
                width: pct(Math.max(0, audibleTo - song.outStart), plan.duration),
                top,
                background: color,
              }}
            />
            <div
              className="absolute h-[18px] truncate rounded-sm px-1.5 text-[12px]/[18px] font-medium text-ground"
              style={{
                left: at(song.outOn),
                width: pct(Math.max(0, song.outOff - song.outOn), plan.duration),
                top,
                background: color,
              }}
            >
              {`${String(song.index + 1)}  ${song.title}`}
            </div>
          </div>
        );
      })}
      {plan.transitions.map((t) => (
        <div
          key={t.index}
          className="absolute inset-y-0 w-px bg-muted/60"
          style={{ left: at(t.switchAt) }}
        />
      ))}
    </>
  );
}

/** Moves the playhead and the slider's value every frame, without re-rendering React. */
function usePlayhead(
  controller: StudioController,
  track: RefObject<HTMLDivElement | null>,
  head: RefObject<HTMLDivElement | null>,
  total: number,
): void {
  useEffect(() => {
    let frame = 0;
    const tick = (): void => {
      const seconds = controller.output.mixAudio.currentTime;
      if (head.current !== null) head.current.style.left = pct(seconds, total || 1);
      track.current?.setAttribute("aria-valuenow", String(Math.round(seconds)));
      track.current?.setAttribute(
        "aria-valuetext",
        `${formatTime(seconds, 0)} of ${formatTime(total, 0)}`,
      );
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [controller, track, head, total]);
}

interface OverviewProps {
  readonly plan: Plan | null;
  readonly empty: string;
  /** The rendered mix matches what is planned, so it can be played and sought. */
  readonly current: boolean;
  readonly duration: number;
}

/** Where an arrow, Home or End key moves the playhead to; undefined for any other key. */
function stepTarget(key: string, now: number, duration: number): number | undefined {
  const moves: Readonly<Record<string, number>> = {
    ArrowRight: now + STEP_SECONDS,
    ArrowUp: now + STEP_SECONDS,
    ArrowLeft: now - STEP_SECONDS,
    ArrowDown: now - STEP_SECONDS,
    Home: 0,
    End: duration,
  };
  return moves[key];
}

export function MixOverview({ plan, empty, current, duration }: OverviewProps) {
  const controller = useController();
  const track = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  usePlayhead(controller, track, head, duration);
  const seekTo = (event: MouseEvent<HTMLDivElement>): void => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width > 0) controller.output.seek((event.clientX - rect.left) / rect.width);
  };
  const step = (event: KeyboardEvent<HTMLDivElement>): void => {
    const to = stepTarget(event.key, controller.output.mixAudio.currentTime, duration);
    if (to === undefined || duration <= 0) return;
    event.preventDefault();
    controller.output.seek(to / duration);
  };
  // Only a rendered mix that matches the plan can be sought: then the strip is a slider.
  const slider = current
    ? {
        role: "slider",
        tabIndex: 0,
        "aria-label": "Mix position",
        "aria-valuemin": 0,
        "aria-valuemax": Math.round(duration),
        onClick: seekTo,
        onKeyDown: step,
      }
    : {};
  return (
    <div
      ref={track}
      {...slider}
      data-overview
      className={`relative h-10 overflow-hidden rounded-md bg-ground/70 ${current ? "cursor-pointer" : ""}`}
    >
      {plan === null ? (
        <p className="absolute inset-0 grid place-items-center px-2 text-center text-[12px] text-muted">
          {empty}
        </p>
      ) : (
        <Blocks plan={plan} />
      )}
      <div
        ref={head}
        hidden={!current}
        className="absolute inset-y-0 -ms-px w-0.5 bg-fg"
        data-playhead
      />
    </div>
  );
}
