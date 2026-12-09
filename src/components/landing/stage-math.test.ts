import { expect, describe as group, it } from "vitest";
import type { Medley } from "./medley-data";
import {
  clamp,
  describe,
  gainY,
  loudest,
  range,
  shareAt,
  songPaths,
  speedRamp,
} from "./stage-math";

const NBSP = String.fromCharCode(160);

const data: Medley = {
  duration: 100,
  points: 5,
  songs: [
    {
      title: "One",
      on: 0,
      off: 50,
      start: 0,
      end: 50,
      bpm: 102.4,
      key: "E minor",
      amp: [0.5, 0.5, 0.2, 0, 0],
      gain: [1, 1, 0.5, 0, 0],
    },
    {
      title: "Two",
      on: 50,
      off: 100,
      start: 3,
      end: 53,
      bpm: 86,
      key: "G major",
      amp: [0, 0, 0.2, 0.6, 0.6],
      gain: [0, 0, 0.4, 1, 1],
    },
  ],
  transitions: [{ at: 50, type: "fade", fade_out: 4, fade_in: 2 }],
};

group("clamp and range", () => {
  it.each([
    [clamp(-1), 0],
    [clamp(2), 1],
    [clamp(0.3), 0.3],
    [range(5, 0, 10), 0.5],
    [range(-5, 0, 10), 0],
  ])("%f is %f", (value, expected) => {
    expect(value).toBeCloseTo(expected);
  });
});

group("speedRamp", () => {
  const ramp = speedRamp(100, [50]);

  it("starts at 0 and ends at the full duration", () => {
    expect(ramp(0)).toBeCloseTo(0, 1);
    expect(ramp(1)).toBeCloseTo(100, 1);
  });

  it("is symmetric around a switch in the middle", () => {
    expect(ramp(0.5)).toBeCloseTo(50, 0);
  });

  it("gives more scroll to the seconds around a switch than to the edges", () => {
    const nearSwitch = ramp(0.55) - ramp(0.45);
    const atEdge = ramp(0.1) - ramp(0);
    expect(nearSwitch).toBeLessThan(atEdge);
  });

  it("is a straight line when there are no switches", () => {
    expect(speedRamp(100, [])(0.25)).toBeCloseTo(25, 1);
  });
});

group("captions", () => {
  it.each([
    [10, "s0", 1, "One", `Plays 0:00 to 0:50 of the original at 102${NBSP}BPM.`],
    [47, "t0", 2, "Crossfade into Two", `One fades out over 4.0${NBSP}seconds as Two comes up.`],
    [51, "t0", 2, "Crossfade into Two", `One fades out over 4.0${NBSP}seconds as Two comes up.`],
    [70, "s1", 2, "Two", `Plays 0:03 to 0:53 of the original at 86${NBSP}BPM.`],
    [100, "s1", 2, "Two", `Plays 0:03 to 0:53 of the original at 86${NBSP}BPM.`],
  ])("at %f s it is %s", (t, key, bars, title, body) => {
    expect(describe(data, t)).toEqual({ key, bars, title, body });
  });

  it("is empty when there are no songs", () => {
    expect(describe({ ...data, songs: [], transitions: [] }, 3).key).toBe("none");
  });
});

group("paths", () => {
  it("draws only where the song is audible", () => {
    const paths = songPaths([0.5, 0.5, 0.2, 0, 0], [1, 1, 0.5, 0, 0], 100);
    expect(paths?.wave.startsWith("M0.0 68.0L300.0 68.0L600.0 87.2")).toBe(true);
    expect(paths?.wave.endsWith("L0.0 132.0Z")).toBe(true);
    expect(paths?.gain).toBe(`M0.0 ${gainY(100, 1).toFixed(1)}L300.0 14.0L600.0 48.0`);
  });

  it("returns null for a silent song", () => {
    expect(songPaths([0, 0], [0, 0], 100)).toBeNull();
  });

  it.each([
    [0, 0, 1],
    [2, 0, 0.5],
    [3, 1, 1],
  ])("at point %i the loudest song is %i", (k, index, gain) => {
    expect(loudest(data, k)).toEqual({ index, gain });
  });
});

group("shareAt", () => {
  const ramp = speedRamp(100, [50]);

  it("finds the share at which the ramp reaches a time, inverting it", () => {
    expect(shareAt(ramp, ramp(0.3))).toBeCloseTo(0.3, 4);
    expect(shareAt(ramp, ramp(0.55))).toBeCloseTo(0.55, 4);
  });

  it("holds at the ends", () => {
    expect(shareAt(ramp, 0)).toBeCloseTo(0, 4);
    expect(shareAt(ramp, 100)).toBeCloseTo(1, 4);
  });
});
