/**
 * Cross-check of the TypeScript renderer against the Python render of the 4-song sample.
 *
 *   node web/scripts/check-render.ts
 *
 * Rebuilds the sample's project from output/sample_4songs_v2.json and the cached Python
 * analyses, plans and renders it, prints timeline / loudness / alignment figures next to the
 * Python file's, and writes output/sample_4songs_ts.wav and .mp3 for listening.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { join } from "node:path";
import { z } from "zod";
import type { Analysis, Plan, ProjectInput, SongInput, Stereo } from "../src/engine/types";

// The engine imports siblings without an extension (the bundler resolves them); Node needs ".ts".
registerHooks({
  resolve(specifier, context, nextResolve) {
    const relative = specifier.startsWith("./") || specifier.startsWith("../");
    const bare = relative && !/\.[cm]?[jt]s$/.test(specifier);
    return nextResolve(bare ? `${specifier}.ts` : specifier, context);
  },
});

const { makePlan } = await import("../src/engine/plan/index");
const { render } = await import("../src/engine/render/index");
const { encodeWav } = await import("../src/engine/encode/wav");
const { encodeMp3 } = await import("../src/engine/encode/mp3");
const { integratedLoudness } = await import("../src/engine/dsp/loudness");

const ROOT = join(import.meta.dirname, "..", "..");
const SR = 44100;

// ---------------------------------------------------------------- input files

const PythonAnalysis = z.object({
  duration: z.number(),
  bpm: z.number(),
  beats: z.array(z.number()),
  downbeat_phase: z.number(),
  beat_method: z.enum(["grid", "tracked", "none"]),
  beat_quality: z.number(),
  key: z.object({
    tonic: z.number(),
    mode: z.enum(["major", "minor"]),
    name: z.string(),
    camelot: z.string(),
    confidence: z.number(),
  }),
  lufs: z.number(),
  peaks: z.array(z.number()),
  peaks_per_second: z.number(),
});

const Sample = z.object({
  project: z.object({
    songs: z.array(z.object({ id: z.string(), start: z.string(), end: z.string() })),
  }),
  plan: z.object({
    duration: z.number(),
    songs: z.array(
      z.object({ out_on: z.number(), out_off: z.number(), start: z.number(), end: z.number() }),
    ),
    transitions: z.array(
      z.object({ switch: z.number(), fade_out: z.number(), fade_in: z.number(), type: z.string() }),
    ),
  }),
});

const Meta = z.object({ title: z.string() });

const readJson = (path: string): string => readFileSync(join(ROOT, path), "utf8");

function toAnalysis(id: string): Analysis {
  const a = PythonAnalysis.parse(JSON.parse(readJson(`cache/${id}/analysis.json`)));
  return {
    duration: a.duration,
    bpm: a.bpm,
    beats: a.beats,
    downbeatPhase: a.downbeat_phase,
    beatMethod: a.beat_method,
    beatQuality: a.beat_quality,
    key: a.key,
    lufs: a.lufs,
    peaks: a.peaks,
    peaksPerSecond: a.peaks_per_second,
    highlight: null,
  };
}

/** "1:23.5" -> 83.5 */
const parseTime = (text: string): number =>
  text.split(":").reduce((t, part) => t * 60 + Number(part), 0);

interface Chunk {
  readonly id: string;
  readonly at: number;
  readonly size: number;
}

function chunks(view: DataView): Chunk[] {
  const out: Chunk[] = [];
  for (let at = 12; at + 8 <= view.byteLength; ) {
    const id = String.fromCharCode(...[0, 1, 2, 3].map((i) => view.getUint8(at + i)));
    const size = view.getUint32(at + 4, true);
    out.push({ id, at: at + 8, size });
    at += 8 + size + (size % 2);
  }
  return out;
}

/** PCM 16/24-bit WAV (plain or extensible header), first two channels. */
function readWav(path: string): Stereo {
  const bytes = readFileSync(join(ROOT, path));
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const all = chunks(view);
  const fmt = all.find((c) => c.id === "fmt ");
  const data = all.find((c) => c.id === "data");
  if (!fmt || !data) throw new Error(`${path}: not a WAV file`);
  const channels = view.getUint16(fmt.at + 2, true);
  const sampleRate = view.getUint32(fmt.at + 4, true);
  const bits = view.getUint16(fmt.at + 14, true);
  const width = bits / 8;
  const n = Math.floor(Math.min(data.size, view.byteLength - data.at) / (width * channels));
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const sample = (at: number): number =>
    width === 2
      ? view.getInt16(at, true) / 32768
      : (view.getUint8(at) | (view.getUint8(at + 1) << 8) | (view.getInt8(at + 2) << 16)) / 8388608;
  for (let i = 0; i < n; i++) {
    const at = data.at + i * width * channels;
    left[i] = sample(at);
    right[i] = sample(at + (channels > 1 ? width : 0));
  }
  return { left, right, sampleRate };
}

