import { describe, expect, it } from "vitest";
import { gridAnalysis, projectOf, songInput } from "../test-support/signals";
import type { Analysis, MixSettings, Snap, TransitionInput } from "../types";
import { makePlan, previewWindow } from "./index";

const analyses = new Map<string, Analysis>([
  ["A", gridAnalysis(124, 0.37)],
  ["B", gridAnalysis(128, 0.81, { tonic: 7 })],
  ["C", gridAnalysis(100, 0.2, { tonic: 9 })],
]);

const A = songInput("A", 8, 22);
const B = songInput("B", 8, 22);
const C = songInput("C", 8, 20);

const plan = (
  songs = [A, B, C],
  transition: Partial<TransitionInput> = {},
  settings: Partial<MixSettings> = {},
) => makePlan(projectOf(songs, transition, settings), analyses);

const downbeats = (id: string): number[] =>
  (analyses.get(id)?.beats ?? []).filter((_, i) => i % 4 === 0);
const distanceToGrid = (grid: readonly number[], t: number): number =>
  Math.min(...grid.map((g) => Math.abs(g - t)));

describe("makePlan timeline", () => {
  const p = plan([A, B, C], {}, { tempoMatch: true });

  it("picks the tempo most songs can be stretched to", () => {
    expect(p.targetBpm).toBeCloseTo(126, 6);
    expect(p.songs.map((s) => s.matched)).toEqual([true, true, false]);
    expect(p.songs.map((s) => s.rate)).toEqual([126 / 124, 126 / 128, 1]);
    expect(p.songs[2]?.warnings).toEqual([
      "100.0 BPM is too far from 126.0 to stretch (limit 8%), so it plays at its own tempo",
    ]);
  });

  it.each([0, 1])("hands over at A.outOff = B.outOn (transition %i)", (i) => {
    const t = p.transitions[i];
    expect(t?.switchAt).toBeCloseTo(p.songs[i]?.outOff ?? Number.NaN, 9);
    expect(t?.switchAt).toBeCloseTo(p.songs[i + 1]?.outOn ?? Number.NaN, 9);
  });

  it("maps source time to output time through the rate", () => {
    const b = p.songs[1];
    expect(b?.outOn).toBeCloseTo(
      (b?.outStart ?? 0) + ((b?.start ?? 0) - (b?.inStart ?? 0)) / (b?.rate ?? 1),
      9,
    );
    expect(b?.outOff).toBeCloseTo(
      (b?.outStart ?? 0) + ((b?.end ?? 0) - (b?.inStart ?? 0)) / (b?.rate ?? 1),
      9,
    );
    expect(p.songs[0]?.outStart).toBe(0);
  });

  it("keeps the first song's start exactly and snaps the others to bars", () => {
    expect(p.songs[0]?.start).toBe(8);
    expect(distanceToGrid(downbeats("A"), p.songs[0]?.end ?? 0)).toBeLessThan(1e-9);
    expect(distanceToGrid(downbeats("B"), p.songs[1]?.start ?? 0)).toBeLessThan(1e-9);
    expect(distanceToGrid(downbeats("B"), p.songs[1]?.end ?? 0)).toBeLessThan(1e-9);
  });

  it("uses a fade for auto transitions and reports tempo and key", () => {
    expect(p.transitions.map((t) => [t.requested, t.type, t.beatmatched])).toEqual([
      ["auto", "fade", true],
      ["auto", "fade", false],
    ]);
    expect(p.transitions.map((t) => [t.keyFrom, t.keyTo, t.keyOk, t.suggestedPitch])).toEqual([
      ["8B", "9B", true, null],
      ["9B", "11B", false, -2],
    ]);
    expect(p.transitions[0]?.tempoFrom).toBe(126);
    expect(p.transitions[1]?.tempoTo).toBe(100);
  });

  it("ends at the last song's end when the outro is a fade", () => {
    expect(p.duration).toBeCloseTo(p.songs[2]?.outOff ?? 0, 9);
    expect(p.outro).toEqual({ type: "fade", bars: 4, length: 0 });
    expect(p.songs.map((s) => s.bars)).toEqual([7.06, 7, 5]);
  });

  it("describes each song", () => {
    expect(p.songs[2]).toMatchObject({
      index: 2,
      id: "C",
      title: "Song C",
      nativeBpm: 100,
      mult: 1,
      effectiveBpm: 100,
      key: "A major",
      camelot: "11B",
      barPhase: 0,
      startRequested: 8,
      endRequested: 20,
    });
  });
});

