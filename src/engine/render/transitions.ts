import { echoTail, riser } from "../dsp/effects";
import { audibleIn, audibleOut, fadeIn, fadeOut } from "../dsp/gain";
import { SAMPLE_RATE, sliceStereo } from "../dsp/stereo";
import type { Plan, Stereo, TransitionPlan } from "../types";
import { ms, type Track } from "./track";

/** Audio that is not part of a song track (echo tails, risers), placed at an output sample. */
export interface Extra {
  readonly offset: number;
  readonly audio: Stereo;
}

interface Hand {
  readonly a: Track | null;
  readonly b: Track | null;
  readonly at: number;
  readonly beat: number;
}

const sampleAt = (t: number): number => Math.round(t * SAMPLE_RATE);

/** The beat before time `at` through an echo and reverb, if there is enough of it. */
function echoOf(t: Track, at: number, beat: number, length: number): Extra | null {
  const src = sliceStereo(t.audio, Math.max(0, t.idx(at - beat)), Math.max(0, t.idx(at)));
  if (src.left.length <= ms(50)) return null;
  return { offset: sampleAt(at - beat), audio: echoTail(src, beat, length) };
}

function fade({ a, b, at }: Hand, tr: TransitionPlan): void {
  a?.both(audibleOut, a.idx(at - tr.fadeOut), a.idx(at));
  b?.both(audibleIn, b.idx(at - tr.fadeIn / 2), b.idx(at + tr.fadeIn / 2));
}

/** Highs crossfade over the whole overlap; the bass swaps in the half beat before the switch. */
function blend({ a, b, at, beat }: Hand, half: number): void {
  const q = beat / 2;
  if (a) {
    a.split = true;
    fadeOut(a.high, a.idx(at - half), a.idx(at + half));
    fadeOut(a.low, a.idx(at - q), a.idx(at));
  }
  if (b) {
    b.split = true;
    fadeIn(b.high, b.idx(at - half), b.idx(at + half));
    fadeIn(b.low, b.idx(at - q), b.idx(at));
  }
}

/** The outgoing song thins out through a rising high pass; the incoming one opens up from a low pass. */
function filter({ a, b, at, beat }: Hand, half: number): void {
  const q = beat / 2;
  if (a) {
    a.split = true;
    fadeOut(a.high, a.idx(at), a.idx(at + half));
    fadeOut(a.low, a.idx(at - q), a.idx(at));
    a.sweeps.push({
      from: a.idx(at - half),
      to: a.idx(at + half),
      spec: { mode: "HPF24", f0: 40, f1: 2500, resonance: 0.25, xfade: 1024 },
    });
  }
  if (b) {
    b.split = true;
    fadeIn(b.high, b.idx(at - half), b.idx(at));
    fadeIn(b.low, b.idx(at - q), b.idx(at));
    b.sweeps.push({
      from: b.idx(at - half),
      to: b.idx(at) + ms(60),
      spec: { mode: "LPF24", f0: 250, f1: 18000, resonance: 0.25, xfade: 1024 },
    });
  }
}

function echo({ a, b, at, beat }: Hand, length: number, extras: Extra[]): void {
  if (a) {
    const tail = echoOf(a, at, beat, length);
    if (tail) extras.push(tail);
    a.both(fadeOut, a.idx(at) - ms(15), a.idx(at));
  }
  b?.both(fadeIn, b.idx(at), b.idx(at) + ms(5));
}

function cut({ a, b, at }: Hand): void {
  a?.both(fadeOut, a.idx(at) - ms(6), a.idx(at));
  b?.both(fadeIn, b.idx(at), b.idx(at) + ms(6));
}

/** Gain envelopes (and effects) for one transition; extra audio is appended to `extras`. */
export function applyTransition(
  plan: Plan,
  tracks: readonly (Track | null)[],
  tr: TransitionPlan,
  extras: Extra[],
): void {
  const outgoing = plan.songs[tr.index];
  if (!outgoing) return;
  const beat = 60 / outgoing.effectiveBpm;
  const hand: Hand = {
    a: tracks[tr.index] ?? null,
    b: tracks[tr.index + 1] ?? null,
    at: tr.switchAt,
    beat,
  };
  switch (tr.type) {
    case "fade":
      fade(hand, tr);
      break;
    case "blend":
      blend(hand, tr.overlap / 2);
      break;
    case "filter":
      filter(hand, tr.overlap / 2);
      break;
    case "echo":
      echo(hand, tr.echoLength, extras);
      break;
    case "cut":
      cut(hand);
      break;
  }
  if (tr.riser) {
    const length = Math.min(16 * beat, 0.8 * (outgoing.outOff - outgoing.outOn));
    const r = riser({ length, seed: tr.index, sampleRate: SAMPLE_RATE });
    extras.push({ offset: sampleAt(tr.switchAt - length), audio: r.audio });
  }
}

/** Fade the first song in (over intro bars, or 5 ms) and end the last one as the outro asks. */
export function applyEnds(plan: Plan, tracks: readonly (Track | null)[], extras: Extra[]): void {
  const first = plan.songs[0];
  const t0 = tracks[0];
  if (first && t0) {
    const on = t0.idx(first.outOn);
    if (plan.introBars > 0) {
      t0.both(audibleIn, on, t0.idx(first.outOn + (plan.introBars * 4 * 60) / first.effectiveBpm));
    } else {
      t0.both(fadeIn, on, on + ms(5));
    }
  }
  const last = plan.songs[plan.songs.length - 1];
  const tn = tracks[tracks.length - 1];
  if (last && tn) outro(plan, tn, last.outOff, 60 / last.effectiveBpm, extras);
}

function outro(plan: Plan, t: Track, off: number, beat: number, extras: Extra[]): void {
  const { type, bars, length } = plan.outro;
  if (type === "fade" && bars > 0) {
    t.both(audibleOut, t.idx(off - bars * 4 * beat), t.idx(off));
  } else if (type === "echo") {
    const tail = echoOf(t, off, beat, length);
    if (tail) extras.push(tail);
    t.both(fadeOut, t.idx(off) - ms(15), t.idx(off));
  } else {
    t.both(fadeOut, t.idx(off) - ms(8), t.idx(off));
  }
}
