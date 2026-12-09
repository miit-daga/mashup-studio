import type { Exported } from "@/boundary/engine-client";
import type { ExportFormat, ExportJob } from "@/engine/tools";
import type { Analysis, Progress, Stereo } from "@/engine/types";

/** What the tool pages need from the audio engine; `EngineClient` runs it in a worker. */
export interface ToolEngine {
  load: (id: string, audio: Stereo, progress?: Progress) => Promise<Analysis>;
  drop: (id: string) => void;
  exportAudio: (job: ExportJob, format: ExportFormat, progress?: Progress) => Promise<Exported>;
}

export interface ToolDeps {
  /** The engine is started on first use, so the page itself loads without the worker. */
  readonly engine: () => ToolEngine;
  readonly decode: (bytes: ArrayBuffer) => Promise<Stereo>;
}

let counter = 0;

/** A fresh id for a song handed to the engine. */
export function nextSongId(): string {
  counter += 1;
  return `tool-${String(counter)}`;
}