describe("makePlan fades", () => {
  const long = [songInput("A", 2, 36), songInput("B", 5, 39)];

  it("fades the outgoing song over `bars` bars of its tempo (Python: 8 bars)", () => {
    const t = plan(long, { bars: 8 }, { tempoMatch: true }).transitions[0];
    expect(t?.fadeOut).toBeCloseTo((8 * 4 * 60) / 126, 9);
    expect(t?.fadeIn).toBeCloseTo((8 * 4 * 60) / 126 / 2, 9);
    expect(t?.overlap).toBeCloseTo((t?.fadeIn ?? 0) / 2, 9);
  });

  it("uses each song's own tempo when they are not matched", () => {
    const p = plan(long, { bars: 2 });
    expect(p.transitions[0]?.fadeOut).toBeCloseTo((2 * 240) / 124, 9);
    expect(p.transitions[0]?.fadeIn).toBeCloseTo(240 / 128, 9);
    expect(p.songs[1]?.inStart).toBeCloseTo((p.songs[1]?.start ?? 0) - 120 / 128, 9);
  });

  it("caps the fades at half of each section", () => {
    const t = plan([songInput("A", 2, 6), songInput("B", 5, 8)], { bars: 8 }, { snap: "off" })
      .transitions[0];
    expect(t?.fadeOut).toBeCloseTo(2, 9);
    expect(t?.fadeIn).toBeCloseTo(1.5, 9);
  });

  it("caps the lead-in at the audio before the start", () => {
    const p = plan([A, songInput("B", 0.2, 20)], { bars: 2 }, { snap: "off" });
    expect(p.songs[1]?.inStart).toBe(0);
    expect(p.transitions[0]?.overlap).toBeCloseTo(0.2, 9);
  });

  it("fades in for at least a beat", () => {
    const t = plan([A, B], { bars: 0.5 }).transitions[0];
    expect(t?.bars).toBe(2);
    expect(plan([A, B], { bars: 1 }).transitions[0]?.fadeIn).toBeCloseTo(120 / 128, 9);
  });
});

