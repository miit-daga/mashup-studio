import { describe, expect, it } from "vitest";
import { onsetEnvelopes } from "./onset";

const SR = 22_050;
const CLICKS = [0.5, 1.1, 1.62, 2.3];

/** Short decaying 1 kHz bursts at the given times. */
function clicks(times: readonly number[], seconds: number): Float32Array {
  const x = new Float32Array(SR * seconds);
  times.forEach((t) => {
    const start = Math.round(t * SR);
    x.set(
      Float32Array.from(
        { length: 400 },
        (_, j) => Math.sin((2 * Math.PI * 1000 * j) / SR) * Math.exp(-j / 80),
      ),
      start,
    );
  });
  return x;
}

/** Frame of the envelope maximum within 12 frames of `frame`. */
function peakNear(env: Float64Array, frame: number): number {
  const lo = frame - 12;
  const window = Array.from(env.slice(lo, frame + 12));
  return lo + window.indexOf(Math.max(...window));
}

/** A `hz` tone burst of `seconds` at `at` s, faded in and out (Hann), so its spectrum stays narrow. */
function burst(hz: number, at: number, seconds: number, length = 3): Float32Array {
  const x = new Float32Array(SR * length);
  const n = Math.round(seconds * SR);
  for (let j = 0; j < n; j++) {
    const fade = 0.5 - 0.5 * Math.cos((2 * Math.PI * j) / n);
    x[Math.round(at * SR) + j] = fade * Math.sin((2 * Math.PI * hz * j) / SR);
  }
  return x;
}

const max = (env: Float64Array): number => Math.max(...env);

/** A steady 1 kHz tone that starts at `start` s and lasts to the end of 3 s. */
const toneFrom = (start: number): Float32Array =>
  Float32Array.from({ length: SR * 3 }, (_, i) =>
    i < start * SR ? 0 : Math.sin((2 * Math.PI * 1000 * i) / SR),
  );

describe("onset strength", () => {
  const env = onsetEnvelopes(clicks(CLICKS, 3), SR);

  it.each(CLICKS)("peaks within ~10 ms after the click at %d s", (t) => {
    const frame = t * env.fps;
    const lag = (peakNear(env.beat, Math.round(frame)) - frame) / env.fps;
    expect(lag).toBeGreaterThanOrEqual(0);
    expect(lag).toBeLessThan(0.012);
  });

  it("reports the envelope rate", () => {
    expect(env.fps).toBe(SR / 128);
    expect([env.kick.length, env.pulse.length]).toEqual([env.beat.length, env.beat.length]);
  });

  it("finds no onsets in a steady tone once it has started", () => {
    const steady = onsetEnvelopes(toneFrom(0.5), SR);
    const from = Math.round(0.7 * steady.fps);
    expect(max(steady.beat.slice(from, -20))).toBeLessThan(0.01 * max(steady.beat));
  });

  it("leaves the tempo pulse to broadband hits: a 1 kHz tone burst does not move it", () => {
    const click = new Float32Array(SR * 3);
    click[SR] = 1;
    expect(max(onsetEnvelopes(burst(1000, 1, 0.03), SR).pulse)).toBe(0);
    expect(max(onsetEnvelopes(click, SR).pulse)).toBeGreaterThan(1);
  });

  it("keeps a hi-hat out of the kick envelope but in the beat envelope", () => {
    const hat = onsetEnvelopes(burst(8000, 1, 0.03), SR);
    expect(max(hat.kick)).toBe(0);
    expect(max(hat.beat)).toBeGreaterThan(0);
  });
});
