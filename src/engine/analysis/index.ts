import { integratedLoudness } from "../dsp/loudness";
import type { Analysis, Progress, Stereo } from "../types";
import { beatGrid } from "./beatgrid";
import { downbeatPhase } from "./downbeat";
import { barFeatures, pickHighlight } from "./highlight";
import { chromaFrames, keyFromProfile, meanChroma } from "./key";
import { computePeaks, PEAKS_PER_SECOND } from "./peaks";
import { resample, toMono } from "./resample";
import { round } from "./series";

/** Beat, key and downbeat analysis run at this rate: enough bandwidth, a quarter of the work. */
const ANALYSIS_RATE = 22_050;
/** Loudness of audio too short or too quiet to measure; also the BS.1770 absolute gate. */
const SILENT_LUFS = -70;

function loudness(audio: Stereo, duration: number): number {
  if (duration <= 0.5) return SILENT_LUFS;
  const lufs = integratedLoudness(audio);
  return Number.isFinite(lufs) ? round(lufs, 2) : SILENT_LUFS;
}

const noop: Progress = () => undefined;

/** Tempo, beat grid, bar phase, key, loudness and waveform peaks of one song. */
export function analyze(audio: Stereo, progress: Progress = noop): Analysis {
  const duration = audio.left.length / audio.sampleRate;
  progress(0, "Measuring loudness");
  const lufs = loudness(audio, duration);
  const peaks = computePeaks(audio);
  progress(0.1, "Resampling");
  const signal = resample(toMono(audio), audio.sampleRate, ANALYSIS_RATE);
  progress(0.2, "Finding the beat grid");
  const grid = beatGrid(signal, ANALYSIS_RATE);
  progress(0.6, "Finding bar starts");
  const phase = downbeatPhase(signal, ANALYSIS_RATE, grid.beats);
  progress(0.8, "Detecting the key");
  const chroma = chromaFrames(signal, ANALYSIS_RATE);
  const key = keyFromProfile(meanChroma(chroma));
  progress(0.95, "Looking for the chorus");
  const bars = barFeatures({
    signal,
    sampleRate: ANALYSIS_RATE,
    beats: grid.beats,
    downbeatPhase: phase,
    chroma,
  });
  const highlight = pickHighlight(bars, signal.length / ANALYSIS_RATE);
  progress(1, "Done");
  return {
    duration,
    bpm: round(grid.bpm, 2),
    beats: grid.beats.map((b) => round(b, 4)),
    downbeatPhase: phase,
    beatMethod: grid.method,
    beatQuality: grid.quality,
    key,
    lufs,
    peaks,
    peaksPerSecond: PEAKS_PER_SECOND,
    highlight,
  };
}
