/**
 * Gain curves applied in place to a per-sample gain array. Sample indices may fall outside
 * the array (a fade that starts before the audio does): only the part inside is written.
 */

type Curve = (t: number) => number;

const clamp = (n: number, i: number): number => Math.max(0, Math.min(n, i));

/** Multiplies g[a, b) by curve(t), t running 0 to 1 over the span; returns the clamped span. */
function shape(g: Float32Array, a: number, b: number, curve: Curve): readonly [number, number] {
  const end = b <= a ? a + 1 : b;
  const ca = clamp(g.length, a);
  const cb = clamp(g.length, end);
  for (let i = ca; i < cb; i++) g[i] = (g[i] ?? 0) * curve((i - a) / (end - a));
  return [ca, cb];
}

function rise(g: Float32Array, a: number, b: number, curve: Curve): void {
  const [ca] = shape(g, a, b, curve);
  g.fill(0, 0, ca);
}

function fall(g: Float32Array, a: number, b: number, curve: Curve): void {
  const [, cb] = shape(g, a, b, curve);
  g.fill(0, cb);
}

/** Silence before a, equal-power rise over [a, b). */
export const fadeIn = (g: Float32Array, a: number, b: number): void => {
  rise(g, a, b, (t) => Math.sin(0.5 * Math.PI * t));
};

/** Equal-power fall over [a, b), silence after. */
export const fadeOut = (g: Float32Array, a: number, b: number): void => {
  fall(g, a, b, (t) => Math.cos(0.5 * Math.PI * t));
};

/** A fade-out you can hear all the way: (1 - t)^2, about -12 dB at the midpoint. */
export const audibleOut = (g: Float32Array, a: number, b: number): void => {
  fall(g, a, b, (t) => (1 - t) ** 2);
};

/** Mirror of audibleOut: 1 - (1 - t)^2. */
export const audibleIn = (g: Float32Array, a: number, b: number): void => {
  rise(g, a, b, (t) => 1 - (1 - t) ** 2);
};

export const linearOut = (g: Float32Array, a: number, b: number): void => {
  fall(g, a, b, (t) => 1 - t);
};

export type GainCurve = (g: Float32Array, a: number, b: number) => void;
