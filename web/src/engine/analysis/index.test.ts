import { describe, expect, it } from "vitest";
import { integratedLoudness } from "../dsp/loudness";
import { makeSong, type SongOptions, SR } from "../test-support/synth";
import type { Analysis, Stereo } from "../types";
import { ANALYSIS_RATE, analyze } from "./index";

/** Distance from t to the nearest of `times`. */
const nearest = (times: readonly number[], t: number): number =>
  Math.min(...times.map((v) => Math.abs(v - t)));

function median(values: readonly number[]): number {
  const s = values.toSorted((a, b) => a - b);
  return s[Math.floor(s.length / 2)] ?? Number.POSITIVE_INFINITY;
}

const barStarts = (a: Analysis): number[] =>
  a.beats.filter((_, i) => i >= a.downbeatPhase && (i - a.downbeatPhase) % 4 === 0);

const silence = (seconds: number): Stereo => ({
  left: new Float32Array(Math.round(SR * seconds)),
  right: new Float32Array(Math.round(SR * seconds)),
  sampleRate: SR,
});

// The songs of tests/test_pipeline.py::test_analysis_finds_tempo_downbeats_key, 45 s instead of 90.
const SONGS: [string, SongOptions, string][] = [
  ["C major at 124 BPM", { bpm: 124, tonic: 0, tickHz: 3000, seed: 1 }, "8"],
  ["G major at 128 BPM", { bpm: 128, tonic: 7, firstBeat: 0.81, tickHz: 7000, seed: 2 }, "9"],
  ["A major at 100 BPM", { bpm: 100, tonic: 9, firstBeat: 0.2, seed: 3 }, "11"],
];

describe("analyze on synthetic songs", () => {
  it.each(SONGS)("finds tempo, beats, bar starts and key: %s", (_name, options, camelotNumber) => {
    const song = makeSong({ ...options, duration: 45 });
    const a = analyze(song.audio);
    expect(Math.abs(a.bpm - options.bpm)).toBeLessThan(1);
    expect(median(a.beats.map((b) => nearest(song.beats, b)))).toBeLessThan(0.02);
    const bars = barStarts(a).slice(2, -2);
    expect(median(bars.map((d) => nearest(song.downbeats, d)))).toBeLessThan(0.03);
    // A relative minor (same Camelot number) is an accepted answer.
    expect(a.key.camelot.slice(0, -1)).toBe(camelotNumber);
    expect([a.beatMethod, a.beatQuality > 0.9]).toEqual(["grid", true]);
  });

  it("reports duration, loudness and peaks of the input", () => {
    const song = makeSong({ bpm: 120, duration: 12, seed: 9 });
    const a = analyze(song.audio);
    expect(a.duration).toBe(12);
    expect(a.lufs).toBe(Math.round(integratedLoudness(song.audio) * 100) / 100);
    expect([a.peaks.length, a.peaksPerSecond, Math.max(...a.peaks)]).toEqual([240, 20, 0.8]);
    expect(a.beats).toEqual(a.beats.map((b) => Math.round(b * 1e4) / 1e4));
    expect(a.bpm).toBe(Math.round(a.bpm * 100) / 100);
  });

  it("reports progress from 0 to 1 in order", () => {
    const fractions: number[] = [];
    analyze(silence(2), (fraction) => fractions.push(fraction));
    expect(fractions[0]).toBe(0);
    expect(fractions.at(-1)).toBe(1);
    expect(fractions).toEqual(fractions.toSorted((a, b) => a - b));
    expect(fractions.length).toBeGreaterThanOrEqual(4);
  });

  it("gives silence the floor loudness and no beats", () => {
    const a = analyze(silence(3));
    expect(a).toMatchObject({
      lufs: -70,
      bpm: 120,
      beats: [],
      beatMethod: "none",
      downbeatPhase: 0,
    });
  });

  it.each([0.3, 0.5])("does not measure loudness of %d s of audio", (seconds) => {
    const short = makeSong({ bpm: 120, duration: 2 }).audio;
    const clip = {
      ...short,
      left: short.left.slice(0, SR * seconds),
      right: short.right.slice(0, SR * seconds),
    };
    expect(analyze(clip).lufs).toBe(-70);
  });

  it("measures loudness just past half a second", () => {
    const short = makeSong({ bpm: 120, duration: 2 }).audio;
    const clip = {
      ...short,
      left: short.left.slice(0, SR * 0.6),
      right: short.right.slice(0, SR * 0.6),
    };
    expect(analyze(clip).lufs).toBeGreaterThan(-30);
  });

  it("analyses at 22050 Hz", () => {
    expect(ANALYSIS_RATE).toBe(22_050);
  });
});
