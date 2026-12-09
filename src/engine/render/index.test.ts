import { describe, expect, it, vi } from "vitest";
import { integratedLoudness } from "../dsp/loudness";
import { peak } from "../dsp/stereo";
import { makePlan, previewWindow } from "../plan/index";
import {
  makeSong,
  median,
  offsets,
  projectOf,
  rms,
  SR,
  songInput,
  tickTimes,
} from "../test-support/signals";
import type { MixSettings, ResolvedTransition, Stereo, TransitionInput } from "../types";
import { render } from "./index";

// Mutation testing instruments every sample loop, which makes these renders far slower.
vi.setConfig({ testTimeout: 300_000 });

/** Python test songs: 124 BPM with 3 kHz ticks, 128 BPM with 7 kHz ticks, 100 BPM. */
const songs = {
  A: makeSong({ bpm: 124, duration: 20, tickHz: 3000, seed: 1 }),
  B: makeSong({ bpm: 128, duration: 20, firstBeat: 0.81, tonic: 7, tickHz: 7000, seed: 2 }),
  C: makeSong({ bpm: 100, duration: 20, firstBeat: 0.2, tonic: 9, seed: 3 }),
};
const sources = new Map<string, Stereo>(Object.entries(songs).map(([id, s]) => [id, s.audio]));
const analyses = new Map(Object.entries(songs).map(([id, s]) => [id, s.analysis]));
const sections = { A: songInput("A", 4, 11), B: songInput("B", 5, 12), C: songInput("C", 4, 9) };

const planFor = (
  ids: readonly ("A" | "B" | "C")[],
  transition: Partial<TransitionInput>,
  settings: Partial<MixSettings> = {},
) =>
  makePlan(
    projectOf(
      ids.map((id) => sections[id]),
      transition,
      settings,
    ),
    analyses,
  );

const CEILING = 10 ** (-1 / 20);

const finite = (audio: Stereo): boolean =>
  audio.left.every(Number.isFinite) && audio.right.every(Number.isFinite);

describe("render", () => {
  it("makes a fade audible and does not stack the songs", () => {
    const long = [songInput("A", 4, 16), songInput("B", 6, 18)];
    const plan = makePlan(projectOf(long, { bars: 4 }), analyses);
    const x = render(plan, sources, {}).audio;
    const t = plan.transitions[0];
    const s = t?.switchAt ?? 0;
    const fo = t?.fadeOut ?? 0;
    const before = rms(x, s - fo - 2, s - fo);
    expect(rms(x, s - fo * 0.55, s - fo * 0.45)).toBeLessThan(0.5 * before);
    expect(rms(x, s + 2, s + 4)).toBeGreaterThan(0.6 * before);
  });

  it("keeps the beats of a tempo-matched blend aligned", () => {
    // Long sections, so a 6-bar overlap fits and holds enough beats of both songs.
    const long = [songInput("A", 4, 16), songInput("B", 6, 18)];
    const plan = makePlan(
      projectOf(long, { type: "blend", bars: 6 }, { tempoMatch: true }),
      analyses,
    );
    const result = render(plan, sources, {});
    const t = plan.transitions[0];
    const s = t?.switchAt ?? 0;
    const h = (t?.overlap ?? 0) / 2;
    const ta = tickTimes(result.audio, 3000, s - h * 0.8, s + h * 0.3);
    const tb = tickTimes(result.audio, 7000, s - h * 0.3, s + h * 0.8);
    const err = offsets(ta, tb, 0.1);
    expect(plan.songs.map((x) => x.rate)).toEqual([plan.targetBpm / 124, plan.targetBpm / 128]);
    expect(err.length).toBeGreaterThanOrEqual(4);
    expect(Math.abs(median(err))).toBeLessThan(0.012);
    expect(Math.max(...err.map(Math.abs))).toBeLessThan(0.03);
    expect(result.peakDb).toBeLessThanOrEqual(-0.99);
    expect(Math.abs((result.lufs ?? 0) + 14)).toBeLessThan(1);
  });

  it.each<ResolvedTransition>(["fade", "blend", "filter", "echo", "cut"])(
    "renders a %s with riser, intro and echo outro: finite, under -1 dBFS, plan length",
    (type) => {
      const plan = planFor(
        ["A", "B", "C"],
        { type, bars: 4, riser: true },
        {
          tempoMatch: true,
          outro: "echo",
          introBars: 2,
        },
      );
      const { audio, peakDb } = render(plan, sources, {});
      expect(finite(audio)).toBe(true);
      expect(peak(audio)).toBeLessThanOrEqual(CEILING);
      expect(peakDb).toBeLessThanOrEqual(-1);
      expect(Math.abs(audio.left.length / SR - plan.duration)).toBeLessThan(0.05);
    },
  );

  it.each([-14, -16])("brings a full render to the target loudness (%d LUFS)", (target) => {
    const plan = planFor(["A", "B", "C"], {}, { loudness: target });
    const result = render(plan, sources, {});
    expect(Math.abs(integratedLoudness(result.audio) - target)).toBeLessThan(1);
    expect(result.lufs).toBeCloseTo(integratedLoudness(result.audio), 1);
    expect(result.startsAt).toBe(0);
  });

  it("pitch-shifts a song without changing the timeline", () => {
    const plan = makePlan(projectOf([sections.A, songInput("B", 5, 12, { pitch: 2 })]), analyses);
    const { audio } = render(plan, sources, {});
    expect(finite(audio)).toBe(true);
    expect(audio.left).toHaveLength(Math.ceil(plan.duration * SR));
  });

  it("reports stage progress like the Python", () => {
    const messages: string[] = [];
    const fractions: number[] = [];
    render(planFor(["A", "B"], {}), sources, {}, (f, m) => {
      fractions.push(f);
      messages.push(m);
    });
    expect(messages).toEqual([
      "Time-stretching song 1/2",
      "Time-stretching song 2/2",
      "Building transitions",
      "Mixing",
      "Mastering",
      "Done",
    ]);
    expect(fractions).toEqual([0.05, 0.35, 0.7, 0.8, 0.9, 1]);
  });
});

