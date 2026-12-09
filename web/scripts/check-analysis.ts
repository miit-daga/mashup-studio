/**
 * Cross-checks the TypeScript analysis against the Python results cached for real songs.
 * Run from the repo root: node web/scripts/check-analysis.ts [id ...]
 */
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { z } from "zod";
import type { Analysis, Stereo } from "../src/engine/types";

// Engine sources import siblings without an extension (bundler style); Node needs ".ts".
registerHooks({
  resolve(specifier, context, nextResolve) {
    const relative = specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier);
    return nextResolve(relative ? `${specifier}.ts` : specifier, context);
  },
});
const { analyze } = await import("../src/engine/analysis/index");

const SONGS = ["ends0-xKdQg", "mkV1JPBlU4Y", "Deb9SA9Sfe4", "7TRFf7uUfhQ"];
/** Two bar starts coincide when they are closer than this, seconds. */
const BAR_TOLERANCE = 0.07;

const reference = z.object({
  bpm: z.number(),
  beats: z.array(z.number()),
  downbeat_phase: z.number(),
  beat_method: z.string(),
  key: z.object({ name: z.string(), camelot: z.string() }),
  lufs: z.number(),
});
type Reference = z.infer<typeof reference>;

/** Minimal RIFF reader for 16-bit PCM WAV files. */
function readWav(path: string): Stereo {
  const buf = readFileSync(path);
  let pos = 12;
  let channels = 0;
  let sampleRate = 0;
  while (pos + 8 <= buf.length) {
    const id = buf.toString("ascii", pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    if (id === "fmt ") {
      channels = buf.readUInt16LE(pos + 10);
      sampleRate = buf.readUInt32LE(pos + 12);
      if (buf.readUInt16LE(pos + 22) !== 16) throw new Error(`${path}: not 16-bit PCM`);
    } else if (id === "data") {
      return deinterleave(buf.subarray(pos + 8, pos + 8 + size), channels, sampleRate);
    }
    pos += 8 + size + (size % 2);
  }
  throw new Error(`${path}: no data chunk`);
}

function deinterleave(data: Buffer, channels: number, sampleRate: number): Stereo {
  const frames = Math.floor(data.length / (2 * channels));
  const left = new Float32Array(frames);
  const right = new Float32Array(frames);
  const second = Math.min(1, channels - 1);
  for (let i = 0; i < frames; i++) {
    left[i] = data.readInt16LE(2 * i * channels) / 32768;
    right[i] = data.readInt16LE(2 * (i * channels + second)) / 32768;
  }
  return { left, right, sampleRate };
}

function nearest(sorted: readonly number[], t: number): number {
  return sorted.reduce((best, v) => (Math.abs(v - t) < Math.abs(best - t) ? v : best), Infinity);
}

function median(values: readonly number[]): number {
  const s = values.toSorted((a, b) => a - b);
  const lo = s[Math.floor((s.length - 1) / 2)] ?? 0;
  const hi = s[Math.ceil((s.length - 1) / 2)] ?? 0;
  return (lo + hi) / 2;
}

const barStarts = (beats: readonly number[], phase: number): number[] =>
  beats.filter((_, i) => i >= phase && (i - phase) % 4 === 0);

function tempoRelation(ts: number, py: number): string {
  const ratio = ts / py;
  const pct = (100 * (ratio - 1)).toFixed(2);
  if (Math.abs(ratio - 1) <= 0.005) return `same (${pct}%)`;
  if (Math.abs(ratio - 2) <= 0.01) return "x2";
  if (Math.abs(ratio - 0.5) <= 0.005) return "x1/2";
  return `DIFFERENT (${pct}%)`;
}

function compare(id: string, ts: Analysis, py: Reference, seconds: number): string[] {
  const beatErr = median(ts.beats.map((b) => Math.abs(b - nearest(py.beats, b))));
  const tsBars = barStarts(ts.beats, ts.downbeatPhase);
  const pyBars = barStarts(py.beats, py.downbeat_phase);
  const agree = tsBars.filter((b) => Math.abs(b - nearest(pyBars, b)) < BAR_TOLERANCE).length;
  return [
    id,
    `${ts.bpm.toFixed(2)} / ${py.bpm.toFixed(2)} ${tempoRelation(ts.bpm, py.bpm)}`,
    (1000 * beatErr).toFixed(1),
    `${String(ts.downbeatPhase)}/${String(py.downbeat_phase)} ${((100 * agree) / Math.max(1, tsBars.length)).toFixed(0)}%`,
    `${ts.key.name} ${ts.key.camelot} / ${py.key.name} ${py.key.camelot}`,
    `${ts.lufs.toFixed(2)} / ${py.lufs.toFixed(2)} (${(ts.lufs - py.lufs).toFixed(2)})`,
    `${ts.beatMethod}/${py.beat_method} q=${ts.beatQuality.toFixed(2)}`,
    seconds.toFixed(2),
  ];
}

const HEADER = [
  "song",
  "bpm TS / Py",
  "beat ms",
  "phase TS/Py bars agree",
  "key TS / Py",
  "LUFS TS / Py (diff)",
  "method",
  "time s",
];

const ids = process.argv.length > 2 ? process.argv.slice(2) : SONGS;
const rows = ids.map((id) => {
  const dir = join("cache", id);
  const audio = readWav(join(dir, "audio.wav"));
  const py = reference.parse(JSON.parse(readFileSync(join(dir, "analysis.json"), "utf8")));
  const start = performance.now();
  const ts = analyze(audio);
  return compare(id, ts, py, (performance.now() - start) / 1000);
});
console.log([HEADER, ...rows].map((r) => `| ${r.join(" | ")} |`).join("\n"));
