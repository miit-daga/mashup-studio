import { design, filtfilt } from "../dsp/biquad";
import { uniform } from "../dsp/noise";
import type {
  Analysis,
  MixSettings,
  Mode,
  ProjectInput,
  SongInput,
  Stereo,
  TransitionInput,
} from "../types";

/** Synthetic songs with a known beat grid and key, and measurements for the render tests. */

export const SR = 44100;

export const stereoOf = (mono: Float32Array): Stereo => ({
  left: mono,
  right: mono.slice(),
  sampleRate: SR,
});

export function sine(hz: number, seconds: number, amplitude = 0.5): Stereo {
  const n = Math.round(seconds * SR);
  return stereoOf(
    Float32Array.from({ length: n }, (_, i) => amplitude * Math.sin((2 * Math.PI * hz * i) / SR)),
  );
}

export interface SongSpec {
  readonly bpm: number;
  readonly duration: number;
  /** Seconds of the first beat. */
  readonly firstBeat?: number;
  /** Pitch class of the key (major). */
  readonly tonic?: number;
  /** A short sine tick on every beat at this frequency, to measure alignment. */
  readonly tickHz?: number;
  /** Kick, hats and chords under the ticks; off leaves only the ticks. */
  readonly music?: boolean;
  readonly seed?: number;
}

export interface Song {
  readonly audio: Stereo;
  readonly beats: readonly number[];
  readonly analysis: Analysis;
}

const MAJOR_STEPS = [0, 2, 4, 5, 7, 9, 11];

function addAt(x: Float32Array, at: number, part: (j: number) => number, length: number): void {
  for (let j = 0; j < length && at + j < x.length; j++) x[at + j] = (x[at + j] ?? 0) + part(j);
}

function drums(x: Float32Array, beats: readonly number[], beat: number, seed: number): void {
  const noise = uniform(seed);
  beats.forEach((b, k) => {
    const amp = k % 4 === 0 ? 1 : 0.7;
    addAt(
      x,
      Math.trunc(b * SR),
      (j) => {
        const t = j / SR;
        return amp * Math.sin(2 * Math.PI * (45 + 90 * Math.exp(-t * 35)) * t) * Math.exp(-t * 14);
      },
      Math.trunc(0.2 * SR),
    );
    addAt(
      x,
      Math.trunc((b + beat / 2) * SR),
      (j) => 0.15 * (2 * noise() - 1) * Math.exp((-j / SR) * 90),
      Math.trunc(0.04 * SR),
    );
  });
}

function note(freq: number, j: number): number {
  const t = j / SR;
  let v = 0;
  for (const h of [1, 2, 3]) v += Math.sin(2 * Math.PI * freq * h * t) / h;
  return v * Math.exp(-t * 1.5);
}

/** I-V-vi-IV, one chord per bar. */
function chords(x: Float32Array, beats: readonly number[], beat: number, tonic: number): void {
  const progression = [0, 4, 5, 3];
  beats
    .filter((_, k) => k % 4 === 0)
    .forEach((b, k) => {
      const deg = progression[k % 4] ?? 0;
      const step = (d: number): number => (MAJOR_STEPS[d % 7] ?? 0) + (d >= 7 ? 12 : 0);
      const length = Math.trunc(4 * beat * SR);
      for (const semis of [step(deg), step(deg + 2), step(deg + 4)]) {
        addAt(
          x,
          Math.trunc(b * SR),
          (j) => 0.12 * note(261.63 * 2 ** ((tonic + semis) / 12), j),
          length,
        );
      }
      addAt(
        x,
        Math.trunc(b * SR),
        (j) => 0.15 * note(130.815 * 2 ** ((tonic + step(deg)) / 12), j),
        length,
      );
    });
}

