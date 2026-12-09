import { describe, expect, it } from "vitest";
import { melFrequencies, melSpectrogramDb } from "./mel";

const OPTIONS = { sampleRate: 22_050, nFft: 1024, nMels: 96, fmax: 11_025 };

describe("Slaney mel scale", () => {
  it("spaces frequencies evenly in mel, linear below 1 kHz", () => {
    expect(Array.from(melFrequencies(3, 0, 1000))).toEqual([0, 500, 1000]);
  });

  it.each([
    // 1 kHz is 15 mel and 6.4 kHz is 42 mel, so the middle is 1000 * 6.4^(1/2).
    [1000, 6400, 1000 * Math.sqrt(6.4)],
    // 0 to 42 mel: the middle, 21 mel, is 6 mel into the logarithmic part.
    [0, 6400, 1000 * 6.4 ** (6 / 27)],
  ])("spaces %d to %d Hz logarithmically above 1 kHz", (fmin, fmax, middle) => {
    const [low, mid, high] = melFrequencies(3, fmin, fmax);
    expect(low).toBeCloseTo(fmin, 6);
    expect(high).toBeCloseTo(fmax, 6);
    expect(mid).toBeCloseTo(middle, 6);
  });
});

describe("log-power mel spectrogram", () => {
  const tone = Float32Array.from({ length: 22_050 }, (_, t) =>
    Math.sin((2 * Math.PI * 1000 * t) / 22_050),
  );
  const db = melSpectrogramDb(tone, OPTIONS, 512);

  it("is 0 dB at the loudest cell and floored at -80 dB", () => {
    expect(Math.max(...db.data)).toBeCloseTo(0, 5);
    expect(Math.min(...db.data)).toBe(-80);
  });

  it("is loudest in the band around the tone", () => {
    const row = Array.from(db.data.slice(20 * 96, 21 * 96));
    const loudest = row.indexOf(Math.max(...row));
    const centres = melFrequencies(98, 0, 11_025);
    expect(centres[loudest + 1]).toBeGreaterThan(900);
    expect(centres[loudest + 1]).toBeLessThan(1100);
  });

  it("gives a click's flat spectrum the same power in every upper band (unit-area filters)", () => {
    const click = new Float32Array(4096);
    click[2048] = 1;
    const frame = melSpectrogramDb(click, OPTIONS, 512);
    const row = Array.from(frame.data.slice(4 * 96 + 40, 5 * 96));
    expect([frame.bins, Math.max(...row) - Math.min(...row)]).toEqual([96, expect.closeTo(0, 0)]);
  });

  it("is all 0 dB for silence", () => {
    const silent = melSpectrogramDb(new Float32Array(2048), OPTIONS, 512);
    expect(new Set(silent.data)).toEqual(new Set([0]));
  });
});
