import type { Stereo } from "@/engine/types";

const RATE = 44_100;
const CLICK_SECONDS = 0.02;

/**
 * A short click track at a known tempo: one decaying 1 kHz click per beat, louder on each
 * bar's first beat. Small enough to make on the page, clear enough for the beat tracker.
 */
export function clickTrack(bpm: number, seconds: number): Stereo {
  const left = new Float32Array(Math.round(seconds * RATE));
  const beat = 60 / bpm;
  const clickLength = Math.round(CLICK_SECONDS * RATE);
  for (let n = 0; n * beat < seconds; n++) {
    const at = Math.round(n * beat * RATE);
    const level = n % 4 === 0 ? 0.9 : 0.6;
    const end = Math.min(at + clickLength, left.length);
    for (let i = at; i < end; i++) {
      const t = (i - at) / RATE;
      left[i] = level * Math.sin(2 * Math.PI * 1000 * t) * Math.exp(-t * 200);
    }
  }
  return { left, right: left.slice(), sampleRate: RATE };
}
