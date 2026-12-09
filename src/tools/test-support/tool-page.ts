import { readFileSync } from "node:fs";
import { vi } from "vitest";
import type { Exported } from "../../boundary/engine-client";
import { analysisFor } from "../../engine/test-support/signals";
import type { ExportFormat, ExportJob } from "../../engine/tools";
import type { Analysis, Progress, Stereo } from "../../engine/types";
import type { ToolDeps } from "../deps";

export type ToolPagePath =
  | "legacy/tools/index.html"
  | "legacy/tools/bpm-finder/index.html"
  | "legacy/tools/key-finder/index.html"
  | "legacy/tools/audio-cutter/index.html"
  | "legacy/tools/join-songs/index.html";

/** Puts a tool page's markup (templates included, scripts left out) into the test document. */
export function openToolPage(path: ToolPagePath): void {
  const page = readFileSync(path, "utf8");
  const from = page.indexOf(">", page.indexOf("<body")) + 1;
  const markup = page.slice(from, page.lastIndexOf("</body>"));
  document.body.innerHTML = markup.replaceAll(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
}

/** A 30 s song at 128 BPM in A minor, as the engine would describe it. */
export function toolAnalysis(extra: Partial<Analysis> = {}): Analysis {
  return {
    ...analysisFor({ bpm: 128, duration: 30, beats: [0.5, 0.97, 1.44], tonic: 9, mode: "minor" }),
    key: { tonic: 9, mode: "minor", name: "A minor", camelot: "8A", confidence: 0.15 },
    beatQuality: 0.8,
    lufs: -12,
    peaks: Array.from({ length: 600 }, (_, i) => (i % 10) / 10),
    ...extra,
  };
}

export const silentAudio = (): Stereo => ({
  left: new Float32Array(4),
  right: new Float32Array(4),
  sampleRate: 44_100,
});

/** An engine that answers at once: every file analyzes to `analysis`, every export is 3 bytes. */
export function fakeTools(analysis: Analysis = toolAnalysis()) {
  const load = vi.fn((_id: string, _audio: Stereo, progress?: Progress) => {
    progress?.(0.5, "Finding the beat grid");
    return Promise.resolve(analysis);
  });
  const exportAudio = vi.fn((_job: ExportJob, _format: ExportFormat, progress?: Progress) => {
    progress?.(0.5, "Encoding MP3");
    const done: Exported = { bytes: new Uint8Array([1, 2, 3]), duration: 4 };
    return Promise.resolve(done);
  });
  const engine = { load, drop: vi.fn<(id: string) => void>(), exportAudio };
  const decode = vi.fn<(bytes: ArrayBuffer) => Promise<Stereo>>(() =>
    Promise.resolve(silentAudio()),
  );
  const deps: ToolDeps = { engine: () => engine, decode };
  return { deps, engine, decode };
}

export const audioFile = (name = "Song.mp3", type = "audio/mpeg"): File =>
  new File([new Uint8Array([1, 2, 3, 4])], name, { type });

/** Puts `files` on a file input and tells the page, as picking files in the dialog would. */
export function pickFiles(input: HTMLInputElement, files: readonly File[]): void {
  Object.defineProperty(input, "files", { value: files, configurable: true });
  input.dispatchEvent(new Event("change"));
}
