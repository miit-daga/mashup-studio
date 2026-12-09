import type { Exported } from "@/boundary/engine-client";
import { reportError } from "@/boundary/log";
import type { ExportFormat, ExportJob } from "@/engine/tools";
import type { Analysis, Progress, Stereo } from "@/engine/types";
import type { ToolDeps } from "./deps";

/** Reading picked files into the engine, running exports and saving what comes back. */

const AUDIO_NAME = /\.(?:mp3|m4a|aac|wav|aif|aiff|ogg|oga|opus|flac|webm)$/i;

/** What the file inputs accept, as the old pages did. */
export const AUDIO_ACCEPT = "audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus,.flac";

export const isAudio = (file: File): boolean =>
  file.type.startsWith("audio/") || AUDIO_NAME.test(file.name);

/** The audio files among `files`; only the first one when the tool takes one file. */
export function audioFiles(files: ArrayLike<File>, multiple: boolean): File[] {
  const audio = Array.from(files).filter(isAudio);
  return multiple ? audio : audio.slice(0, 1);
}

/** Decode a file in the page and hand it to the engine for analysis. */
export async function loadFile(
  deps: ToolDeps,
  id: string,
  file: File,
  progress: Progress,
): Promise<Analysis> {
  progress(0, "Reading the file");
  let audio: Stereo;
  try {
    audio = await deps.decode(await file.arrayBuffer());
  } catch {
    throw new Error(
      "This file could not be read as audio. Try an MP3, M4A, WAV, OGG or FLAC file.",
    );
  }
  return deps.engine().load(id, audio, progress);
}

/** "Finding the beat grid, 40%" */
export const progressText = (fraction: number, message: string): string =>
  `${message}, ${String(Math.round(fraction * 100))}%`;

/** Runs `work`; a failure is reported, its message shown with `show`, and null returned. */
export async function attempt<T>(
  context: string,
  work: () => Promise<T>,
  show: (message: string) => void,
): Promise<T | null> {
  try {
    return await work();
  } catch (error: unknown) {
    reportError(context, error);
    show(error instanceof Error ? error.message : "Something went wrong. Try again.");
    return null;
  }
}

/** Runs an export in the engine; progress and any failure are shown with `status`. */
export async function runExport(
  deps: ToolDeps,
  job: ExportJob,
  format: ExportFormat,
  status: (text: string) => void,
): Promise<Exported | null> {
  const result = await attempt(
    "exporting audio",
    () =>
      deps.engine().exportAudio(job, format, (fraction, message) => {
        status(progressText(fraction, message));
      }),
    status,
  );
  if (result !== null) status("");
  return result;
}

/** A link to a saved file, kept on the page in case the browser blocked the download. */
export interface SavedFile {
  readonly url: string;
  readonly name: string;
}

/** Wraps encoded bytes in an object URL named for download. Release it with `URL.revokeObjectURL`. */
export function savedFile(bytes: Uint8Array, name: string): SavedFile {
  const type = name.endsWith(".mp3") ? "audio/mpeg" : "audio/wav";
  return { url: URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type })), name };
}

/** Starts the download of a saved file. */
export function startDownload(file: SavedFile): void {
  const link = document.createElement("a");
  link.href = file.url;
  link.download = file.name;
  link.click();
}
