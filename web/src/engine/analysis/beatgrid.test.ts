import { describe, expect, it } from "vitest";
import {
  type BeatGrid,
  beatGrid,
  bestCandidate,
  combScore,
  fitPeriod,
  medianSmooth,
  onTheKick,
  peakOffsets,
  refine,
} from "./beatgrid";

const SR = 22_050;

/** Gaussian bumps (sd 1.5 frames) centred on each of `centres`. */
function bumps(length: number, centres: readonly number[], height = 1): Float64Array {
  const env = new Float64Array(length);
  centres.forEach((c) => {
    for (let i = Math.max(0, Math.floor(c - 8)); i < Math.min(length, c + 8); i++) {
      env[i] = (env[i] ?? 0) + height * Math.exp(-0.5 * ((i - c) / 1.5) ** 2);
    }
  });
  return env;
}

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

describe("comb fit", () => {
  const env = bumps(5000, pulse(17, 50.3, 5000));

  it("finds the phase of a pulse folded at its period", () => {
    expect(combScore(env, 50.3).phase).toBeCloseTo(17, 0);
  });

  it("scores the right period above a wrong one", () => {
    expect(combScore(env, 50.3).strength).toBeGreaterThan(10);
    expect(combScore(env, 50.3).strength).toBeGreaterThan(2 * combScore(env, 53).strength);
  });

  it("finds a peak that wraps around the end of the period", () => {
    const { phase } = combScore(bumps(5000, pulse(50, 50.3, 5000)), 50.3);
    const circular = Math.abs(((((phase - 50 + 25.15) % 50.3) + 50.3) % 50.3) - 25.15);
    expect(circular).toBeLessThan(0.3);
  });

  it("refines a rough period to a hundredth of a frame", () => {
    const fit = fitPeriod(bumps(40_000, pulse(20, 86.37, 40_000)), 84.5);
    expect(fit.period).toBeCloseTo(86.37, 2);
    expect(fit.phase).toBeCloseTo(20, 0);
  });
});

describe("nudging beats onto onsets", () => {
  const env = bumps(400, [100.3, 200, 300], 1);

  it("measures the offset to the nearby peak with sub-frame precision", () => {
    const [offset] = peakOffsets(env, [98], 6);
    expect(offset).toBeCloseTo(2.3, 1);
  });

  it.each([
    ["no onset nearby", 150],
    ["peak at the window edge", 107],
    ["window clipped at the start", 0],
    ["window before the start", -20],
    ["window past the end", 500],
  ])("gives NaN with %s", (_name, frame) => {
    expect(peakOffsets(env, [frame], 6)).toEqual([Number.NaN]);
  });

  it("ignores peaks below twice the median", () => {
    const flat = Float64Array.from(
      { length: 400 },
      (_, i) => 1 + 0.4 * Math.exp(-0.5 * ((i - 200) / 1.5) ** 2),
    );
    expect(peakOffsets(flat, [199], 6)).toEqual([Number.NaN]);
  });

  it("median-smooths with the end values repeated", () => {
    expect(medianSmooth([1, 9, 2, 8, 3], 3)).toEqual([1, 2, 8, 3, 3]);
  });

  it("moves every beat onto its onset and reports full quality", () => {
    const truth = pulse(30.4, 40, 400);
    const result = refine(bumps(400, truth), pulse(29, 40, 400), 6);
    expect(result.quality).toBe(1);
    expect(Math.max(...result.frames.map((f, i) => Math.abs(f - (truth[i] ?? 0))))).toBeLessThan(
      0.1,
    );
  });

  it("fills a missing onset from its neighbours", () => {
    const truth = pulse(30, 40, 400).filter((f) => f !== 150);
    const result = refine(
      bumps(
        400,
        truth.map((f) => f + 2),
      ),
      pulse(30, 40, 400),
      6,
    );
    expect(result.frames[3]).toBeCloseTo(152, 0);
    expect(result.quality).toBeCloseTo(0.9, 9);
  });

  it("leaves the grid alone when fewer than 4 beats have an onset", () => {
    const frames = [20, 60, 100, 140, 180];
    const result = refine(bumps(400, [62, 102, 142]), frames, 6);
    expect(result).toEqual({ frames, quality: 0.6 });
  });

  it("scores an empty grid as quality 0", () => {
    expect(refine(env, [], 6).quality).toBe(0);
  });
});

describe("half-beat check", () => {
  const frames = pulse(20, 60, 800);
  const offbeats = frames.slice(0, -1).map((f) => f + 30);

  it("moves the grid onto kicks that sit between the beats", () => {
    const kick = bumps(800, offbeats);
    const beat = bumps(800, [...frames, ...offbeats]);
    const moved = onTheKick(frames, kick, beat, 6);
    expect(moved).toHaveLength(offbeats.length);
    expect(Math.max(...moved.map((f, i) => Math.abs(f - (offbeats[i] ?? 0))))).toBeLessThan(0.1);
  });

  it("keeps a grid whose beats carry the kick", () => {
    expect(onTheKick(frames, bumps(800, frames), bumps(800, frames), 6)).toBe(frames);
  });

  it("does not judge grids of 8 beats or fewer", () => {
    const short = frames.slice(0, 8);
    expect(onTheKick(short, bumps(800, offbeats), bumps(800, offbeats), 6)).toBe(short);
  });
});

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

  it("keeps the grid when tracking is no better", () => {
    const env = bumps(
      3000,
      pulse(10, 100, 3000).filter((_, k) => k % 3 === 0),
    );
    expect(bestCandidate(env, 100, 10, 6).method).toBe("grid");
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
