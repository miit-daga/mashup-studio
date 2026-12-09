import type { Stereo } from "../types";

/**
 * Time stretch by WSOLA (waveform-similarity overlap-add) and pitch shift by stretching then
 * resampling. Every frame is read from its ideal input position, rate * output position, plus a
 * small search offset, so errors never accumulate: beats stay within a few ms of where they
 * belong however long the song is.
 */

const FRAME = 2048;
const HOP = 512;
/** Search range in samples (4.4 ms). It bounds how far any beat can move. */
const TOLERANCE = 192;
/** The coarse search runs on an 8x decimated mono copy, then refines at full rate. */
const DECIMATE = 8;
const PAD = FRAME + TOLERANCE + 4 * DECIMATE;

const WINDOW = Float32Array.from(
  { length: FRAME },
  (_, j) => 0.5 - 0.5 * Math.cos((2 * Math.PI * j) / FRAME),
);

interface Source {
  readonly left: Float32Array;
  readonly right: Float32Array;
  readonly mono: Float32Array;
  readonly coarse: Float32Array;
}

/** Copies with PAD zeros on both sides, so frames that reach past the ends read silence. */
function prepare(audio: Stereo): Source {
  const n = audio.left.length;
  const padded = (ch: Float32Array): Float32Array => {
    const out = new Float32Array(n + 2 * PAD);
    out.set(ch, PAD);
    return out;
  };
  const left = padded(audio.left);
  const right = padded(audio.right);
  const mono = left.map((v, i) => 0.5 * (v + (right[i] ?? 0)));
  const coarse = new Float32Array(Math.floor(mono.length / DECIMATE));
  for (let i = 0; i < coarse.length; i++) {
    let s = 0;
    for (let j = 0; j < DECIMATE; j++) s += mono[i * DECIMATE + j] ?? 0;
    coarse[i] = s;
  }
  return { left, right, mono, coarse };
}

function dot(x: Float32Array, a: number, b: number, length: number): number {
  let s = 0;
  for (let t = 0; t < length; t++) s += (x[a + t] ?? 0) * (x[b + t] ?? 0);
  return s;
}

interface Search {
  readonly x: Float32Array;
  readonly scale: number;
  readonly from: number;
  readonly to: number;
  readonly step: number;
  /** Samples compared, at the search's own rate. */
  readonly length: number;
}

/** Offset in [from, to] whose frame best matches the natural continuation. */
function searchOffset(s: Search, nominal: number, continuation: number): number {
  const b = Math.round(continuation / s.scale);
  let best = s.from;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (let d = s.from; d <= s.to; d += s.step) {
    const score = dot(s.x, Math.round((nominal + d) / s.scale), b, s.length);
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}

function bestOffset(src: Source, nominal: number, continuation: number): number {
  const coarse = searchOffset(
    {
      x: src.coarse,
      scale: DECIMATE,
      from: -TOLERANCE,
      to: TOLERANCE,
      step: DECIMATE,
      length: FRAME / DECIMATE,
    },
    nominal,
    continuation,
  );
  const fine: Search = {
    x: src.mono,
    scale: 1,
    from: Math.max(-TOLERANCE, coarse - DECIMATE),
    to: Math.min(TOLERANCE, coarse + DECIMATE),
    step: 1,
    // The refinement only has to place the waveform within one coarse step.
    length: FRAME / 2,
  };
  return searchOffset(fine, nominal, continuation);
}

/** WSOLA to exactly `length` output samples; output sample t plays input sample t * rate. */
function wsola(audio: Stereo, rate: number, length: number): Stereo {
  const src = prepare(audio);
  const outL = new Float32Array(length + FRAME);
  const outR = new Float32Array(length + FRAME);
  const weight = new Float32Array(length + FRAME);
  const frames = Math.ceil((length + FRAME / 2) / HOP);
  let previous = Number.NaN;
  for (let k = 0; k <= frames; k++) {
    // Frame k is centred on output sample k * HOP; out arrays are shifted by FRAME / 2.
    const nominal = PAD + Math.round(k * HOP * rate) - FRAME / 2;
    const start = k === 0 ? nominal : nominal + bestOffset(src, nominal, previous + HOP);
    const at = k * HOP;
    for (let j = 0; j < FRAME; j++) {
      const w = WINDOW[j] ?? 0;
      outL[at + j] = (outL[at + j] ?? 0) + w * (src.left[start + j] ?? 0);
      outR[at + j] = (outR[at + j] ?? 0) + w * (src.right[start + j] ?? 0);
      weight[at + j] = (weight[at + j] ?? 0) + w;
    }
    previous = start;
  }
  const finish = (ch: Float32Array): Float32Array => {
    const out = new Float32Array(length);
    for (let i = 0; i < length; i++) {
      out[i] = (ch[i + FRAME / 2] ?? 0) / Math.max(weight[i + FRAME / 2] ?? 0, 1e-3);
    }
    return out;
  };
  return { left: finish(outL), right: finish(outR), sampleRate: audio.sampleRate };
}

/** Catmull-Rom read of x at fractional position pos. */
function cubicAt(x: Float32Array, pos: number): number {
  const k = Math.floor(pos);
  const f = pos - k;
  const y0 = x[k - 1] ?? 0;
  const y1 = x[k] ?? 0;
  const y2 = x[k + 1] ?? 0;
  const y3 = x[k + 2] ?? 0;
  const c1 = 0.5 * (y2 - y0);
  const c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3;
  const c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2);
  return ((c3 * f + c2) * f + c1) * f + y1;
}

/** Reads the audio `factor` times faster: the result is shorter and higher by that factor. */
export function resample(audio: Stereo, factor: number, length: number): Stereo {
  const read = (ch: Float32Array): Float32Array => {
    const out = new Float32Array(length);
    for (let i = 0; i < length; i++) out[i] = cubicAt(ch, i * factor);
    return out;
  };
  return { left: read(audio.left), right: read(audio.right), sampleRate: audio.sampleRate };
}

/** Plays `rate` times faster (1.05 = 5% faster) and `semitones` higher, keeping the other fixed. */
export function stretch(audio: Stereo, rate: number, semitones: number): Stereo {
  if (Math.abs(rate - 1) < 1e-6 && semitones === 0) return audio;
  const length = Math.round(audio.left.length / rate);
  if (semitones === 0) return wsola(audio, rate, length);
  const factor = 2 ** (semitones / 12);
  const longer = wsola(audio, rate / factor, Math.ceil(length * factor) + 4);
  return resample(longer, factor, length);
}