describe("makePlan overlaps", () => {
  it("centres a blend of `bars` bars on the switch, in whole beats", () => {
    const p = plan([A, B], { type: "blend", bars: 4 }, { tempoMatch: true });
    const t = p.transitions[0];
    expect(t?.type).toBe("blend");
    expect(t?.overlap).toBeCloseTo((4 * 240) / 126, 9);
    expect(t?.warnings).toEqual([]);
    expect(
      ((p.songs[0]?.inEnd ?? 0) - (p.songs[0]?.end ?? 0)) / (p.songs[0]?.rate ?? 1),
    ).toBeCloseTo((t?.overlap ?? 0) / 2, 9);
    expect(
      ((p.songs[1]?.start ?? 0) - (p.songs[1]?.inStart ?? 0)) / (p.songs[1]?.rate ?? 1),
    ).toBeCloseTo((t?.overlap ?? 0) / 2, 9);
  });

  it("shortens the overlap when the incoming song has little audio before its start", () => {
    const t = plan([A, songInput("B", 2, 22)], { type: "filter", bars: 4 }, { tempoMatch: true })
      .transitions[0];
    expect(t?.type).toBe("filter");
    expect(t?.overlap).toBeCloseTo(10 * (60 / 126), 9);
    expect(t?.warnings).toEqual([
      "Overlap shortened to 2.5 bars (not enough audio around the cut).",
    ]);
  });

  it("falls back to a cut below one beat of overlap", () => {
    const t = plan(
      [A, songInput("B", 0.3, 20)],
      { type: "blend", bars: 4 },
      { tempoMatch: true, snap: "off" },
    ).transitions[0];
    expect(t?.type).toBe("cut");
    expect(t?.overlap).toBe(0);
    expect(t?.warnings).toEqual([
      "Not enough audio around the cut for an overlap, so it uses a clean cut.",
    ]);
  });

  it("warns when an overlap is not beatmatched", () => {
    const t = plan([A, B], { type: "blend", bars: 2 }).transitions[0];
    expect(t?.warnings[0]).toBe(
      "Tempos don't match, so the overlap may sound messy. Echo or cut is usually cleaner here.",
    );
  });

  it.each([
    [2, 1],
    [8, 2],
    [12, 3],
    [24, 4],
  ])("gives a %i-bar echo a %i-bar tail", (bars, tail) => {
    const p = plan([A, B], { type: "echo", bars });
    const t = p.transitions[0];
    expect(t?.echoLength).toBeCloseTo((tail * 240) / 124, 9);
    expect(p.duration).toBeCloseTo(
      Math.max(p.songs[1]?.outOff ?? 0, (t?.switchAt ?? 0) + (t?.echoLength ?? 0)),
      9,
    );
  });

  it("uses auto with two bars when a transition is missing", () => {
    const project = { ...projectOf([A, B]), transitions: [] };
    expect(makePlan(project, analyses).transitions[0]).toMatchObject({
      requested: "auto",
      type: "fade",
      bars: 2,
      riser: false,
    });
  });

  it("plays a cut with no overlap or tail", () => {
    expect(plan([A, B], { type: "cut" }).transitions[0]).toMatchObject({
      type: "cut",
      overlap: 0,
      echoLength: 0,
      fadeOut: 0,
    });
  });
});

describe("makePlan tempo", () => {
  it("leaves every song at its own speed when tempo matching is off", () => {
    const p = plan([A, B, C]);
    expect(p.songs.map((s) => [s.rate, s.mult, s.matched])).toEqual([
      [1, 1, false],
      [1, 1, false],
      [1, 1, false],
    ]);
    expect(p.songs.flatMap((s) => s.warnings)).toEqual([]);
  });

  it("applies a beat-grid override even without tempo matching", () => {
    const p = plan([A, songInput("B", 8, 22, { tempoMult: 0.5 })]);
    expect(p.songs[1]).toMatchObject({ mult: 0.5, rate: 1, effectiveBpm: 64 });
  });

  it("uses a fixed target tempo and keeps songs marked keepTempo", () => {
    const p = plan(
      [A, songInput("B", 8, 22, { keepTempo: true })],
      {},
      { tempoMatch: true, targetBpm: 120 },
    );
    expect(p.targetBpm).toBe(120);
    expect(p.songs.map((s) => s.rate)).toEqual([120 / 124, 1]);
    expect(p.songs[1]?.warnings).toEqual([]);
  });

  it("chooses the target from songs that may be stretched", () => {
    const p = plan([songInput("A", 8, 22, { keepTempo: true }), B], {}, { tempoMatch: true });
    expect(p.targetBpm).toBe(128);
  });

  it("uses every song for the target when all keep their tempo", () => {
    const keep = { keepTempo: true };
    const p = plan(
      [songInput("A", 8, 22, keep), songInput("B", 8, 22, keep)],
      {},
      { tempoMatch: true },
    );
    expect(p.targetBpm).toBe(126);
  });

  it("applies pitch to the key", () => {
    const p = plan([A, B, songInput("C", 8, 20, { pitch: 1 })]);
    expect(p.songs[2]).toMatchObject({ pitch: 1, key: "Bb major", camelot: "6B" });
    expect(p.transitions[1]?.suggestedPitch).toBe(3);
  });

  it("uses the bar phase override", () => {
    const p = plan([A, songInput("B", 8, 22, { barPhase: 6 })]);
    expect(p.songs[1]?.barPhase).toBe(2);
    expect(
      distanceToGrid(
        (analyses.get("B")?.beats ?? []).filter((_, i) => i % 4 === 2),
        p.songs[1]?.start ?? 0,
      ),
    ).toBe(0);
  });
});

