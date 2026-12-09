import { encodeMp3 } from "../encode/mp3";
import { encodeWav } from "../encode/wav";
import type { Analysis, Progress, Stereo } from "../types";
import { cutAudio } from "./cut";
import { joinAudio, matchGains } from "./join";

/** What the single-purpose tool pages ask the engine for: one cut, or whole songs joined. */
export type ExportJob =
  | {
      readonly kind: "cut";
      readonly id: string;
      readonly start: number;
      readonly end: number;
      readonly fadeIn: number;
      readonly fadeOut: number;
    }
  | {
      readonly kind: "join";
      readonly ids: readonly string[];
      readonly crossfade: number;
      readonly matchLoudness: boolean;
    };

/** "preview" is a 16 bit WAV for listening in the page; "wav" is 24 bit for keeping. */
export type ExportFormat = "mp3" | "wav" | "preview";

function sourceOf(sources: ReadonlyMap<string, Stereo>, id: string): Stereo {
  const audio = sources.get(id);
  if (audio === undefined) throw new Error("That song is no longer loaded. Add it again.");
  return audio;
}

/** Runs a job on songs already loaded into the engine. */
export function renderJob(
  job: ExportJob,
  sources: ReadonlyMap<string, Stereo>,
  analyses: ReadonlyMap<string, Analysis>,
): Stereo {
  if (job.kind === "cut") return cutAudio(sourceOf(sources, job.id), job);
  const songs = job.ids.map((id) => sourceOf(sources, id));
  const gains = job.matchLoudness
    ? matchGains(job.ids.map((id) => analyses.get(id)?.lufs ?? -70))
    : job.ids.map(() => 0);
  return joinAudio(
    songs.map((audio, i) => ({ audio, gainDb: gains[i] ?? 0 })),
    job.crossfade,
  );
}

export function encodeAs(audio: Stereo, format: ExportFormat, progress?: Progress): Uint8Array {
  if (format === "mp3") return encodeMp3(audio, 320, progress);
  return encodeWav(audio, format === "wav" ? 24 : 16);
}