function ticks(x: Float32Array, beats: readonly number[], hz: number): void {
  const m = Math.trunc(0.01 * SR);
  for (const b of beats) {
    addAt(
      x,
      Math.trunc(b * SR),
      (j) =>
        0.5 *
        Math.sin((2 * Math.PI * hz * j) / SR) *
        (0.5 - 0.5 * Math.cos((2 * Math.PI * j) / (m - 1))),
      m,
    );
  }
}

export interface AnalysisSpec {
  readonly bpm: number;
  readonly duration: number;
  readonly beats: readonly number[];
  readonly tonic?: number;
  readonly mode?: Mode;
  readonly downbeatPhase?: number;
}

export function analysisFor(spec: AnalysisSpec): Analysis {
  const tonic = spec.tonic ?? 0;
  const mode = spec.mode ?? "major";
  const camelotMajor = [8, 3, 10, 5, 12, 7, 2, 9, 4, 11, 6, 1];
  const camelotMinor = [5, 12, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10];
  const wheel = mode === "major" ? camelotMajor : camelotMinor;
  return {
    duration: spec.duration,
    bpm: spec.bpm,
    beats: spec.beats,
    downbeatPhase: spec.downbeatPhase ?? 0,
    beatMethod: "grid",
    beatQuality: 1,
    key: {
      tonic,
      mode,
      name: "",
      camelot: `${String(wheel[tonic % 12] ?? 1)}${mode === "major" ? "B" : "A"}`,
      confidence: 1,
    },
    lufs: -14,
    peaks: [],
    peaksPerSecond: 20,
    highlight: null,
  };
}

export function beatGrid(bpm: number, duration: number, firstBeat: number): number[] {
  const beat = 60 / bpm;
  const out: number[] = [];
  for (let t = firstBeat; t < duration - 1; t += beat) out.push(t);
  return out;
}

/** Kick on every beat, hats on the off-beats, chords per bar, optional ticks; peak 0.8. */
export function makeSong(spec: SongSpec): Song {
  const n = Math.trunc(spec.duration * SR);
  const x = new Float32Array(n);
  const beat = 60 / spec.bpm;
  const beats = beatGrid(spec.bpm, spec.duration, spec.firstBeat ?? 0.37);
  if (spec.music ?? true) {
    drums(x, beats, beat, spec.seed ?? 0);
    chords(x, beats, beat, spec.tonic ?? 0);
  }
  if (spec.tickHz !== undefined) ticks(x, beats, spec.tickHz);
  let max = 0;
  for (const v of x) max = Math.max(max, Math.abs(v));
  for (let i = 0; i < n; i++) x[i] = ((x[i] ?? 0) / max) * 0.8;
  const analysis = analysisFor({ bpm: spec.bpm, duration: n / SR, beats, tonic: spec.tonic ?? 0 });
  return { audio: stereoOf(x), beats, analysis };
}

export function rms(audio: Stereo, t0: number, t1: number): number {
  const a = Math.max(0, Math.round(t0 * SR));
  const b = Math.min(audio.left.length, Math.round(t1 * SR));
  let sum = 0;
  for (let i = a; i < b; i++) sum += (audio.left[i] ?? 0) ** 2;
  return Math.sqrt(sum / Math.max(1, b - a));
}

function peaks(env: Float32Array, distance: number, height: number): number[] {
  const out: number[] = [];
  for (let i = 1; i < env.length - 1; i++) {
    const v = env[i] ?? 0;
    const isMax = v >= (env[i - 1] ?? 0) && v >= (env[i + 1] ?? 0);
    if (v < height || !isMax) continue;
    const last = out[out.length - 1];
    if (last === undefined || i - last >= distance) out.push(i);
    else if (v > (env[last] ?? 0)) out[out.length - 1] = i;
  }
  return out;
}