describe("makePlan snapping", () => {
  it.each<[Snap, number]>([
    ["off", 8.3],
    ["beat", 0.81 + 16 * (60 / 128)],
    ["bar", 0.81 + 16 * (60 / 128)],
    ["phrase", 0.81 + 16 * (60 / 128)],
  ])("snaps the second song to %s but never the first", (snap, start) => {
    const p = plan([songInput("A", 8.3, 22), songInput("B", 8.3, 22)], {}, { snap });
    expect(p.songs[0]?.start).toBeCloseTo(8.3, 12);
    expect(p.songs[1]?.start).toBeCloseTo(start, 9);
  });

  it("snaps the end to a whole number of phrases", () => {
    const b = plan([A, songInput("B", 8, 25)], {}, { snap: "phrase" }).songs[1];
    expect(b?.bars).toBe(8);
  });
});

describe("makePlan errors", () => {
  it("needs at least one song", () => {
    expect(() => plan([])).toThrow("Add at least one song");
  });

  it("names a song that has not been analysed", () => {
    expect(() => plan([A, songInput("Z", 1, 5, { title: "Zed" })])).toThrow(
      "Song 2 (Zed) has not been analyzed yet",
    );
    expect(() => plan([songInput("Z", 1, 5, { title: "" })])).toThrow(
      "Song 1 (Z) has not been analyzed yet",
    );
  });

  it.each([
    [10, 5, "Song 1: end (0:05.00) must be after start (0:10.00)"],
    [70, 80, "Song 1: end (0:40.00) must be after start (0:40.00)"],
  ])("rejects start %d end %d", (start, end, message) => {
    expect(() => plan([songInput("A", start, end)])).toThrow(message);
  });
});

describe("makePlan outro and intro", () => {
  it("adds the echo outro's length to the end", () => {
    const p = plan([A, B], {}, { outro: "echo", outroBars: 2, introBars: 2 });
    expect(p.outro).toEqual({ type: "echo", bars: 2, length: 480 / 128 });
    expect(p.duration).toBeCloseTo((p.songs[1]?.outOff ?? 0) + 480 / 128, 9);
    expect(p.introBars).toBe(2);
  });

  it("gives an echo outro at least one bar", () => {
    expect(plan([A], {}, { outro: "echo", outroBars: 0 }).outro.length).toBeCloseTo(240 / 124, 9);
  });

  it("plans a single song without transitions", () => {
    const p = plan([A]);
    expect(p.transitions).toEqual([]);
    expect(p.duration).toBeCloseTo(0.37 + 11 * (240 / 124) - 8, 9);
  });
});

describe("previewWindow", () => {
  const p = plan([A, B], { type: "blend", bars: 2 }, { tempoMatch: true });
  const t = p.transitions[0];

  it("covers the overlap plus padding around the switch", () => {
    const half = (t?.overlap ?? 0) / 2;
    expect(previewWindow(p, 0)).toEqual([
      (t?.switchAt ?? 0) - half - 6,
      (t?.switchAt ?? 0) + half + 6,
    ]);
    expect(previewWindow(p, 0, 1)).toEqual([
      (t?.switchAt ?? 0) - half - 1,
      (t?.switchAt ?? 0) + half + 1,
    ]);
  });

  it("clamps to the medley", () => {
    expect(previewWindow(p, 0, 100)).toEqual([0, p.duration]);
  });

  it("starts two bars early for a riser and runs to the end of an echo", () => {
    const r = plan([A, B], { type: "echo", bars: 8, riser: true });
    const tr = r.transitions[0];
    expect(previewWindow(r, 0, 0)).toEqual([
      (tr?.switchAt ?? 0) - 480 / 124,
      (tr?.switchAt ?? 0) + 480 / 124,
    ]);
  });

  it("rejects a transition that does not exist", () => {
    expect(() => previewWindow(p, 1)).toThrow("There is no transition 2 to preview");
  });
});
