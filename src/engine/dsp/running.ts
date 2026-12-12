/** Sliding-window filters over a signal, each in one pass. */

/** Minimum over the centred window [i - radius, i + radius], edges clamped (monotonic deque). */
export function runningMin(x: Float32Array, radius: number): Float32Array {
  const n = x.length;
  const out = new Float32Array(n);
  const deque = new Int32Array(n);
  let head = 0;
  let tail = 0;
  for (let j = 0; j < n + radius; j++) {
    if (j < n) {
      const v = x[j] ?? 0;
      while (tail > head && (x[deque[tail - 1] ?? 0] ?? 0) >= v) tail--;
      deque[tail++] = j;
    }
    const i = j - radius;
    if (i < 0) continue;
    while ((deque[head] ?? 0) < i - radius) head++;
    out[i] = x[deque[head] ?? 0] ?? 0;
  }
  return out;
}

/** Mean over the centred window of `size` samples, edges mirrored (scipy uniform_filter1d). */
export function runningMean(x: Float32Array, size: number): Float32Array {
  const n = x.length;
  const half = Math.floor(size / 2);
  const at = (i: number): number => {
    const r = i < 0 ? -i - 1 : i;
    return x[r < n ? r : 2 * n - r - 1] ?? 0;
  };
  const out = new Float32Array(n);
  let sum = 0;
  for (let i = -half; i < size - half; i++) sum += at(i);
  for (let i = 0; i < n; i++) {
    out[i] = sum / size;
    sum += at(i + size - half) - at(i - half);
  }
  return out;
}