/** Times of ticks at `hz` between t0 and t1 (band pass, envelope, peak pick), seconds. */
export function tickTimes(audio: Stereo, hz: number, t0: number, t1: number): number[] {
  const seg = audio.left.slice(Math.round(t0 * SR), Math.round(t1 * SR));
  const band = filtfilt(seg, [
    design({ kind: "band", hz, q: 4, sampleRate: SR }),
    design({ kind: "band", hz, q: 4, sampleRate: SR }),
  ]);
  const env = filtfilt(
    band.map((v) => Math.abs(v)),
    [design({ kind: "low", hz: 300, q: Math.SQRT1_2, sampleRate: SR })],
  );
  let max = 0;
  for (const v of env) max = Math.max(max, v);
  return peaks(env, Math.trunc(0.3 * SR), 0.25 * max).map((i) => t0 + i / SR);
}

/** For each time in `a`, the offset to the nearest time in `b` if it is within `limit`. */
export function offsets(a: readonly number[], b: readonly number[], limit: number): number[] {
  const out: number[] = [];
  for (const t of a) {
    let best = Number.POSITIVE_INFINITY;
    for (const u of b) if (Math.abs(u - t) < Math.abs(best)) best = u - t;
    if (Math.abs(best) < limit) out.push(best);
  }
  return out;
}

export const median = (values: readonly number[]): number => {
  const s = [...values].sort((p, q) => p - q);
  const mid = Math.floor(s.length / 2);
  const upper = s[mid] ?? 0;
  return s.length % 2 === 1 ? upper : ((s[mid - 1] ?? 0) + upper) / 2;
};

/** The Python planner's defaults. */
export const SETTINGS: MixSettings = {
  tempoMatch: false,
  targetBpm: null,
  maxStretch: 0.08,
  snap: "bar",
  introBars: 0,
  outro: "fade",
  outroBars: 4,
  loudness: -14,
  songLoudness: -16,
};

export function songInput(
  id: string,
  start: number,
  end: number,
  extra: Partial<SongInput> = {},
): SongInput {
  return {
    id,
    title: `Song ${id}`,
    start,
    end,
    pitch: 0,
    tempoMult: null,
    barPhase: null,
    keepTempo: false,
    ...extra,
  };
}

export function projectOf(
  songs: readonly SongInput[],
  transition: Partial<TransitionInput> = {},
  settings: Partial<MixSettings> = {},
): ProjectInput {
  return {
    songs,
    transitions: songs.slice(1).map(() => ({ type: "auto", bars: 2, riser: false, ...transition })),
    settings: { ...SETTINGS, ...settings },
  };
}

/** Analysis of a song with an exact beat grid, no audio needed. */
export function gridAnalysis(
  bpm: number,
  firstBeat: number,
  extra: Partial<AnalysisSpec> = {},
): Analysis {
  const duration = extra.duration ?? 40;
  return analysisFor({ bpm, duration, beats: beatGrid(bpm, duration, firstBeat), ...extra });
}

/**
 * A steady tone on one channel only. Two of these on opposite channels let a test read each
 * song's gain envelope straight off the mix.
 */
export function toneSong(hz: number, side: "left" | "right", seconds = 30, bpm = 120): Song {
  const tone = sine(hz, seconds).left;
  const silent = new Float32Array(tone.length);
  const audio: Stereo = {
    left: side === "left" ? tone : silent,
    right: side === "left" ? silent : tone,
    sampleRate: SR,
  };
  const beats = beatGrid(bpm, seconds, 0);
  return { audio, beats, analysis: analysisFor({ bpm, duration: seconds, beats }) };
}

/** RMS of one channel over the `width` seconds centred on t. */
export function levelAt(audio: Stereo, side: "left" | "right", t: number, width = 0.01): number {
  const ch = audio[side];
  const a = Math.max(0, Math.round((t - width / 2) * SR));
  const b = Math.min(ch.length, Math.round((t + width / 2) * SR));
  let sum = 0;
  for (let i = a; i < b; i++) sum += (ch[i] ?? 0) ** 2;
  return Math.sqrt(sum / Math.max(1, b - a));
}
