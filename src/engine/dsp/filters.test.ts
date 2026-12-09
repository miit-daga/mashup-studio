import { describe, expect, it, vi } from "vitest";
import { rms, SR, sine } from "../test-support/signals";
import { splitBands } from "./bands";
import {
  type Biquad,
  butterworth2,
  butterworth4,
  design,
  filterCascade,
  filtfilt,
  freshState,
  runForward,
} from "./biquad";
import { sweep } from "./sweep";

// Mutation testing instruments every sample loop, which makes these renders far slower.
vi.setConfig({ testTimeout: 300_000 });

/** |H(e^jw)| of a cascade at `hz`. */
function magnitude(sections: readonly Biquad[], hz: number): number {
  const w = (2 * Math.PI * hz) / SR;
  let gain = 1;
  for (const f of sections) {
    const num = [
      f.b0 + f.b1 * Math.cos(w) + f.b2 * Math.cos(2 * w),
      -f.b1 * Math.sin(w) - f.b2 * Math.sin(2 * w),
    ];
    const den = [
      1 + f.a1 * Math.cos(w) + f.a2 * Math.cos(2 * w),
      -f.a1 * Math.sin(w) - f.a2 * Math.sin(2 * w),
    ];
    gain *= Math.hypot(num[0] ?? 0, num[1] ?? 0) / Math.hypot(den[0] ?? 0, den[1] ?? 0);
  }
  return gain;
}

describe("biquad design", () => {
  it.each([
    ["low", 0, 1],
    ["low", 1000, Math.SQRT1_2],
    ["low", 22050, 0],
    ["high", 0, 0],
    ["high", 1000, Math.SQRT1_2],
    ["high", 22050, 1],
    ["band", 1000, 1],
    ["band", 0, 0],
  ] as const)("%s pass at 1 kHz, Q 0.707: gain at %d Hz is %d", (kind, hz, gain) => {
    expect(
      magnitude([design({ kind, hz: 1000, q: Math.SQRT1_2, sampleRate: SR })], hz),
    ).toBeCloseTo(gain, 6);
  });

  it.each([
    [90, 1 / Math.sqrt(1 + 0.5 ** 8)],
    [180, Math.SQRT1_2],
    [360, 1 / Math.sqrt(1 + 2 ** 8)],
  ])("4th-order Butterworth low pass at 180 Hz: gain at %d Hz is %d", (hz, gain) => {
    expect(magnitude(butterworth4("low", 180, SR), hz)).toBeCloseTo(gain, 3);
  });

  it("2nd-order Butterworth high pass is -3 dB at its cutoff", () => {
    expect(magnitude(butterworth2("high", 220, SR), 220)).toBeCloseTo(Math.SQRT1_2, 4);
    expect(magnitude(butterworth4("high", 220, SR), 2200)).toBeCloseTo(1, 4);
  });
});

describe("biquad running", () => {
  const f = design({ kind: "low", hz: 500, q: 2, sampleRate: SR });
  const impulse = Float32Array.from({ length: 64 }, (_, i) => Number(i === 0));

  it("starts an impulse response with b0 and leaves the input alone", () => {
    const y = filterCascade(impulse, [f]);
    expect(y[0]).toBeCloseTo(f.b0, 7);
    expect(y[1]).toBeCloseTo(f.b1 - f.a1 * f.b0, 7);
    expect(impulse[0]).toBe(1);
  });

  it("carries state across blocks", () => {
    const whole = impulse.slice();
    runForward(whole, f, freshState());
    const parts = impulse.slice();
    const s = freshState();
    runForward(parts, f, s, 0, 20);
    runForward(parts, f, s, 20, 64);
    expect([...parts]).toEqual([...whole]);
  });
});

