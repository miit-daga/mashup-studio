import { describe, expect, it } from "vitest";
import type { Stereo } from "../types";
import { integratedLoudness } from "./loudness";

const SR = 44_100;

function tone(parts: readonly (readonly [number, number])[], seconds = 5): Float32Array {
  return Float32Array.from({ length: SR * seconds }, (_, i) =>
    parts.reduce((sum, [amp, hz]) => sum + amp * Math.sin((2 * Math.PI * hz * i) / SR), 0),
  );
}

const stereo = (left: Float32Array, right: Float32Array = left): Stereo => ({
  left,
  right,
  sampleRate: SR,
});

// Reference values from pyloudnorm 0.2 (Meter(44100).integrated_loudness) on the same signals.
describe("integrated loudness matches pyloudnorm", () => {
  it.each([
    ["1 kHz sine at 0.1", stereo(tone([[0.1, 1000]])), -20.0354],
    ["100 Hz sine at 0.25", stereo(tone([[0.25, 100]])), -13.9042],
    [
      "two tones and a bass channel",
      stereo(
        tone([
          [0.2, 440],
          [0.05, 5000],
        ]),
        tone([[0.1, 60]]),
      ),
      -16.6244,
    ],
  ])("%s", (_name, audio, expected) => {
    expect(integratedLoudness(audio)).toBeCloseTo(expected, 2);
  });

  it("returns -Infinity for silence", () => {
    expect(integratedLoudness(stereo(new Float32Array(SR * 2)))).toBe(Number.NEGATIVE_INFINITY);
  });

  it("returns -Infinity for audio shorter than one block", () => {
    expect(integratedLoudness(stereo(tone([[0.5, 440]], 0.2)))).toBe(Number.NEGATIVE_INFINITY);
  });
});
