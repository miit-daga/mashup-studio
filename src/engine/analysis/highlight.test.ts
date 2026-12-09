import { describe, expect, it } from "vitest";
import { makeStructuredSong } from "../test-support/synth";
import { barFeatures, pickHighlight } from "./highlight";
import { analyze } from "./index";
import type { ChromaFrames } from "./key";

interface Part {
  readonly bars: number;
  /** Bar loudness, dB. */
  readonly db: number;
  /** Root pitch class of each bar's major triad, repeating. */
  readonly roots: readonly number[];
}

type Bars = Parameters<typeof pickHighlight>[0];

/** A major triad's chroma, zero mean and unit length like a bar's (a triad's mean is 3/12). */
function triad(root: number): Float64Array {
  const centred = Array.from({ length: 12 }, (_, c) =>
    [0, 4, 7].includes((c - root + 12) % 12) ? 0.75 : -0.25,
  );
  const norm = Math.hypot(...centred);
  return Float64Array.from(centred, (v) => v / norm);
}

/** Bar features of a song made of `parts`, bars of `barSeconds` from 0.5 s. */
function barsOf(parts: readonly Part[], barSeconds = 2): Bars {
  const flat = parts.flatMap((part) =>
    Array.from({ length: part.bars }, (_, b) => ({
      db: part.db,
      root: part.roots[b % part.roots.length] ?? 0,
    })),
  );
  const starts = flat.map((_, i) => 0.5 + i * barSeconds);
  return {
    starts,
    ends: starts.map((s) => s + barSeconds),
    energy: flat.map((bar) => bar.db),
    chroma: flat.map((bar) => triad(bar.root)),
  };
}

const durationOf = (bars: Bars): number => (bars.ends.at(-1) ?? 0) + 0.5;

const INTRO: Part = { bars: 4, db: -30, roots: [0] };
const VERSE: Part = { bars: 16, db: -24, roots: [0, 5, 0, 7] };
const CHORUS: Part = { bars: 16, db: -14, roots: [9, 5, 0, 7] };

describe("pickHighlight", () => {
  it("picks a chorus over the quiet verses", () => {
    const bars = barsOf([INTRO, VERSE, CHORUS, VERSE, CHORUS, INTRO]);
    const found = pickHighlight(bars, durationOf(bars));
    // Chorus 1 starts on bar 20 (40.5 s), chorus 2 on bar 52 (104.5 s); 16 bars of 2 s each.
    expect([40.5, 104.5]).toContain(found?.start);
    expect((found?.end ?? 0) - (found?.start ?? 0)).toBe(32);
  });

  it("prefers a repeated chorus to a slightly louder part heard once", () => {
    const bridge: Part = { bars: 16, db: -12, roots: [2, 4, 11, 1] };
    const bars = barsOf([INTRO, CHORUS, VERSE, CHORUS, bridge, INTRO]);
    const found = pickHighlight(bars, durationOf(bars));
    expect([8.5, 72.5]).toContain(found?.start);
  });

  it("starts on a phrase (every 4 bars from the first downbeat) when nothing else differs", () => {
    const bars = barsOf([{ bars: 40, db: -14, roots: [0, 5, 7, 0] }]);
    const found = pickHighlight(bars, durationOf(bars));
    expect(((found?.start ?? 0) - 0.5) / 2).toBe(4);
  });

  it("keeps clear of the first and last five seconds", () => {
    const loudStart: Part = { bars: 2, db: 0, roots: [0, 5] };
    const bars = barsOf([loudStart, VERSE, loudStart]);
    const duration = durationOf(bars);
    const found = pickHighlight(bars, duration);
    expect(found?.start).toBeGreaterThanOrEqual(5);
    expect(found?.end).toBeLessThanOrEqual(duration - 5);
  });

  it("shortens the part for a short song", () => {
    const bars = barsOf([{ bars: 19, db: -14, roots: [0, 5, 7, 0] }]);
    const found = pickHighlight(bars, durationOf(bars));
    expect((found?.end ?? 0) - (found?.start ?? 0)).toBe(24);
  });

  it.each([
    ["no bars", barsOf([])],
    ["a 20 s song", barsOf([{ bars: 10, db: -14, roots: [0] }])],
  ])("finds nothing in %s", (_label, bars) => {
    expect(pickHighlight(bars, durationOf(bars))).toBeNull();
  });
});