// ---------------------------------------------------------------- measurements

const db = (x: number): number => 20 * Math.log10(x + 1e-12);

function slice(audio: Stereo, t0: number, t1: number): Stereo {
  const a = Math.max(0, Math.round(t0 * SR));
  const b = Math.min(audio.left.length, Math.round(t1 * SR));
  return { left: audio.left.slice(a, b), right: audio.right.slice(a, b), sampleRate: SR };
}

function peakDb(audio: Stereo): number {
  let max = 0;
  for (const ch of [audio.left, audio.right]) for (const v of ch) max = Math.max(max, Math.abs(v));
  return db(max);
}

/** Loudness of the 1 s centred on t (LUFS). */
const levelAt = (audio: Stereo, t: number): number =>
  integratedLoudness(slice(audio, t - 0.5, t + 0.5));

const mono = (audio: Stereo, t0: number, t1: number): Float64Array => {
  const s = slice(audio, t0, t1);
  return Float64Array.from(s.left, (v, i) => 0.5 * (v + (s.right[i] ?? 0)));
};

function correlation(x: Float64Array, y: Float64Array, lag: number): number {
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = Math.max(0, -lag); i < x.length && i + lag < y.length; i++) {
    const a = x[i] ?? 0;
    const b = y[i + lag] ?? 0;
    sxy += a * b;
    sxx += a * a;
    syy += b * b;
  }
  return sxy / Math.sqrt(sxx * syy + 1e-30);
}

const rmsOf = (x: Float64Array): number =>
  Math.sqrt(x.reduce((s, v) => s + v * v, 0) / Math.max(1, x.length));

interface Alignment {
  readonly corr: number;
  readonly lagMs: number;
  readonly levelDb: number;
  /** Level of TS minus Python relative to the Python signal (a null test), dB. */
  readonly residualDb: number;
}

/** Correlation at lag 0, best lag within +-20 ms (on 2 s from the middle) and level difference. */
function align(ts: Stereo, py: Stereo, t0: number, t1: number): Alignment {
  const x = mono(ts, t0, t1);
  const y = mono(py, t0, t1);
  const mid = (t0 + t1) / 2;
  const xs = mono(ts, mid - 1, mid + 1);
  const ys = mono(py, mid - 1, mid + 1);
  let best = 0;
  let bestCorr = Number.NEGATIVE_INFINITY;
  for (let lag = -882; lag <= 882; lag += 1) {
    const c = correlation(xs, ys, lag);
    if (c > bestCorr) {
      bestCorr = c;
      best = lag;
    }
  }
  return {
    corr: correlation(x, y, 0),
    lagMs: (best / SR) * 1000,
    levelDb: db(rmsOf(x)) - db(rmsOf(y)),
    residualDb: db(rmsOf(x.map((v, i) => v - (y[i] ?? 0)))) - db(rmsOf(y)),
  };
}

// ---------------------------------------------------------------- run

const sample = Sample.parse(JSON.parse(readJson("output/sample_4songs_v2.json")));
const analyses = new Map(sample.project.songs.map((s) => [s.id, toAnalysis(s.id)]));
const songs: SongInput[] = sample.project.songs.map((s) => ({
  id: s.id,
  title: Meta.parse(JSON.parse(readJson(`cache/${s.id}/meta.json`))).title,
  start: parseTime(s.start),
  end: parseTime(s.end),
  pitch: 0,
  tempoMult: null,
  barPhase: null,
  keepTempo: false,
}));
// Python defaults for an empty settings object and "auto" transitions.
const project: ProjectInput = {
  songs,
  transitions: songs.slice(1).map(() => ({ type: "auto", bars: 2, riser: false })),
  settings: {
    tempoMatch: false,
    targetBpm: null,
    maxStretch: 0.08,
    snap: "bar",
    introBars: 0,
    outro: "fade",
    outroBars: 4,
    loudness: -14,
    songLoudness: -16,
  },
};

