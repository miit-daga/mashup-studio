import { describe, expect, it } from "vitest";
import { type BeatGrid, beatGrid } from "./beatgrid";

const SR = 22_050;

const pulse = (first: number, period: number, length: number): number[] =>
  Array.from({ length: Math.ceil((length - first) / period) }, (_, k) => first + k * period);

/** Decaying 80 Hz thumps at the given times, like a bare kick drum. */
function clickTrack(times: readonly number[], seconds: number): Float32Array {
  const x = new Float32Array(Math.floor(seconds * SR));
  times.forEach((t) => {
    const thump = Float32Array.from(
      { length: 2000 },
      (_, j) => Math.sin((2 * Math.PI * 80 * j) / SR) * Math.exp((-j / SR) * 30),
    );
    x.set(thump.subarray(0, x.length - Math.floor(t * SR)), Math.floor(t * SR));
  });
  return x;
}

/** Beat times whose tempo glides linearly from `from` to `to` BPM over `seconds`. */
function glide(from: number, to: number, seconds: number): number[] {
  const times = [0.5];
  let t = 0.5;
  while (t < seconds - 1) {
    t += 60 / (from + ((to - from) * t) / seconds);
    times.push(t);
  }
  return times;
}

const nearestError = (truth: readonly number[], t: number): number =>
  Math.min(...truth.map((v) => Math.abs(v - t)));

function medianError(found: BeatGrid, truth: readonly number[]): number {
  const errors = found.beats.map((b) => nearestError(truth, b)).sort((a, b) => a - b);
  return errors[Math.floor(errors.length / 2)] ?? Number.POSITIVE_INFINITY;
}

describe("beat grid", () => {
  it("fits a steady pulse exactly", () => {
    const truth = pulse(0.4, 60 / 123, 20);
    const found = beatGrid(clickTrack(truth, 20), SR);
    expect(found.method).toBe("grid");
    expect(found.bpm).toBeCloseTo(123, 1);
    expect(medianError(found, truth)).toBeLessThan(0.004);
  });

  it("falls back to tracked beats when the tempo glides", () => {
    const truth = glide(90, 150, 40);
    const found = beatGrid(clickTrack(truth, 40), SR);
    expect(found.method).toBe("tracked");
    expect(medianError(found, truth)).toBeLessThan(0.01);
    expect(found.quality).toBeGreaterThan(0.6);
  });

  it("finds the beat when the first click comes late in its period", () => {
    const truth = pulse(0.47, 60 / 123, 20);
    const found = beatGrid(clickTrack(truth, 20), SR);
    expect(found.bpm).toBeCloseTo(123, 1);
    expect(medianError(found, truth)).toBeLessThan(0.004);
  });

  it("puts a beat where a click is missing, from its neighbours", () => {
    const truth = pulse(0.4, 0.5, 20);
    const missing = truth[20] ?? 0;
    const found = beatGrid(
      clickTrack(
        truth.filter((t) => t !== missing),
        20,
      ),
      SR,
    );
    expect(nearestError(found.beats, missing)).toBeLessThan(0.005);
    expect(found.quality).toBeLessThan(1);
  });

  it("returns no beats for silence", () => {
    expect(beatGrid(new Float32Array(SR * 3), SR)).toEqual({
      beats: [],
      bpm: 120,
      method: "none",
      quality: 0,
    });
  });
});
