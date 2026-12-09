import { render } from "@testing-library/react";
import type { ReactElement } from "react";
import { vi } from "vitest";
import type { Exported } from "@/boundary/engine-client";
import { analysisFor } from "@/engine/test-support/signals";
import type { ExportFormat, ExportJob } from "@/engine/tools";
import type { Analysis, Progress, Stereo } from "@/engine/types";
import type { ToolDeps } from "../deps";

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

const silentAudio = (): Stereo => ({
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

let current: ToolDeps | null = null;

/**
 * What `useToolDeps` gives the tool `renderTool` rendered last. Tool tests mock the hook with it:
 * `vi.mock("./use-tool-deps", () => ({ useToolDeps: () => renderedToolDeps() }))`.
 */
export function renderedToolDeps(): ToolDeps {
  if (current === null) throw new Error("renderTool has not rendered a tool yet");
  return current;
}

/** Renders a tool with the stand-in engine. */
export function renderTool(tool: ReactElement, deps: ToolDeps) {
  current = deps;
  return render(tool);
}

/** An audio file with a name, as the file picker or a drop would hand it over. */
export function audioFile(name: string, type = "audio/mpeg"): File {
  return new File([new Uint8Array([0, 1, 2])], name, { type });
}
