/**
 * Builds the landing page's example medley from freely licensed tracks with our own engine.
 *
 *   node web/scripts/build-example.ts <folder with the MP3s>
 *
 * Takes a 16-bar section of each track (starting on the first bar after 8 s), mixes them with
 * the default crossfades, and writes static/audio/example.mp3 and static/data/medley.json
 * (the waveform and fade data the landing page draws). Needs ffmpeg on PATH.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { join } from "node:path";
import type {
  Analysis,
  Plan,
  ProjectInput,
  SongInput,
  SongPlan,
  Stereo,
} from "../src/engine/types";

registerHooks({
  resolve(specifier, context, nextResolve) {
    const relative = specifier.startsWith("./") || specifier.startsWith("../");
    const bare = relative && !/\.[cm]?[jt]s$/.test(specifier);
    return nextResolve(bare ? `${specifier}.ts` : specifier, context);
  },
});

const { analyze } = await import("../src/engine/analysis/index");
const { makePlan } = await import("../src/engine/plan/index");
const { render } = await import("../src/engine/render/index");
const { encodeMp3 } = await import("../src/engine/encode/mp3");

const ROOT = join(import.meta.dirname, "..", "..");
const SR = 44_100;
const POINTS = 480;
const SECTION_BARS = 16;
const TRACKS = ["Funkorama", "Local Forecast - Elevator", "Monkeys Spinning Monkeys", "Hustle"];

const folder = process.argv[2];
if (folder === undefined)
  throw new Error("Usage: node web/scripts/build-example.ts <folder with the MP3s>");

/** Absolute path of ffmpeg, found once, so the decode call never depends on PATH lookups. */
const FFMPEG = spawnSync("/usr/bin/which", ["ffmpeg"]).stdout.toString().trim();
if (FFMPEG === "") throw new Error("ffmpeg not found; install it first.");

function decode(path: string): Stereo {
  const out = spawnSync(
    FFMPEG,
    ["-v", "error", "-i", path, "-f", "f32le", "-ac", "2", "-ar", String(SR), "-"],
    {
      maxBuffer: 1 << 30,
    },
  );
  if (out.status !== 0) throw new Error(`ffmpeg failed on ${path}: ${out.stderr.toString()}`);
  const all = new Float32Array(out.stdout.buffer, out.stdout.byteOffset, out.stdout.byteLength / 4);
  const left = new Float32Array(all.length / 2);
  const right = new Float32Array(all.length / 2);
  for (let i = 0; i < left.length; i++) {
    left[i] = all[2 * i] ?? 0;
    right[i] = all[2 * i + 1] ?? 0;
  }
  return { left, right, sampleRate: SR };
}

function section(analysis: Analysis): { start: number; end: number } {
  const bars = analysis.beats.filter(
    (_, i) => i >= analysis.downbeatPhase && (i - analysis.downbeatPhase) % 4 === 0,
  );
  const first = bars.findIndex((t) => t >= 8);
  const start = bars[first] ?? 0;
  const end = bars[first + SECTION_BARS] ?? analysis.duration;
  return { start, end };
}

/** Each song's gain over mix time, as the renderer applies it (fades, outro, audible span). */
function gainAt(plan: Plan, song: SongPlan, t: number): number {
  const audibleTo = song.outStart + (song.inEnd - song.inStart) / song.rate;
  if (t < song.outStart || t > audibleTo) return 0;
  let gain = 1;
  const before = plan.transitions[song.index - 1];
  if (before !== undefined) {
    const u = Math.min(
      1,
      Math.max(0, (t - (before.switchAt - before.fadeIn / 2)) / Math.max(1e-6, before.fadeIn)),
    );
    gain *= 1 - (1 - u) ** 2;
  }
  const after = plan.transitions[song.index];
  const fadeOut = after?.fadeOut ?? (plan.outro.bars * 240) / song.effectiveBpm;
  const end = after?.switchAt ?? song.outOff;
  const u = Math.min(1, Math.max(0, (t - (end - fadeOut)) / Math.max(1e-6, fadeOut)));
  return gain * (1 - u) ** 2;
}

interface LandingSong {
  readonly title: string;
  readonly on: number;
  readonly off: number;
  readonly start: number;
  readonly end: number;
  readonly bpm: number;
  readonly key: string;
  readonly amp: readonly number[];
  readonly gain: readonly number[];
}

interface LandingData {
  readonly duration: number;
  readonly points: number;
  readonly songs: readonly LandingSong[];
  readonly transitions: readonly { at: number; type: string; fade_out: number; fade_in: number }[];
}

function landingData(plan: Plan, analyses: ReadonlyMap<string, Analysis>): LandingData {
  const times = Array.from({ length: POINTS }, (_, k) => (k / (POINTS - 1)) * plan.duration);
  const songs = plan.songs.map((song) => {
    const analysis = analyses.get(song.id);
    const gain = times.map((t) => gainAt(plan, song, t));
    const amp = times.map((t, k) => {
      const source = song.inStart + (t - song.outStart) * song.rate;
      const peak = analysis?.peaks[Math.floor(source * analysis.peaksPerSecond)] ?? 0;
      return Number((peak * (gain[k] ?? 0)).toFixed(3));
    });
    return {
      title: song.title,
      on: Number(song.outOn.toFixed(2)),
      off: Number(song.outOff.toFixed(2)),
      start: Number(song.start.toFixed(2)),
      end: Number(song.end.toFixed(2)),
      bpm: Number(song.nativeBpm.toFixed(1)),
      key: song.key,
      amp,
      gain: gain.map((g) => Number(g.toFixed(3))),
    };
  });
  const transitions = plan.transitions.map((t) => ({
    at: Number(t.switchAt.toFixed(2)),
    type: t.type,
    fade_out: Number(t.fadeOut.toFixed(2)),
    fade_in: Number(t.fadeIn.toFixed(2)),
  }));
  return { duration: Number(plan.duration.toFixed(2)), points: POINTS, songs, transitions };
}

const analyses = new Map<string, Analysis>();
const sources = new Map<string, Stereo>();
const songs: SongInput[] = [];
for (const title of TRACKS) {
  const audio = decode(join(folder, `${title}.mp3`));
  const analysis = analyze(audio);
  const { start, end } = section(analysis);
  analyses.set(title, analysis);
  sources.set(title, audio);
  songs.push({
    id: title,
    title,
    start,
    end,
    pitch: 0,
    tempoMult: null,
    barPhase: null,
    keepTempo: false,
  });
  console.log(
    `${title}: ${analysis.bpm.toFixed(1)} BPM, ${analysis.key.name}, section ${start.toFixed(2)}-${end.toFixed(2)} s`,
  );
}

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
const plan = makePlan(project, analyses);
const result = render(plan, sources, {});
const mp3 = encodeMp3(result.audio, 128);
mkdirSync(join(ROOT, "static", "audio"), { recursive: true });
writeFileSync(join(ROOT, "static", "audio", "example.mp3"), mp3);
writeFileSync(
  join(ROOT, "static", "data", "medley.json"),
  JSON.stringify(landingData(plan, analyses)),
);
console.log(
  `Medley ${plan.duration.toFixed(1)} s, ${String(result.lufs)} LUFS, peak ${result.peakDb.toFixed(2)} dBFS, MP3 ${(mp3.length / 1e6).toFixed(2)} MB`,
);