const sources = new Map(songs.map((s) => [s.id, readWav(`cache/${s.id}/audio.wav`)]));
const python = readWav("output/sample_4songs_v2.wav");

function timed<T>(fn: () => T): { value: T; seconds: number } {
  const t0 = performance.now();
  const value = fn();
  return { value, seconds: (performance.now() - t0) / 1000 };
}

const plan: Plan = makePlan(project, analyses);
const stages: string[] = [];
const result = timed(() => render(plan, sources, {}, (_, message) => stages.push(message)));
const ts = result.value.audio;
const f = (x: number, digits = 2): string => x.toFixed(digits);

console.log(
  `Render: ${f(result.seconds)} s for ${f(plan.duration / 60)} min (${String(songs.length)} songs); stages: ${stages.join(" | ")}`,
);
console.log(
  `Duration: TS ${f(ts.left.length / SR, 4)} s (plan ${f(plan.duration, 4)}) vs Python ${f(python.left.length / SR, 4)} s (plan ${f(sample.plan.duration, 4)})`,
);
plan.transitions.forEach((t, i) => {
  const p = sample.plan.transitions[i];
  console.log(
    `Switch ${String(i + 1)} (${t.type}): TS ${f(t.switchAt, 4)} s vs Python ${f(p?.switch ?? Number.NaN, 4)} s; fadeOut ${f(t.fadeOut, 3)} vs ${f(p?.fade_out ?? Number.NaN, 3)}, fadeIn ${f(t.fadeIn, 3)} vs ${f(p?.fade_in ?? Number.NaN, 3)}`,
  );
});
console.log(
  `Integrated loudness: TS ${f(integratedLoudness(ts), 3)} LUFS (reported ${String(result.value.lufs)}) vs Python ${f(integratedLoudness(python), 3)} LUFS`,
);
console.log(`Peak: TS ${f(peakDb(ts), 3)} dBFS vs Python ${f(peakDb(python), 3)} dBFS`);
plan.transitions.forEach((t, i) => {
  const mid = t.switchAt - t.fadeOut / 2;
  const after = t.switchAt + 2;
  console.log(
    `T${String(i + 1)} 1 s loudness at fade midpoint (${f(mid)} s): TS ${f(levelAt(ts, mid))} vs Python ${f(levelAt(python, mid))} LUFS; ` +
      `2 s after switch: TS ${f(levelAt(ts, after))} vs Python ${f(levelAt(python, after))} LUFS`,
  );
});
plan.songs.forEach((s, i) => {
  const into = plan.transitions[i - 1];
  const out = plan.transitions[i];
  const t0 = s.outOn + (into ? into.fadeIn / 2 : 0) + 1;
  const t1 = s.outOff - (out ? out.fadeOut : (plan.outro.bars * 240) / s.effectiveBpm) - 1;
  const a = align(ts, python, t0, t1);
  console.log(
    `Song ${String(i + 1)} section ${f(t0, 1)}-${f(t1, 1)} s: correlation ${f(a.corr, 6)}, best lag ${f(a.lagMs, 3)} ms, level TS-Python ${f(a.levelDb, 3)} dB, difference signal ${f(a.residualDb, 1)} dB below Python`,
  );
});

const wav = timed(() => encodeWav(ts, 24));
writeFileSync(join(ROOT, "output/sample_4songs_ts.wav"), wav.value);
const mp3 = timed(() => encodeMp3(ts, 320));
writeFileSync(join(ROOT, "output/sample_4songs_ts.mp3"), mp3.value);
console.log(
  `WAV 24-bit encode ${f(wav.seconds)} s (${f(wav.value.length / 1e6, 1)} MB); MP3 320k encode ${f(mp3.seconds)} s (${f(mp3.value.length / 1e6, 1)} MB)`,
);

// Timing only: the same songs with tempo matching on, which time-stretches three of them.
const matchedPlan = makePlan(
  { ...project, settings: { ...project.settings, tempoMatch: true } },
  analyses,
);
const matched = timed(() => render(matchedPlan, sources, {}));
const rates = matchedPlan.songs.map((s) => f(s.rate, 3)).join(", ");
console.log(
  `Tempo-matched render (target ${f(matchedPlan.targetBpm)} BPM, rates ${rates}): ${f(matched.seconds)} s for ${f(matchedPlan.duration / 60)} min, ${String(matched.value.lufs)} LUFS, peak ${f(matched.value.peakDb)} dBFS`,
);
