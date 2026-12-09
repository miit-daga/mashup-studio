import type { Analysis, Plan, ProjectInput, SongInput, TransitionPlan } from "../types";
import { round2 } from "./format";
import { type DraftSong, planSong } from "./songs";
import { chooseTarget } from "./tempo";
import { type DraftTransition, planTransition } from "./transitions";

/**
 * Turns the user's songs and timestamps into a beat-aligned timeline.
 *
 * Song i plays source time inStart..inEnd at speed `rate`; source time t lands on output time
 * outStart + (t - inStart) / rate. Transitions are centred on the hand-over: song A's end and
 * song B's start both land on the switch, so A's tail and B's lead-in overlap around it.
 */

interface Analysed {
  readonly song: SongInput;
  readonly analysis: Analysis;
}

function analysesFor(
  songs: readonly SongInput[],
  analyses: ReadonlyMap<string, Analysis>,
): Analysed[] {
  if (songs.length === 0) throw new Error("Add at least one song");
  return songs.map((song, i) => {
    const analysis = analyses.get(song.id);
    if (analysis === undefined) {
      throw new Error(`Song ${String(i + 1)} (${song.title || song.id}) has not been analyzed yet`);
    }
    return { song, analysis };
  });
}

function sharedTempo(project: ProjectInput, found: readonly Analysed[]): number {
  const { targetBpm, maxStretch } = project.settings;
  if (targetBpm !== null && targetBpm > 0) return targetBpm;
  const native = found.map((f) => f.analysis.bpm);
  const eligible = found.filter((f) => !f.song.keepTempo).map((f) => f.analysis.bpm);
  return chooseTarget(eligible.length > 0 ? eligible : native, maxStretch);
}

/** Lays the songs end to end: each song's start lands on the previous song's end. */
function placeOnTimeline(songs: DraftSong[], transitions: DraftTransition[]): void {
  let previousOff = 0;
  songs.forEach((s, i) => {
    const leadIn = (s.start - s.inStart) / s.rate;
    s.outStart = i === 0 ? 0 : previousOff - leadIn;
    s.outOn = s.outStart + leadIn;
    s.outOff = s.outStart + (s.end - s.inStart) / s.rate;
    const before = transitions[i - 1];
    if (before !== undefined) before.switchAt = s.outOn;
    previousOff = s.outOff;
  });
}

function outroLength(project: ProjectInput, last: DraftSong): number {
  const { outro, outroBars } = project.settings;
  if (outro !== "echo") return 0;
  return (Math.max(Math.trunc(outroBars), 1) * 4 * 60) / last.effectiveBpm;
}

function endTime(
  songs: readonly DraftSong[],
  transitions: readonly TransitionPlan[],
  outroEnd: number,
): number {
  let end = outroEnd;
  for (const s of songs) end = Math.max(end, s.outStart + (s.inEnd - s.inStart) / s.rate);
  for (const t of transitions) end = Math.max(end, t.switchAt + t.echoLength);
  return end;
}

export function makePlan(project: ProjectInput, analyses: ReadonlyMap<string, Analysis>): Plan {
  const found = analysesFor(project.songs, analyses);
  const target = sharedTempo(project, found);
  const songs: DraftSong[] = [];
  const transitions: DraftTransition[] = [];
  found.forEach(({ song, analysis }, index) => {
    const draft = planSong(song, analysis, { index, target, settings: project.settings });
    const previous = songs[index - 1];
    if (previous !== undefined) {
      transitions.push(planTransition(previous, draft, project.transitions[index - 1], analysis));
    }
    songs.push(draft);
  });
  placeOnTimeline(songs, transitions);
  // analysesFor rejects an empty project, so `last` always exists.
  const last = songs[songs.length - 1];
  const length = last === undefined ? 0 : outroLength(project, last);
  return {
    targetBpm: round2(target),
    settings: project.settings,
    songs,
    transitions,
    outro: { type: project.settings.outro, bars: Math.trunc(project.settings.outroBars), length },
    introBars: Math.trunc(project.settings.introBars),
    duration: endTime(songs, transitions, (last?.outOff ?? 0) + length),
  };
}

/** Output-time window that a preview of transition `index` should render. */
export function previewWindow(plan: Plan, index: number, pad = 6): readonly [number, number] {
  const t = plan.transitions[index];
  const outgoing = plan.songs[index];
  if (t === undefined || outgoing === undefined) {
    throw new Error(`There is no transition ${String(index + 1)} to preview`);
  }
  const half = t.overlap / 2;
  // Previews of a riser start at least two bars before the switch so its build is heard.
  const pre = Math.max(half, t.riser ? ((4 * 60) / outgoing.effectiveBpm) * 2 : half);
  const after = Math.max(half, t.echoLength);
  return [Math.max(0, t.switchAt - pre - pad), Math.min(plan.duration, t.switchAt + after + pad)];
}
