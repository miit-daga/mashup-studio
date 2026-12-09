import { camelot, keyName } from "../music";
import type { Analysis, MixSettings, SongInput, SongPlan } from "../types";
import { formatTime, round2 } from "./format";
import { snapSection } from "./snap";
import { bestMult } from "./tempo";

/** A SongPlan while the planner still fills in the read range and output times. */
export type DraftSong = { -readonly [K in keyof SongPlan]: SongPlan[K] };

export interface SongContext {
  readonly index: number;
  readonly target: number;
  readonly settings: MixSettings;
}

interface Speed {
  readonly mult: number;
  readonly rate: number;
  readonly matched: boolean;
}

function speed(song: SongInput, bpm: number, ctx: SongContext): Speed {
  const { tempoMatch, maxStretch } = ctx.settings;
  const auto = tempoMatch ? bestMult(bpm, ctx.target) : 1;
  const mult = song.tempoMult !== null && song.tempoMult !== 0 ? song.tempoMult : auto;
  const rate = ctx.target / (bpm * mult);
  const matched = tempoMatch && Math.abs(rate - 1) <= maxStretch + 1e-9 && !song.keepTempo;
  return { mult, rate: matched ? rate : 1, matched };
}

const clampTo = (t: number, duration: number): number => Math.min(Math.max(t, 0), duration);

function stretchWarning(bpm: number, target: number, maxStretch: number): string {
  return (
    `${bpm.toFixed(1)} BPM is too far from ${target.toFixed(1)} to stretch ` +
    `(limit ${(maxStretch * 100).toFixed(0)}%), so it plays at its own tempo`
  );
}

/** Tempo, key and the snapped section of one song; read range and output times come later. */
export function planSong(song: SongInput, analysis: Analysis, ctx: SongContext): DraftSong {
  const { duration, bpm } = analysis;
  const startRequested = clampTo(song.start, duration);
  const endRequested = clampTo(song.end, duration);
  const label = `Song ${String(ctx.index + 1)}`;
  if (endRequested <= startRequested) {
    throw new Error(
      `${label}: end (${formatTime(endRequested)}) must be after start (${formatTime(startRequested)})`,
    );
  }
  const { mult, rate, matched } = speed(song, bpm, ctx);
  const pitch = Math.trunc(song.pitch);
  const tonic = analysis.key.tonic + pitch;
  const barPhase = ((Math.trunc(song.barPhase ?? analysis.downbeatPhase) % 4) + 4) % 4;
  const section = snapSection({
    beats: analysis.beats,
    phase: barPhase,
    start: startRequested,
    end: endRequested,
    snap: ctx.settings.snap,
  });
  // Nothing plays before the first song, so its intro is kept exactly as asked.
  const start = ctx.index === 0 ? startRequested : section.start;
  const warnings = [...section.warnings];
  if (ctx.settings.tempoMatch && !matched && !song.keepTempo) {
    warnings.push(stretchWarning(bpm, ctx.target, ctx.settings.maxStretch));
  }
  return {
    index: ctx.index,
    id: song.id,
    title: song.title === "" ? song.id : song.title,
    duration,
    nativeBpm: bpm,
    mult,
    rate,
    matched,
    effectiveBpm: bpm * mult * rate,
    pitch,
    key: keyName(tonic, analysis.key.mode),
    camelot: camelot(tonic, analysis.key.mode),
    barPhase,
    startRequested,
    endRequested,
    start,
    end: section.end,
    inStart: start,
    inEnd: section.end,
    outStart: 0,
    outOn: 0,
    outOff: 0,
    bars: round2((section.end - start) / ((4 * 60) / bpm)),
    warnings,
  };
}
