import { describe, expect, it } from "vitest";
import { makeSong, SR } from "../test-support/synth";
import { downbeatPhase } from "./downbeat";
import { toMono } from "./resample";

const song = makeSong({ bpm: 120, duration: 24, firstBeat: 0.5, seed: 4 });
const mono = toMono(song.audio);

describe("downbeat phase", () => {
  // Dropping the first `skip` beats moves the first bar start to index (4 - skip) % 4.
  it.each([
    [0, 0],
    [1, 3],
    [2, 2],
    [3, 1],
  ])("finds the bar start when the first %d beats are dropped", (skip, phase) => {
    expect(downbeatPhase(mono, SR, song.beats.slice(skip))).toBe(phase);
  });

  it("defaults to 0 with fewer than 8 beats", () => {
    expect(downbeatPhase(mono, SR, song.beats.slice(1, 8))).toBe(0);
  });

  it("uses chord changes when every kick is equally loud", () => {
    const flat = makeSong({ bpm: 120, duration: 24, firstBeat: 0.5, seed: 4, accent: 0.7 });
    expect(downbeatPhase(toMono(flat.audio), SR, flat.beats.slice(1))).toBe(3);
  });
});
