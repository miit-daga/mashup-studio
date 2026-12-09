import { describe, expect, it } from "vitest";
import { peak } from "../dsp/stereo";
import { levelAt, SR, sine, toneSong } from "../test-support/signals";
import { joinAudio, joinedLength, matchGains, overlaps } from "./join";

const left = toneSong(440, "left", 10).audio;
const right = toneSong(440, "right", 10).audio;
const level = levelAt(sine(440, 1), "left", 0.5, 0.1);

describe("overlaps", () => {
  it("uses the requested crossfade between each pair", () => {
    expect(overlaps([100, 100, 100], 20)).toEqual([20, 20]);
  });

  it("never takes more than half of the shorter song", () => {
    expect(overlaps([100, 30, 100], 40)).toEqual([15, 15]);
  });

  it("is empty for a single song and zero without a crossfade", () => {
    expect(overlaps([100], 20)).toEqual([]);
    expect(overlaps([100, 100], 0)).toEqual([0]);
  });
});

describe("joinedLength", () => {
  it("is the sum of the songs minus the overlaps", () => {
    expect(joinedLength([100, 100, 100], 20)).toBe(260);
    expect(joinedLength([100, 30, 100], 40)).toBe(200);
  });
});

describe("matchGains", () => {
  it("brings each song to the median loudness of the set", () => {
    expect(matchGains([-10, -14, -20])).toEqual([-4, 0, 6]);
    expect(matchGains([-10, -14])).toEqual([-2, 2]);
  });

  it("leaves silent songs alone and ignores them for the target", () => {
    expect(matchGains([-70, -12, -16])).toEqual([0, -2, 2]);
    expect(matchGains([-70, -70])).toEqual([0, 0]);
  });

  it("moves no song by more than 12 dB", () => {
    expect(matchGains([-6, -40, -20])).toEqual([-12, 12, 0]);
  });
});

describe("joinAudio", () => {
  it("plays the songs in order with an equal-power crossfade between them", () => {
    const out = joinAudio(
      [
        { audio: left, gainDb: 0 },
        { audio: right, gainDb: 0 },
      ],
      4,
    );
    expect(out.left).toHaveLength(16 * SR);
    expect(levelAt(out, "left", 3, 0.1)).toBeCloseTo(level, 2);
    expect(levelAt(out, "right", 3, 0.1)).toBe(0);
    expect(levelAt(out, "left", 8, 0.1)).toBeCloseTo(level * Math.SQRT1_2, 2);
    expect(levelAt(out, "right", 8, 0.1)).toBeCloseTo(level * Math.SQRT1_2, 2);
    expect(levelAt(out, "left", 12, 0.1)).toBe(0);
    expect(levelAt(out, "right", 12, 0.1)).toBeCloseTo(level, 2);
  });

  it("butts songs together without a crossfade", () => {
    const out = joinAudio(
      [
        { audio: left, gainDb: 0 },
        { audio: right, gainDb: 0 },
      ],
      0,
    );
    expect(out.left).toHaveLength(20 * SR);
    expect(levelAt(out, "left", 9.9, 0.1)).toBeCloseTo(level, 2);
    expect(levelAt(out, "right", 10.1, 0.1)).toBeCloseTo(level, 2);
  });

  it("applies each song's gain", () => {
    const out = joinAudio(
      [
        { audio: left, gainDb: -6 },
        { audio: right, gainDb: 0 },
      ],
      0,
    );
    expect(levelAt(out, "left", 5, 0.1) / level).toBeCloseTo(10 ** (-6 / 20), 2);
  });

  it("holds peaks below -1 dBFS", () => {
    const loud = sine(440, 5, 1);
    const out = joinAudio(
      [
        { audio: loud, gainDb: 0 },
        { audio: loud, gainDb: 0 },
      ],
      2,
    );
    expect(peak(out)).toBeLessThanOrEqual(10 ** (-1 / 20) + 1e-6);
  });

  it("refuses songs at different sample rates", () => {
    const other = { ...right, sampleRate: 48_000 };
    expect(() =>
      joinAudio(
        [
          { audio: left, gainDb: 0 },
          { audio: other, gainDb: 0 },
        ],
        2,
      ),
    ).toThrow(/same sample rate/);
  });
});
