/**
 * Synthetic songs with a known tempo, first beat, chord progression and key, for tests.
 * Port of tests/synth.py: kick on every beat (accented on the bar), noise hats on the
 * off-beats, an I-V-vi-IV progression changing every bar, notes based on C4 = 261.63 Hz.
 */
import type { Stereo } from "../types";

export const SR = 44_100;
const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11];
const PROGRESSION = [0, 4, 5, 3];
const C4 = 261.63;

export interface SongOptions {
  readonly bpm: number;
  /** Pitch class of the key, 0 = C. */
  readonly tonic?: number;
  readonly duration?: number;
  /** Seconds. */
  readonly firstBeat?: number;
  /** Adds a short tick at this frequency on every beat. */
  readonly tickHz?: number;
  readonly seed?: number;
  /** Kick level on the first beat of each bar (other beats are 0.7); 0.7 removes the accent. */
  readonly accent?: number;
}

export interface SyntheticSong {
  readonly audio: Stereo;
  /** True beat times, seconds. */
  readonly beats: readonly number[];
  /** True bar starts, seconds. */
  readonly downbeats: readonly number[];
}

/** Seeded uniform generator (mulberry32), so every run synthesises the same song. */
function uniform(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal samples by the Box-Muller transform. */
function normal(seed: number): () => number {
  const next = uniform(seed);
  return () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
}

const step = (degree: number): number =>
  (MAJOR_STEPS[degree % 7] ?? 0) + 12 * Math.floor(degree / 7);

function addNote(x: Float64Array, start: number, length: number, freq: number, gain: number) {
  for (let j = 0; j < length; j++) {
    const t = j / SR;
    let v = 0;
    for (let h = 1; h <= 3; h++) v += Math.sin(2 * Math.PI * freq * h * t) / h;
    x[start + j] = (x[start + j] ?? 0) + gain * v * Math.exp(-t * 1.5);
  }
}

function addKick(x: Float64Array, start: number, amp: number) {
  const length = Math.min(Math.floor(0.2 * SR), x.length - start);
  for (let j = 0; j < length; j++) {
    const t = j / SR;
    const v = Math.sin(2 * Math.PI * (45 + 90 * Math.exp(-t * 35)) * t) * Math.exp(-t * 14);
    x[start + j] = (x[start + j] ?? 0) + amp * v;
  }
}

function addHat(x: Float64Array, start: number, noise: () => number) {
  const length = Math.floor(0.04 * SR);
  if (start + length >= x.length) return;
  for (let j = 0; j < length; j++) {
    x[start + j] = (x[start + j] ?? 0) + 0.15 * noise() * Math.exp((-j / SR) * 90);
  }
}

function addTick(x: Float64Array, start: number, hz: number) {
  const length = Math.min(Math.floor(0.01 * SR), x.length - start);
  for (let j = 0; j < length; j++) {
    const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * j) / (length - 1));
    x[start + j] = (x[start + j] ?? 0) + 0.5 * Math.sin((2 * Math.PI * hz * j) / SR) * window;
  }
}

function addChord(x: Float64Array, start: number, length: number, tonic: number, degree: number) {
  for (const semis of [step(degree), step(degree + 2), step(degree + 4)]) {
    addNote(x, start, length, C4 * 2 ** ((tonic + semis) / 12), 0.12);
  }
  addNote(x, start, length, (C4 * 2 ** ((tonic + step(degree)) / 12)) / 2, 0.15);
}

function toStereo(x: Float64Array): Stereo {
  const peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const left = Float32Array.from(x, (v) => (v / peak) * 0.8);
  return { left, right: Float32Array.from(left), sampleRate: SR };
}

export function makeSong(options: SongOptions): SyntheticSong {
  const { bpm, tonic = 0, duration = 90, firstBeat = 0.37, tickHz, seed = 0, accent = 1 } = options;
  const noise = normal(seed);
  const x = new Float64Array(Math.floor(duration * SR));
  const beat = 60 / bpm;
  const count = Math.ceil((duration - 1 - firstBeat) / beat);
  const beats = Array.from({ length: count }, (_, k) => firstBeat + k * beat);
  beats.forEach((b, k) => {
    const i = Math.floor(b * SR);
    addKick(x, i, k % 4 === 0 ? accent : 0.7);
    addHat(x, Math.floor((b + beat / 2) * SR), noise);
    if (tickHz !== undefined) addTick(x, i, tickHz);
  });
  const downbeats = beats.filter((_, k) => k % 4 === 0);
  downbeats.forEach((b, k) => {
    const i = Math.floor(b * SR);
    const length = Math.min(Math.floor(4 * beat * SR), x.length - i);
    addChord(x, i, length, tonic, PROGRESSION[k % 4] ?? 0);
  });
  return { audio: toStereo(x), beats, downbeats };
}

/** Plays `a` then `b`: one song whose tempo changes half way. */
export function concatenate(a: Stereo, b: Stereo): Stereo {
  const join = (x: Float32Array, y: Float32Array): Float32Array => {
    const out = new Float32Array(x.length + y.length);
    out.set(x);
    out.set(y, x.length);
    return out;
  };
  return { left: join(a.left, b.left), right: join(a.right, b.right), sampleRate: a.sampleRate };
}
