import { describe, expect, it, vi } from "vitest";
import { makePlan } from "../plan/index";
import { levelAt, projectOf, songInput, toneSong } from "../test-support/signals";
import type { MixSettings, Stereo, TransitionInput } from "../types";
import { render } from "./index";

// Mutation testing instruments every sample loop, which makes these renders far slower.
vi.setConfig({ testTimeout: 300_000 });

/**
 * The outgoing song is a tone on the left channel only and the incoming one a tone on the
 * right, so each song's gain envelope can be read straight off the mix. Song A's section
 * 2-14 s ends at output 12 s, the switch; song B's 6-20 s ends at 26 s.
 */
const songs = {
  L: toneSong(1000, "left"),
  R: toneSong(1000, "right"),
  LB: toneSong(80, "left"),
  RB: toneSong(80, "right"),
};
const sources = new Map<string, Stereo>(Object.entries(songs).map(([id, s]) => [id, s.audio]));
const analyses = new Map(Object.entries(songs).map(([id, s]) => [id, s.analysis]));
const S = 12;

function mix(
  transition: Partial<TransitionInput>,
  settings: Partial<MixSettings> = {},
  ids: readonly [string, string] = ["L", "R"],
) {
  const project = projectOf(
    [songInput(ids[0], 2, 14), songInput(ids[1], 6, 20)],
    { bars: 2, ...transition },
    {
      snap: "off",
      ...settings,
    },
  );
  const plan = makePlan(project, analyses);
  const { audio } = render(plan, sources, {});
  const left = levelAt(audio, "left", 5, 0.1);
  const right = levelAt(audio, "right", 16, 0.1);
  return {
    plan,
    audio,
    a: (t: number, width?: number) => levelAt(audio, "left", t, width) / left,
    b: (t: number, width?: number) => levelAt(audio, "right", t, width) / right,
  };
}

describe("fade", () => {
  const m = mix({ type: "fade" });

  it.each([
    [S - 4.5, 1],
    [S - 2, 0.25],
    [S - 1, 0.0625],
    [S + 0.1, 0],
  ])("fades the outgoing song with (1-t)^2: at %d s gain %d", (t, gain) => {
    expect(m.a(t)).toBeCloseTo(gain, 1);
  });

  it.each([
    [S - 1.2, 0],
    [S - 0.5, 0.4375],
    [S, 0.75],
    [S + 1.2, 1],
  ])(
    "fades the incoming song in with 1-(1-t)^2 centred on the switch: at %d s gain %d",
    (t, gain) => {
      expect(m.b(t)).toBeCloseTo(gain, 1);
    },
  );
});

describe("blend", () => {
  const m = mix({ type: "blend" });

  it.each([
    [S - 2.2, 1, 0],
    [S - 1, Math.cos(Math.PI / 8), Math.sin(Math.PI / 8)],
    [S, Math.SQRT1_2, Math.SQRT1_2],
    [S + 1, Math.sin(Math.PI / 8), Math.cos(Math.PI / 8)],
    [S + 2.2, 0, 1],
  ])("crossfades the highs with equal power over the overlap: at %d s %d / %d", (t, ga, gb) => {
    expect(m.a(t)).toBeCloseTo(ga, 1);
    expect(m.b(t)).toBeCloseTo(gb, 1);
  });

  const bass = mix({ type: "blend" }, {}, ["LB", "RB"]);

  it.each([
    [S - 0.5, 1, 0],
    [S - 0.32, 1, 0],
    [S + 0.1, 0, 1],
  ])("swaps the bass in the half beat before the switch: at %d s %d / %d", (t, ga, gb) => {
    expect(bass.a(t, 0.05)).toBeCloseTo(ga, 1);
    expect(bass.b(t, 0.05)).toBeCloseTo(gb, 1);
  });
});

describe("filter", () => {
  const m = mix({ type: "filter" });

  it("keeps the outgoing highs until the switch, then sweeps them away", () => {
    expect(m.a(S - 2.3)).toBeCloseTo(1, 1);
    expect(m.a(S - 0.1)).toBeGreaterThan(0.8);
    expect(m.a(S + 1.8)).toBeLessThan(0.05);
  });

  it("opens the incoming song from a low pass", () => {
    expect(m.b(S - 1.5)).toBeLessThan(0.2);
    expect(m.b(S + 0.5)).toBeCloseTo(1, 1);
  });
});

describe("echo and cut", () => {
  const echo = mix({ type: "echo" });
  const cut = mix({ type: "cut" });

  it("plays the outgoing song to the switch", () => {
    // The echo's first repeat comes in at S - beat + 3/4 beat.
    expect(echo.a(S - 0.2)).toBeCloseTo(1, 1);
    expect(cut.a(S - 0.05)).toBeCloseTo(1, 1);
  });

  it("leaves an echo tail of the last beat after the switch, which dies away", () => {
    expect(echo.a(S + 0.5, 0.8)).toBeGreaterThan(0.05);
    expect(echo.a(S + 2.1, 0.1)).toBeLessThan(0.002);
    expect(echo.plan.transitions[0]?.echoLength).toBe(2);
  });

  it("cuts cleanly: nothing of A after the switch, nothing of B before it", () => {
    expect(cut.a(S + 0.5, 0.8)).toBeLessThan(1e-3);
    expect(cut.b(S - 0.5, 0.8)).toBeLessThan(1e-3);
    expect(cut.b(S + 0.05)).toBeCloseTo(1, 1);
  });

  it("starts the incoming song right at the switch", () => {
    expect(echo.b(S + 0.05)).toBeGreaterThan(0.9);
  });
});

describe("riser", () => {
  const m = mix({ type: "cut", riser: true });

  it("builds noise over four bars into the switch", () => {
    expect(m.b(S - 8.5, 0.5)).toBeLessThan(1e-3);
    expect(m.b(S - 6, 0.5)).toBeGreaterThan(1e-4);
    expect(m.b(S - 0.3, 0.5)).toBeGreaterThan(m.b(S - 3, 0.5));
    expect(m.b(S - 0.3, 0.5)).toBeGreaterThan(0.05);
  });
});

describe("intro and outro", () => {
  const plain = mix({ type: "cut" });
  const intro = mix({ type: "cut" }, { introBars: 2, outroBars: 2 });
  const cutOut = mix({ type: "cut" }, { outro: "cut" });
  const echoOut = mix({ type: "cut" }, { outro: "echo", outroBars: 1 });

  it("fades the first song in over the intro bars", () => {
    expect(intro.a(0.01)).toBeLessThan(0.05);
    expect(intro.a(2)).toBeCloseTo(0.75, 1);
    expect(intro.a(4.5)).toBeCloseTo(1, 1);
    expect(plain.a(0.05)).toBeCloseTo(1, 1);
  });

  it.each([
    [21.5, 1],
    [24, 0.25],
    [25.99, 0],
  ])("fades the last song out over the outro bars: at %d s gain %d", (t, gain) => {
    expect(intro.b(t)).toBeCloseTo(gain, 1);
  });

  it("plays to the end with a cut outro", () => {
    expect(cutOut.b(25.9)).toBeCloseTo(1, 1);
    expect(cutOut.audio.left).toHaveLength(26 * 44100);
  });

  it("adds an echo tail after the last song", () => {
    expect(echoOut.audio.left).toHaveLength(28 * 44100);
    expect(echoOut.a(26.5, 0.5)).toBeGreaterThan(0.02);
    expect(plain.plan.outro).toEqual({ type: "fade", bars: 4, length: 0 });
  });
});
