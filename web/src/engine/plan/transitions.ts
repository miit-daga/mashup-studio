import { camelotCompatible } from "../music";
import type {
  Analysis,
  ResolvedTransition,
  TransitionInput,
  TransitionPlan,
  TransitionType,
} from "../types";
import { formatG, round2 } from "./format";
import type { DraftSong } from "./songs";
import { suggestPitch } from "./tempo";

export type DraftTransition = { -readonly [K in keyof TransitionPlan]: TransitionPlan[K] };

export const DEFAULT_BARS = 2;

interface Lengths {
  type: ResolvedTransition;
  overlap: number;
  echoLength: number;
  fadeOut: number;
  fadeIn: number;
}

const section = (s: DraftSong): number => (s.end - s.start) / s.rate;

/**
 * Blend and filter: both songs play for `bars` bars centred on the switch, cut to whole beats
 * and to the audio available on each side; below one beat it falls back to a clean cut.
 */
function overlapLengths(a: DraftSong, b: DraftSong, bars: number, warnings: string[]): Lengths {
  const bar = (4 * 60) / a.effectiveBpm;
  const beat = 60 / a.effectiveBpm;
  const wanted = (bars * bar) / 2;
  const available = Math.min(
    wanted,
    b.start / b.rate,
    (a.duration - a.end) / a.rate,
    0.45 * section(a),
    0.45 * section(b),
  );
  const half = Math.floor(available / beat + 1e-6) * beat;
  const none = { overlap: 0, echoLength: 0, fadeOut: 0, fadeIn: 0 };
  if (half < beat) {
    warnings.push("Not enough audio around the cut for an overlap, so it uses a clean cut.");
    return { type: "cut", ...none };
  }
  if (half * 2 < bars * bar - 1e-6) {
    warnings.push(
      `Overlap shortened to ${formatG((half * 2) / bar)} bars (not enough audio around the cut).`,
    );
  }
  a.inEnd = a.end + half * a.rate;
  b.inStart = b.start - half * b.rate;
  return { ...none, type: "blend", overlap: half * 2 };
}

/**
 * Fade: the outgoing song fades over `bars` of its bars ending at the switch; the incoming one
 * fades in over half that (at least a beat of its tempo), centred on the switch. They are only
 * audible together while both are quiet.
 */
function fadeLengths(a: DraftSong, b: DraftSong, bars: number): Lengths {
  const fadeOut = Math.min((bars * 4 * 60) / a.effectiveBpm, 0.5 * section(a));
  const fadeIn = Math.min(
    Math.max((bars * 4 * 60) / b.effectiveBpm / 2, 60 / b.effectiveBpm),
    0.5 * section(b),
  );
  const pre = Math.min(fadeIn / 2, b.start / b.rate);
  b.inStart = b.start - pre * b.rate;
  return { type: "fade", overlap: pre, echoLength: 0, fadeOut, fadeIn };
}

function lengths(kind: ResolvedTransition, pair: Pair, warnings: string[]): Lengths {
  const { a, b, bars } = pair;
  const none = { type: kind, overlap: 0, echoLength: 0, fadeOut: 0, fadeIn: 0 };
  switch (kind) {
    case "blend":
    case "filter": {
      const l = overlapLengths(a, b, bars, warnings);
      return l.type === "cut" ? l : { ...l, type: kind };
    }
    case "fade":
      return fadeLengths(a, b, bars);
    case "echo":
      // A long echo smears over the next song: a quarter of the length, 1 to 4 bars.
      return {
        ...none,
        echoLength: (Math.min(Math.max(bars / 4, 1), 4) * 4 * 60) / a.effectiveBpm,
      };
    case "cut":
      return none;
  }
}

export interface Pair {
  readonly a: DraftSong;
  readonly b: DraftSong;
  readonly bars: number;
}

/**
 * Plans the transition from a to b and widens their read ranges for it. Auto is always a
 * plain fade: overlapping two vocals or echoing one song over another sounded garbled.
 */
export function planTransition(
  a: DraftSong,
  b: DraftSong,
  input: TransitionInput | undefined,
  incoming: Analysis,
): DraftTransition {
  const requested: TransitionType = input?.type ?? "auto";
  const bars = Math.trunc(input?.bars ?? 0) || DEFAULT_BARS;
  const beatmatched = Math.abs(a.effectiveBpm - b.effectiveBpm) / b.effectiveBpm < 0.01;
  const kind = requested === "auto" ? "fade" : requested;
  const warnings: string[] = [];
  if ((kind === "blend" || kind === "filter") && !beatmatched) {
    warnings.push(
      "Tempos don't match, so the overlap may sound messy. Echo or cut is usually cleaner here.",
    );
  }
  const keyOk = camelotCompatible(a.camelot, b.camelot);
  const shift = keyOk
    ? null
    : suggestPitch(a.camelot, incoming.key.tonic + b.pitch, incoming.key.mode);
  const l = lengths(kind, { a, b, bars }, warnings);
  return {
    index: a.index,
    requested,
    ...l,
    bars,
    riser: input?.riser ?? false,
    beatmatched,
    switchAt: 0,
    keyOk,
    keyFrom: a.camelot,
    keyTo: b.camelot,
    suggestedPitch: shift === null ? null : b.pitch + shift,
    tempoFrom: round2(a.effectiveBpm),
    tempoTo: round2(b.effectiveBpm),
    warnings,
  };
}