describe("render preview", () => {
  const plan = planFor(["A", "B", "C"], { type: "filter", bars: 4 }, { tempoMatch: true });
  const w = previewWindow(plan, 1);
  const preview = render(plan, sources, { window: w });

  it("renders exactly the window", () => {
    expect(Math.abs(preview.audio.left.length / SR - (w[1] - w[0]))).toBeLessThan(0.05);
    expect(preview.startsAt).toBe(w[0]);
  });

  it("fades the window's edges in and out", () => {
    expect(preview.audio.left[0]).toBeCloseTo(0, 9);
    expect(preview.audio.left[preview.audio.left.length - 1]).toBeCloseTo(0, 9);
    expect(rms(preview.audio, 0, 0.02)).toBeLessThan(rms(preview.audio, 0.05, 0.25));
  });

  it("matches the full render away from the edges, at a fixed gain", () => {
    const full = render(plan, sources, {}).audio;
    const t = w[0] + 2;
    const gain = rms(preview.audio, 2, 4) / rms(full, t, t + 2);
    expect(Math.abs(20 * Math.log10(gain))).toBeLessThan(3);
    expect(preview.lufs).not.toBeNull();
  });

  it("gives no loudness for windows under a second", () => {
    const short = render(plan, sources, { window: [w[0], w[0] + 0.5] });
    expect(short.lufs).toBeNull();
    expect(short.audio.left).toHaveLength(Math.ceil(0.5 * SR));
  });

  it("skips songs that are not heard in the window", () => {
    const first = plan.songs[0];
    const progress: string[] = [];
    const early = render(plan, new Map([["A", songs.A.audio]]), { window: [0, 2] }, (_, m) =>
      progress.push(m),
    );
    expect(finite(early.audio)).toBe(true);
    expect(first?.outOn).toBe(0);
    expect(progress).toContain("Time-stretching song 3/3");
  });
});

describe("render errors", () => {
  const plan = planFor(["A", "B"], {});

  it("names a song whose audio is missing", () => {
    expect(() => render(plan, new Map([["A", songs.A.audio]]), {})).toThrow(
      "Song 2 audio is not loaded",
    );
  });

  it("needs 44.1 kHz audio", () => {
    const wrong = new Map([...sources].map(([id, a]) => [id, { ...a, sampleRate: 48000 }]));
    expect(() => render(plan, wrong, {})).toThrow("Song 1 must be decoded at 44100 Hz");
  });
});