describe("filtfilt", () => {
  const low = butterworth4("low", 180, SR);

  it("passes a constant without edge transients", () => {
    const y = filtfilt(new Float32Array(5000).fill(0.5), low);
    expect(Math.max(...y.map((v) => Math.abs(v - 0.5)))).toBeLessThan(1e-5);
  });

  it("has zero phase: a centred pulse stays centred and symmetric", () => {
    const x = new Float32Array(8001);
    x[4000] = 1;
    const y = filtfilt(x, low);
    const peakAt = y.indexOf(Math.max(...y));
    expect(peakAt).toBe(4000);
    expect(y[3900]).toBeCloseTo(y[4100] ?? 0, 6);
  });

  it("attenuates a tone above the cutoff and keeps one below", () => {
    expect(
      rms(
        { left: filtfilt(sine(1000, 1).left, low), right: new Float32Array(0), sampleRate: SR },
        0.2,
        0.8,
      ),
    ).toBeLessThan(1e-4);
    expect(
      rms(
        { left: filtfilt(sine(60, 1).left, low), right: new Float32Array(0), sampleRate: SR },
        0.2,
        0.8,
      ),
    ).toBeCloseTo(0.5 / Math.SQRT2, 2);
  });

  it("handles a single sample", () => {
    expect([...filtfilt(Float32Array.from([0.3]), low)][0]).toBeCloseTo(0.3, 6);
  });

  it("follows a ramp at both ends (odd extension)", () => {
    const ramp = Float32Array.from({ length: 4000 }, (_, i) => i / 4000);
    const y = filtfilt(ramp, low);
    expect(y[0]).toBeCloseTo(0, 3);
    expect(y[3999]).toBeCloseTo(3999 / 4000, 3);
  });
});

describe("splitBands", () => {
  const mixture = sine(60, 1);
  const high = sine(2000, 1);
  const x = { ...mixture, left: mixture.left.map((v, i) => v + (high.left[i] ?? 0)) };
  const bands = splitBands(x);

  it("reconstructs the input exactly", () => {
    const err = bands.low.left.map((v, i) =>
      Math.abs(v + (bands.high.left[i] ?? 0) - (x.left[i] ?? 0)),
    );
    expect(Math.max(...err)).toBeLessThan(1e-6);
  });

  it("puts the bass in the low band and the rest in the high band", () => {
    const lowOnly = rms(bands.low, 0.2, 0.8);
    expect(lowOnly).toBeCloseTo(0.5 / Math.SQRT2, 2);
    expect(rms(bands.high, 0.2, 0.8)).toBeCloseTo(0.5 / Math.SQRT2, 2);
    expect(rms(splitBands(high).low, 0.2, 0.8)).toBeLessThan(1e-3);
  });
});

describe("sweep", () => {
  const spec = { mode: "HPF24", f0: 40, f1: 2500, resonance: 0.25, xfade: 64 } as const;

  it("filters only the region and blends in at its edges", () => {
    const x = sine(100, 2);
    const before = x.left.slice();
    sweep(x, SR / 2, SR + SR / 2, spec);
    expect(x.left.subarray(0, SR / 2)).toEqual(before.subarray(0, SR / 2));
    expect(x.left[SR / 2]).toBe(before[SR / 2]);
    expect(x.left.subarray(SR + SR / 2)).toEqual(before.subarray(SR + SR / 2));
    expect(rms(x, 1.3, 1.45)).toBeLessThan(0.05);
    expect(rms(x, 0.55, 0.65)).toBeGreaterThan(0.2);
  });

  it("opens a low pass as the cutoff rises", () => {
    const x = sine(3000, 1);
    sweep(x, -100, SR + 100, { ...spec, mode: "LPF24", f0: 250, f1: 18000 });
    expect(rms(x, 0.05, 0.15)).toBeLessThan(0.01);
    expect(rms(x, 0.85, 0.95)).toBeGreaterThan(0.3);
  });

  it("band-passes around the moving centre", () => {
    const x = sine(300, 1);
    sweep(x, 0, SR, { ...spec, mode: "BPF12", f0: 300, f1: 9000, resonance: 0.45 });
    expect(rms(x, 0.02, 0.1)).toBeGreaterThan(0.25);
    expect(rms(x, 0.9, 0.98)).toBeLessThan(0.05);
  });

  it("leaves a region shorter than four crossfades alone", () => {
    const x = sine(100, 0.1);
    const before = x.left.slice();
    sweep(x, 0, 255, spec);
    expect(x.left).toEqual(before);
  });
});
