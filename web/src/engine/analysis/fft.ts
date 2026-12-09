import { f64 } from "./series";

/**
 * Radix-2 FFT of a real frame. A real frame of N samples is packed into N/2 complex values
 * (even samples real, odd samples imaginary), transformed with an iterative complex FFT and
 * then split, which halves the work of a plain complex transform.
 */
export interface RealFft {
  readonly size: number;
  /** Writes bins 0..size/2 of the spectrum of `input` (length `size`) into `re` and `im`. */
  transform(input: Float64Array, re: Float64Array, im: Float64Array): void;
}

function bitReversal(n: number): Float64Array {
  const bits = Math.log2(n);
  const table = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    table[i] = r;
  }
  return table;
}

interface Twiddles {
  readonly cos: Float64Array;
  readonly sin: Float64Array;
}

function twiddles(n: number): Twiddles {
  const cos = new Float64Array(n);
  const sin = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    cos[k] = Math.cos((-2 * Math.PI * k) / n);
    sin[k] = Math.sin((-2 * Math.PI * k) / n);
  }
  return { cos, sin };
}

/**
 * In-place iterative complex FFT of length m on bit-reversed input; `tw` holds the twiddles of
 * length m. Butterflies sharing a twiddle run in the inner loop so each twiddle is read once.
 */
function complexFft(re: Float64Array, im: Float64Array, m: number, tw: Twiddles): void {
  for (let len = 2; len <= m; len <<= 1) {
    const half = len >> 1;
    const step = m / len;
    for (let k = 0; k < half; k++) {
      const wr = f64(tw.cos, k * step);
      const wi = f64(tw.sin, k * step);
      for (let a = k; a < m; a += len) {
        const b = a + half;
        const br = f64(re, b);
        const bi = f64(im, b);
        const tr = br * wr - bi * wi;
        const ti = br * wi + bi * wr;
        const ar = f64(re, a);
        const ai = f64(im, a);
        re[b] = ar - tr;
        im[b] = ai - ti;
        re[a] = ar + tr;
        im[a] = ai + ti;
      }
    }
  }
}

export function realFft(size: number): RealFft {
  if (size < 4 || !Number.isInteger(Math.log2(size))) {
    throw new RangeError(`FFT size must be a power of two >= 4, got ${String(size)}`);
  }
  const m = size / 2;
  const order = bitReversal(m);
  const inner = twiddles(m);
  const outer = twiddles(size);
  const zr = new Float64Array(m);
  const zi = new Float64Array(m);

  function transform(input: Float64Array, re: Float64Array, im: Float64Array): void {
    for (let k = 0; k < m; k++) {
      const j = f64(order, k);
      zr[j] = f64(input, 2 * k);
      zi[j] = f64(input, 2 * k + 1);
    }
    complexFft(zr, zi, m, inner);
    for (let k = 0; k <= m; k++) {
      const a = k % m;
      const b = (m - k) % m;
      const er = 0.5 * (f64(zr, a) + f64(zr, b));
      const ei = 0.5 * (f64(zi, a) - f64(zi, b));
      const or = 0.5 * (f64(zi, a) + f64(zi, b));
      const oi = -0.5 * (f64(zr, a) - f64(zr, b));
      const wr = f64(outer.cos, k);
      const wi = f64(outer.sin, k);
      re[k] = er + or * wr - oi * wi;
      im[k] = ei + or * wi + oi * wr;
    }
  }

  return { size, transform };
}
