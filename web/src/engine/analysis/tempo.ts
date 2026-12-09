import { at, f64, mean, parabolicOffset, std } from "./series";

const MIN_BPM = 40;
const MAX_BPM = 240;
/** Tempo prior: log-normal around 120 BPM, one octave wide (librosa's default). */
const PRIOR_BPM = 120;

const prior = (bpm: number): number => Math.exp(-0.5 * Math.log2(bpm / PRIOR_BPM) ** 2);

/**
 * Rough beat period in envelope frames: the autocorrelation lag with the highest score after
 * weighting by the tempo prior. Only has to land within a few percent of the true period
 * (and on the right octave); the comb fit does the rest. 0 when the envelope has no pulse.
 */
export function roughPeriod(env: Float64Array, fps: number): number {
  const m = mean(env);
  const x = env.map((v) => v - m);
  const minLag = Math.max(1, Math.floor((60 * fps) / MAX_BPM));
  const maxLag = Math.min(x.length - 1, Math.ceil((60 * fps) / MIN_BPM));
  if (maxLag <= minLag) return 0;
  const scores = new Float64Array(maxLag + 2);
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    for (let i = 0; i + lag < x.length; i++) sum += f64(x, i) * f64(x, i + lag);
    scores[lag] = (sum / (x.length - lag)) * prior((60 * fps) / lag);
  }
  let best = minLag;
  for (let lag = minLag + 1; lag < maxLag; lag++)
    if (f64(scores, lag) > f64(scores, best)) best = lag;
  if (f64(scores, best) <= 0) return 0;
  return best + parabolicOffset(f64(scores, best - 1), f64(scores, best), f64(scores, best + 1));
}

const TIGHTNESS = 100;

/** Onset envelope smoothed by a narrow Gaussian (sd = period / 32), in units of its deviation. */
function localScore(env: Float64Array, period: number): Float64Array {
  const half = Math.round(period);
  const kernel = Float64Array.from({ length: 2 * half + 1 }, (_, j) =>
    Math.exp(-0.5 * (((j - half) * 32) / period) ** 2),
  );
  const scale = std(env) + 1e-9;
  const out = new Float64Array(env.length);
  for (let i = 0; i < env.length; i++) {
    let sum = 0;
    const lo = Math.max(0, i - half);
    const hi = Math.min(env.length - 1, i + half);
    for (let j = lo; j <= hi; j++) sum += f64(env, j) * f64(kernel, j - i + half);
    out[i] = sum / scale;
  }
  return out;
}

interface Path {
  readonly score: Float64Array;
  readonly back: Float64Array;
}

/** Dynamic programme: each beat's best predecessor 0.5 to 2 periods back, penalising tempo change. */
function bestPaths(local: Float64Array, period: number): Path {
  const minGap = Math.round(period / 2);
  const maxGap = Math.round(2 * period);
  const penalty = Float64Array.from(
    { length: maxGap + 1 },
    (_, gap) => -TIGHTNESS * Math.log(Math.max(gap, 1) / period) ** 2,
  );
  const score = new Float64Array(local.length);
  const back = new Float64Array(local.length).fill(-1);
  for (let i = 0; i < local.length; i++) {
    // A predecessor before the start scores only its tempo penalty, so a chain may begin anywhere.
    let best = Number.NEGATIVE_INFINITY;
    for (let gap = minGap; gap <= maxGap; gap++) {
      const j = i - gap;
      const s = (j >= 0 ? f64(score, j) : 0) + f64(penalty, gap);
      if (s > best) {
        best = s;
        back[i] = Math.max(j, -1);
      }
    }
    score[i] = f64(local, i) + best;
  }
  return { score, back };
}

/** Last local maximum of the cumulative score above half the median of all local maxima. */
function lastBeat(score: Float64Array): number {
  const peaks: number[] = [];
  for (let i = 1; i < score.length - 1; i++) {
    if (f64(score, i) > f64(score, i - 1) && f64(score, i) >= f64(score, i + 1)) peaks.push(i);
  }
  const sorted = peaks.map((i) => f64(score, i)).sort((a, b) => a - b);
  const threshold = 0.5 * at(sorted, Math.floor(sorted.length / 2));
  return peaks.findLast((i) => f64(score, i) >= threshold) ?? score.length - 1;
}

/** Trims beats at either end that fall in near-silence (intros and fade-outs). */
function trim(beats: number[], local: Float64Array): number[] {
  const rms = Math.sqrt(mean(beats.map((b) => f64(local, b) ** 2)));
  const strong = (b: number): boolean => f64(local, b) >= 0.5 * rms;
  const first = beats.findIndex(strong);
  const last = beats.findLastIndex(strong);
  return beats.slice(first, last + 1);
}

/**
 * Beat frames tracked by dynamic programming (Ellis 2007, as in librosa.beat.beat_track).
 * Follows tempo changes that a single comb period cannot; used only as the fallback grid.
 */
export function trackBeats(env: Float64Array, period: number): number[] {
  const local = localScore(env, period);
  const { score, back } = bestPaths(local, period);
  const beats: number[] = [];
  for (let i = lastBeat(score); i >= 0; i = f64(back, i)) beats.push(i);
  return trim(beats.toReversed(), local);
}
