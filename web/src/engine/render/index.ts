import { integratedLoudness } from "../dsp/loudness";
import { addInto, peak, SAMPLE_RATE, scaleInPlace, silence, sliceStereo } from "../dsp/stereo";
import { stretch } from "../dsp/stretch";
import type { Plan, Progress, RenderOptions, RenderResult, SongPlan, Stereo } from "../types";
import { master } from "./master";
import { Track } from "./track";
import { applyEnds, applyTransition, type Extra } from "./transitions";

/** Render a plan into audio: stretch, transitions, effects, mix, master. */

const read = (audio: Stereo, a: number, b: number): Stereo =>
  sliceStereo(audio, Math.max(0, Math.round(a * SAMPLE_RATE)), Math.round(b * SAMPLE_RATE));

/** Gain that brings the song's on-air section to `target` LUFS, within +-12 dB. */
function sectionGain(audio: Stereo, song: SongPlan, target: number): number {
  const x = read(audio, song.start, song.end);
  if (x.left.length < SAMPLE_RATE) return 1;
  const lufs = integratedLoudness(x);
  if (!Number.isFinite(lufs)) return 1;
  return 10 ** (Math.min(12, Math.max(-12, target - lufs)) / 20);
}

function sourceFor(sources: ReadonlyMap<string, Stereo>, song: SongPlan): Stereo {
  const audio = sources.get(song.id);
  if (audio === undefined) throw new Error(`Song ${String(song.index + 1)} audio is not loaded`);
  if (audio.sampleRate !== SAMPLE_RATE) {
    throw new Error(`Song ${String(song.index + 1)} must be decoded at ${String(SAMPLE_RATE)} Hz`);
  }
  return audio;
}

interface Job {
  readonly plan: Plan;
  readonly sources: ReadonlyMap<string, Stereo>;
  readonly from: number;
  readonly to: number;
}

/** The part of the song that can be heard in the window (plus a second each side), stretched. */
function trackFor(job: Job, song: SongPlan): Track | null {
  const outEnd = song.outStart + (song.inEnd - song.inStart) / song.rate;
  const oa = Math.max(song.outStart, job.from - 1);
  const ob = Math.min(outEnd, job.to + 1);
  if (ob <= oa) return null;
  const source = sourceFor(job.sources, song);
  const x = read(
    source,
    song.inStart + (oa - song.outStart) * song.rate,
    song.inStart + (ob - song.outStart) * song.rate,
  );
  scaleInPlace(x, sectionGain(source, song, job.plan.settings.songLoudness));
  return new Track(song, stretch(x, song.rate, song.pitch), Math.round(oa * SAMPLE_RATE));
}

function mixdown(job: Job, tracks: readonly (Track | null)[], extras: readonly Extra[]): Stereo {
  const base = Math.round(job.from * SAMPLE_RATE);
  const mix = silence(Math.ceil((job.to - job.from) * SAMPLE_RATE));
  for (const t of tracks) if (t) addInto(mix, t.offset - base, t.finish());
  for (const e of extras) addInto(mix, e.offset - base, e.audio);
  return mix;
}

const round = (x: number, digits: number): number => Math.round(x * 10 ** digits) / 10 ** digits;

/** Renders the whole medley, or only `options.window` (output seconds) for previews. */
export function render(
  plan: Plan,
  sources: ReadonlyMap<string, Stereo>,
  options: RenderOptions,
  progress: Progress = () => undefined,
): RenderResult {
  const [from, to] = options.window ?? [0, plan.duration];
  const job: Job = { plan, sources, from, to };
  const n = plan.songs.length;
  const tracks = plan.songs.map((song, i) => {
    progress(0.05 + (0.6 * i) / n, `Time-stretching song ${String(i + 1)}/${String(n)}`);
    return trackFor(job, song);
  });
  progress(0.7, "Building transitions");
  const extras: Extra[] = [];
  for (const tr of plan.transitions) applyTransition(plan, tracks, tr, extras);
  applyEnds(plan, tracks, extras);
  progress(0.8, "Mixing");
  const mix = mixdown(job, tracks, extras);
  progress(0.9, "Mastering");
  const { loudness, songLoudness } = plan.settings;
  const audio = master(mix, { loudness, songLoudness, windowed: options.window !== undefined });
  const lufs = audio.left.length > SAMPLE_RATE ? integratedLoudness(audio) : Number.NaN;
  progress(1, "Done");
  return {
    audio,
    startsAt: from,
    lufs: Number.isFinite(lufs) ? round(lufs, 1) : null,
    peakDb: round(20 * Math.log10(peak(audio) + 1e-9), 2),
  };
}
