import { makePlan } from "../../../engine/plan";
import { gridAnalysis, projectOf, songInput } from "../../../engine/test-support/signals";
import type { Analysis, Plan, SongPlan, TransitionPlan } from "../../../engine/types";

/** A 40 s song at 120 BPM with a waveform, as the engine would describe it. */
export function analysisFixture(extra: Partial<Analysis> = {}): Analysis {
  return {
    ...gridAnalysis(120, 0.5),
    key: { tonic: 0, mode: "major", name: "C major", camelot: "8B", confidence: 0.9 },
    peaks: Array.from({ length: 800 }, (_, i) => (i % 10) / 10),
    ...extra,
  };
}

/** A real plan for songs `ids`, each kept from 0:04 to 0:20. */
export function planFixture(ids: readonly string[]): Plan {
  const analyses = new Map(ids.map((id) => [id, analysisFixture()]));
  return makePlan(projectOf(ids.map((id) => songInput(id, 4, 20))), analyses);
}

const twoSongPlan = planFixture(["a", "b"]);

/** The first song of a two-song plan, with `patch` applied. */
export function songPlanFixture(patch: Partial<SongPlan> = {}): SongPlan {
  const song = twoSongPlan.songs[0];
  if (song === undefined) throw new Error("The plan has no songs");
  return { ...song, ...patch };
}

/** The transition of a two-song plan, with `patch` applied. */
export function transitionPlanFixture(patch: Partial<TransitionPlan> = {}): TransitionPlan {
  const transition = twoSongPlan.transitions[0];
  if (transition === undefined) throw new Error("The plan has no transitions");
  return { ...transition, ...patch };
}
