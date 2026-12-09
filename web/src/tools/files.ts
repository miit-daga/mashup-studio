import type { Exported } from "../boundary/engine-client";
import { reportError } from "../boundary/log";
import type { ExportFormat, ExportJob } from "../engine/tools";
import type { Analysis, Progress, Stereo } from "../engine/types";
import { find, make } from "../ui/dom";
import type { ToolDeps } from "./deps";

/** Picking and dropping files, reading them into the engine, and saving what comes back. */

const AUDIO_NAME = /\.(?:mp3|m4a|aac|wav|aif|aiff|ogg|oga|opus|flac|webm)$/i;

const isAudio = (file: File): boolean =>
  file.type.startsWith("audio/") || AUDIO_NAME.test(file.name);

/**
 * The drop zone holds a file input (its label is the visible button). Dropped files that are not
 * audio are ignored; a single-file input keeps only the first.
 */
export function bindDropZone(zone: HTMLElement, onFiles: (files: File[]) => void): void {
  const input = find(zone, "input[type=file]", HTMLInputElement);
  const take = (files: ArrayLike<File>): void => {
    const audio = Array.from(files).filter(isAudio);
    if (audio.length > 0) onFiles(input.multiple ? audio : audio.slice(0, 1));
  };
  input.addEventListener("change", () => {
    take(input.files ?? []);
    input.value = "";
  });
  zone.addEventListener("dragover", (event) => {
    event.preventDefault();
    zone.classList.add("over");
  });
  zone.addEventListener("dragleave", () => {
    zone.classList.remove("over");
  });
  zone.addEventListener("drop", (event) => {
    event.preventDefault();
    zone.classList.remove("over");
    take(event.dataTransfer?.files ?? []);
  });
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

/** An element some pages have and others don't; null when this page has none. */
export function optional<T extends Element>(
  root: ParentNode,
  selector: string,
  type: abstract new (...args: never[]) => T,
): T | null {
  const node = root.querySelector(selector);
  return node instanceof type ? node : null;
}

/** Sets the text of `selector` inside `root` when the page has that element. */
export function setText(root: ParentNode, selector: string, text: string): void {
  const node = root.querySelector(selector);
  if (node !== null) node.textContent = text;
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

/**
 * Starts the download of `bytes` and leaves a link in `output` in case the browser blocked it.
 * The previous link's memory is released first.
 */
export function saveFile(output: HTMLElement, bytes: Uint8Array, name: string): void {
  const old = output.querySelector("a");
  if (old !== null) URL.revokeObjectURL(old.href);
  const type = name.endsWith(".mp3") ? "audio/mpeg" : "audio/wav";
  const link = make("a", "", name);
  link.href = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type }));
  link.download = name;
  output.replaceChildren("Saved. If the download did not start, use this link: ", link);
  link.click();
}