describe("highlight length", () => {
  it.each([
    [2, 16],
    [(60 / 90) * 4, 12],
    [(60 / 170) * 4, 16],
    [4, 8],
    [6, 8],
  ])("a bar of %f s gives a part of %i bars, about 30 s of whole phrases", (barSeconds, length) => {
    const bars = barsOf([{ bars: 64, db: -14, roots: [0, 5, 7, 0] }], barSeconds);
    const found = pickHighlight(bars, durationOf(bars));
    expect(((found?.end ?? 0) - (found?.start ?? 0)) / barSeconds).toBeCloseTo(length, 2);
  });
});

/** C, E and G strong, the other pitch classes faint. */
const C_MAJOR = Array.from({ length: 12 }, (_, c) => ([0, 4, 7].includes(c) ? 1 : 0.1));

describe("barFeatures", () => {
  const chroma: ChromaFrames = { frames: 100, data: new Float64Array(1200).fill(1), hop: 0.1 };

  it("makes one bar per pair of downbeats, from the detected bar phase", () => {
    const beats = Array.from({ length: 14 }, (_, i) => 0.5 * i);
    const signal = new Float32Array(10 * 1000).fill(0.5);
    const bars = barFeatures({ signal, sampleRate: 1000, beats, downbeatPhase: 1, chroma });
    expect(bars.starts).toEqual([0.5, 2.5, 4.5]);
    expect(bars.ends).toEqual([2.5, 4.5, 6.5]);
    expect(bars.energy[0]).toBeCloseTo(10 * Math.log10(0.25), 6);
  });

  it("gives each bar zero-mean, unit-length chroma", () => {
    const beats = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    const signal = new Float32Array(9 * 1000);
    const frames = {
      frames: 100,
      data: Float64Array.from({ length: 1200 }, (_, i) => C_MAJOR[i % 12] ?? 0),
      hop: 0.1,
    };
    const [first] = barFeatures({
      signal,
      sampleRate: 1000,
      beats,
      downbeatPhase: 0,
      chroma: frames,
    }).chroma;
    expect([...(first ?? [])].reduce((s, x) => s + x, 0)).toBeCloseTo(0, 9);
    expect(Math.hypot(...(first ?? []))).toBeCloseTo(1, 9);
  });

  it("gives flat chroma zeros", () => {
    const beats = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    const signal = new Float32Array(9 * 1000);
    const [first] = barFeatures({
      signal,
      sampleRate: 1000,
      beats,
      downbeatPhase: 0,
      chroma,
    }).chroma;
    expect([...(first ?? [])]).toEqual(new Array<number>(12).fill(0));
  });

  it("gives silence a floor loudness instead of minus infinity", () => {
    const beats = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    const signal = new Float32Array(9 * 1000);
    const bars = barFeatures({ signal, sampleRate: 1000, beats, downbeatPhase: 0, chroma });
    expect(bars.energy).toEqual([-80, -80]);
  });
});

describe("highlight in the analysis", () => {
  // A whole 104 s song through the full analysis: over 30 s on a two-core CI runner with coverage.
  it("finds a chorus in a synthetic song with quiet verses and loud choruses", {
    timeout: 120_000,
  }, () => {
    const chords = { verse: [0, 3, 0, 4], chorus: [5, 3, 0, 4] };
    const song = makeStructuredSong(120, [
      { bars: 2, gain: 0.3, chords: [0] },
      { bars: 8, gain: 0.3, chords: chords.verse },
      { bars: 16, gain: 1, chords: chords.chorus },
      { bars: 8, gain: 0.3, chords: chords.verse },
      { bars: 16, gain: 1, chords: chords.chorus },
      { bars: 2, gain: 0.3, chords: [0] },
    ]);
    const found = analyze(song.audio).highlight;
    const choruses = [song.sectionStarts[2] ?? 0, song.sectionStarts[4] ?? 0];
    const distance = Math.min(...choruses.map((t) => Math.abs(t - (found?.start ?? 0))));
    expect(distance).toBeLessThan(0.1);
    expect((found?.end ?? 0) - (found?.start ?? 0)).toBeCloseTo(32, 0);
  });
});
