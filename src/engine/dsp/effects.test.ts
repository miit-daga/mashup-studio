import { describe, expect, it, vi } from "vitest";
import { rms, SR, sine } from "../test-support/signals";
import type { Stereo } from "../types";
import { echoTail, feedbackDelay, riser } from "./effects";
import { gaussian, uniform } from "./noise";
import { reverb } from "./reverb";
import { addInto, mapChannels, padEnd, peak, scaleInPlace, silence, sliceStereo } from "./stereo";

// Mutation testing instruments every sample loop, which makes these renders far slower.
vi.setConfig({ testTimeout: 300_000 });

const impulse = (n: number): Stereo => {
  const s = silence(n);
  s.left[0] = 1;
  s.right[0] = 1;
  return s;
};

const firstNonZero = (x: Float32Array): number => x.findIndex((v) => Math.abs(v) > 1e-9);

describe("feedbackDelay", () => {
  it("repeats an impulse every delay, each repeat `feedback` times the last", () => {
    const y = feedbackDelay(impulse(400), 100 / SR, 0.45).left;
    expect([y[0], y[100], y[200], y[300]]).toEqual([0, 1, 0.45, 0.45 * 0.45].map(Math.fround));
    expect(y[150]).toBe(0);
  });
});

describe("reverb", () => {
  const params = { roomSize: 0.75, damping: 0.45, wetLevel: 0.35, dryLevel: 0.8, width: 1 };
  const out = reverb(impulse(SR), params);

  it("passes the dry signal at twice the dry level", () => {
    expect(out.left[0]).toBeCloseTo(1.6, 6);
  });

  it("brings the wet tail in after the shortest comb, slightly later on the right", () => {
    expect(firstNonZero(out.left.subarray(1)) + 1).toBe(1116);
    expect(firstNonZero(out.right.subarray(1)) + 1).toBe(1139);
  });

  it("decays", () => {
    expect(rms(out, 0.05, 0.15)).toBeGreaterThan(rms(out, 0.85, 0.95) * 5);
  });

  it("mixes the channels' tails by width", () => {
    const narrow = reverb(impulse(4000), { ...params, width: 0 });
    expect(narrow.left.subarray(1)).toEqual(narrow.right.subarray(1));
  });

  it("scales with the wet level", () => {
    const dry = reverb(impulse(4000), { ...params, wetLevel: 0 });
    expect(firstNonZero(dry.left.subarray(1))).toBe(-1);
  });
});

describe("echoTail", () => {
  const beat = 0.5;
  const src = sine(1000, beat);
  const tail = echoTail(src, beat, 2);

  it("lasts the source plus the tail", () => {
    expect(tail.left).toHaveLength(src.left.length + 2 * SR);
  });

  it("starts from silence and ends in silence", () => {
    expect(tail.left[0]).toBe(0);
    expect(rms(tail, 2.45, 2.5)).toBeLessThan(rms(tail, 0.6, 0.9) / 10);
    expect(tail.left[tail.left.length - 1]).toBeCloseTo(0, 6);
  });

  it("repeats the beat three quarters of a beat later", () => {
    expect(rms(tail, 0.4, 0.45)).toBeGreaterThan(0.1);
    expect(rms(tail, 0.1, 0.3)).toBeLessThan(0.01);
  });

  it("drops the bass through its high pass", () => {
    const bass = echoTail(sine(60, beat), beat, 1);
    expect(rms(bass, 0.4, 0.6)).toBeLessThan(rms(tail, 0.4, 0.6) / 4);
  });
});

describe("riser", () => {
  const r = riser({ length: 2, seed: 1, sampleRate: SR });

  it("builds for `length` then rings out for 1.5 s", () => {
    expect(r.tail).toBe(1.5 * SR);
    expect(r.audio.left).toHaveLength(2 * SR + r.tail);
  });

  it("peaks at -22 dB RMS at the end of the build", () => {
    const level = Math.sqrt((rms(r.audio, 1.75, 2) ** 2 + rmsRight(r.audio, 1.75, 2) ** 2) / 2);
    expect(20 * Math.log10(level)).toBeCloseTo(-22, 1);
    expect(rms(r.audio, 0.1, 0.3)).toBeLessThan(rms(r.audio, 1.7, 1.9) / 10);
  });

  it("is the same for a seed and different across seeds", () => {
    expect(riser({ length: 0.5, seed: 1, sampleRate: SR }).audio.left).toEqual(
      riser({ length: 0.5, seed: 1, sampleRate: SR }).audio.left,
    );
    expect(riser({ length: 0.5, seed: 2, sampleRate: SR }).audio.left[1000]).not.toBe(
      riser({ length: 0.5, seed: 1, sampleRate: SR }).audio.left[1000],
    );
  });

  it("takes a level", () => {
    const quiet = riser({ length: 1, seed: 0, sampleRate: SR, levelDb: -40 });
    const loud = riser({ length: 1, seed: 0, sampleRate: SR });
    expect(20 * Math.log10(peak(loud.audio) / peak(quiet.audio))).toBeCloseTo(18, 3);
  });
});

function rmsRight(audio: Stereo, t0: number, t1: number): number {
  return rms({ ...audio, left: audio.right }, t0, t1);
}

describe("noise", () => {
  it("repeats for a seed and stays in [0, 1)", () => {
    const a = uniform(5);
    const b = uniform(5);
    const values = Array.from({ length: 1000 }, () => a());
    expect(values).toEqual(Array.from({ length: 1000 }, () => b()));
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThan(1);
    expect(values.reduce((s, v) => s + v, 0) / 1000).toBeCloseTo(0.5, 1);
  });

  it("makes standard normal samples, odd lengths included", () => {
    const g = gaussian(3, 20001);
    const mean = g.reduce((s, v) => s + v, 0) / g.length;
    const sd = Math.sqrt(g.reduce((s, v) => s + (v - mean) ** 2, 0) / g.length);
    expect(mean).toBeCloseTo(0, 1);
    expect(sd).toBeCloseTo(1, 1);
    expect(g).toHaveLength(20001);
    expect(g[20000]).not.toBe(0);
  });
});

describe("stereo helpers", () => {
  const x: Stereo = {
    left: Float32Array.from([1, 2, 3, 4]),
    right: Float32Array.from([-1, -2, -3, -4]),
    sampleRate: SR,
  };

  it("slices with clamping", () => {
    expect([...sliceStereo(x, -2, 2).left]).toEqual([1, 2]);
    expect([...sliceStereo(x, 3, 9).right]).toEqual([-4]);
    expect(sliceStereo(x, 3, 1).left).toHaveLength(0);
  });

  it("mixes into a buffer at an offset, dropping what falls outside", () => {
    const target = silence(4);
    addInto(target, -1, x);
    addInto(target, 3, x);
    expect([...target.left]).toEqual([2, 3, 4, 1]);
    expect([...target.right]).toEqual([-2, -3, -4, -1]);
  });

  it("pads, scales, maps and measures", () => {
    const y = padEnd(x, 2);
    scaleInPlace(y, 0.5);
    expect([...y.left]).toEqual([0.5, 1, 1.5, 2, 0, 0]);
    expect(peak(y)).toBe(2);
    expect([...mapChannels(x, (ch) => ch.slice(1, 2)).right]).toEqual([-2]);
    expect(silence(-3).left).toHaveLength(0);
    expect(silence(2.7, 8000)).toMatchObject({ sampleRate: 8000 });
  });
});
