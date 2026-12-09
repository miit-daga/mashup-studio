import type { Analysis, SongPlan, TransitionPlan } from "@/engine/types";
import type { Row, Transition } from "@/lib/studio/model";
import { DEFAULT_TRANSITION } from "@/lib/studio/model";
import type { RowStatus } from "@/lib/studio/studio";
import { MIN_ORDER_SONGS, readySongs } from "./order-flow";
import type { StudioController } from "./studio-controller";

/**
 * What each view reads from the studio. Every selector returns either one value or a small
 * object of values, so `useStudio` can tell when nothing a view shows has changed.
 */

type C = StudioController;

export const selectKeys = (c: C): readonly string[] => c.studio.saved.rows.map((row) => row.key);

export interface RowView {
  readonly row: Row | undefined;
  readonly index: number;
  readonly total: number;
}

export function selectRow(c: C, key: string): RowView {
  const rows = c.studio.saved.rows;
  const index = rows.findIndex((row) => row.key === key);
  return { row: rows[index], index, total: rows.length };
}

export interface RuntimeView {
  readonly status: RowStatus;
  readonly message: string;
  readonly progress: number;
  readonly analysis: Analysis | null;
  readonly suggested: boolean;
  readonly playable: boolean;
}

export function selectRuntime(c: C, key: string): RuntimeView {
  const runtime = c.studio.runtimeOf(key);
  return {
    status: runtime.status,
    message: runtime.message,
    progress: runtime.progress,
    analysis: runtime.status === "ready" ? runtime.analysis : null,
    suggested: runtime.suggested,
    playable: runtime.url !== null,
  };
}

export const selectSongPlan = (c: C, index: number): SongPlan | undefined =>
  c.studio.plan?.songs[index];

export const selectHelperOnline = (c: C): boolean | null => c.studio.helperOnline;

export const selectSectionPlaying = (c: C, key: string): boolean => c.section.playing === key;

export interface TransitionView {
  readonly transition: Transition;
  readonly plan: TransitionPlan | undefined;
  readonly previewBusy: boolean;
}

export function selectTransition(c: C, index: number): TransitionView {
  return {
    transition: c.studio.saved.transitions[index] ?? DEFAULT_TRANSITION,
    plan: c.studio.plan?.transitions[index],
    previewBusy: c.output.previewBusy,
  };
}

export function selectNotice(c: C): string {
  const { plan, planProblem } = c.studio;
  return plan === null ? (planProblem ?? "") : "";
}

export function selectOrder(c: C) {
  return {
    shown: c.studio.saved.rows.length >= MIN_ORDER_SONGS,
    enabled: readySongs(c.studio).slots.length >= MIN_ORDER_SONGS,
    text: c.order.text,
    canUndo: c.order.canUndo,
  };
}

/** Make my medley, offered once a song has been added. */
export function selectMedley(c: C) {
  const { medley, studio } = c;
  return {
    shown: studio.saved.rows.some((row) => row.source !== null),
    busy: medley.busy,
    text: medley.text,
    tone: medley.tone,
    made: medley.made,
  };
}

export const selectSettings = (c: C) => c.studio.saved.settings;

export function selectMix(c: C) {
  const { studio, output } = c;
  return {
    plan: studio.plan,
    planProblem: studio.planProblem,
    output: studio.output,
    rendering: studio.rendering,
    renderError: studio.renderError,
    current: output.isCurrent(),
    playing: output.playing,
  };
}

export function selectPractice(c: C) {
  const { studio } = c;
  return {
    speed: studio.speed,
    practice: c.output.practiceReady() ? studio.practice : null,
    canMake: studio.plan !== null && studio.rendering === null,
  };
}

export const selectQuestion = (c: C) => c.share.question;

export const selectManualLink = (c: C): string | null => c.share.manualLink;

export const selectResetArmed = (c: C): boolean => c.resetArmed;
