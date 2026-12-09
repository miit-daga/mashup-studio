/** Second-order IIR sections (RBJ cookbook designs) and the ways the engine runs them. */

export interface Biquad {
  readonly b0: number;
  readonly b1: number;
  readonly b2: number;
  readonly a1: number;
  readonly a2: number;
}

export type FilterKind = "low" | "high" | "band";

/** Pole Q of the two sections of a 4th-order Butterworth filter. */
const BUTTERWORTH4_Q = [0.541_196_1, 1.306_563] as const;
const BUTTERWORTH2_Q = Math.SQRT1_2;

const NUMERATORS: Readonly<
  Record<FilterKind, (cos: number, alpha: number) => readonly [number, number, number]>
> = {
  low: (cos) => [(1 - cos) / 2, 1 - cos, (1 - cos) / 2],
  high: (cos) => [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2],
  band: (_cos, alpha) => [alpha, 0, -alpha],
};

export interface Design {
  readonly kind: FilterKind;
  readonly hz: number;
  readonly q: number;
  readonly sampleRate: number;
}

/** Bilinear transform with the cutoff pre-warped, so it matches scipy's Butterworth sections. */
export function design({ kind, hz, q, sampleRate }: Design): Biquad {
  const w0 = (2 * Math.PI * hz) / sampleRate;
  const cos = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * q);
  const a0 = 1 + alpha;
  const [b0, b1, b2] = NUMERATORS[kind](cos, alpha);
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: (-2 * cos) / a0, a2: (1 - alpha) / a0 };
}

export function butterworth4(kind: "low" | "high", hz: number, sampleRate: number): Biquad[] {
  return BUTTERWORTH4_Q.map((q) => design({ kind, hz, q, sampleRate }));
}

export function butterworth2(kind: "low" | "high", hz: number, sampleRate: number): Biquad[] {
  return [design({ kind, hz, q: BUTTERWORTH2_Q, sampleRate })];
}

/** Filter state (transposed direct form II), kept between calls for block processing. */
export interface BiquadState {
  z1: number;
  z2: number;
}

export const freshState = (): BiquadState => ({ z1: 0, z2: 0 });

/** Runs `count` samples of x through f in place, starting at `first` and stepping by `step`. */
function run(x: Float32Array, f: Biquad, s: BiquadState, span: Span): void {
  let { z1, z2 } = s;
  for (let n = 0, i = span.first; n < span.count; n++, i += span.step) {
    const xi = x[i] ?? 0;
    const y = f.b0 * xi + z1;
    z1 = f.b1 * xi - f.a1 * y + z2;
    z2 = f.b2 * xi - f.a2 * y;
    x[i] = y;
  }
  s.z1 = z1;
  s.z2 = z2;
}

interface Span {
  readonly first: number;
  readonly count: number;
  readonly step: 1 | -1;
}

/** Runs x[from, to) through f in place, oldest sample first. */
export function runForward(
  x: Float32Array,
  f: Biquad,
  s: BiquadState,
  from = 0,
  to = x.length,
): void {
  run(x, f, s, { first: from, count: to - from, step: 1 });
}

function runBackward(x: Float32Array, f: Biquad, s: BiquadState): void {
  run(x, f, s, { first: x.length - 1, count: x.length, step: -1 });
}

/** State a section would hold after a long constant input u, so filtering starts without a jump. */
function steadyState(f: Biquad, u: number): { state: BiquadState; out: number } {
  const gain = (f.b0 + f.b1 + f.b2) / (1 + f.a1 + f.a2);
  const out = gain * u;
  return { state: { z1: out - f.b0 * u, z2: f.b2 * u - f.a2 * out }, out };
}

/** Causal filtering through a cascade, starting from silence (scipy sosfilt). */
export function filterCascade(x: Float32Array, sections: readonly Biquad[]): Float32Array {
  const y = x.slice();
  for (const f of sections) runForward(y, f, freshState());
  return y;
}

function cascadeInPlace(y: Float32Array, sections: readonly Biquad[], backward: boolean): void {
  let u = backward ? (y[y.length - 1] ?? 0) : (y[0] ?? 0);
  for (const f of sections) {
    const { state, out } = steadyState(f, u);
    if (backward) runBackward(y, f, state);
    else runForward(y, f, state);
    u = out;
  }
}

/** Odd extension at both ends, as scipy's filtfilt pads, so the edges do not ring. */
function oddExtend(x: Float32Array, pad: number): Float32Array {
  const n = x.length;
  const y = new Float32Array(n + 2 * pad);
  const first = x[0] ?? 0;
  const last = x[n - 1] ?? 0;
  for (let i = 0; i < pad; i++) {
    y[pad - 1 - i] = 2 * first - (x[i + 1] ?? 0);
    y[pad + n + i] = 2 * last - (x[n - 2 - i] ?? 0);
  }
  y.set(x, pad);
  return y;
}

const FILTFILT_PAD = 1024;

/** Zero-phase filtering: forward then backward through the cascade (scipy sosfiltfilt). */
export function filtfilt(x: Float32Array, sections: readonly Biquad[]): Float32Array {
  const pad = Math.max(0, Math.min(x.length - 1, FILTFILT_PAD));
  const y = oddExtend(x, pad);
  cascadeInPlace(y, sections, false);
  cascadeInPlace(y, sections, true);
  return y.slice(pad, pad + x.length);
}
