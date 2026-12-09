import { AnalyzeTool } from "./analyze-tool";
import { Cutter } from "./cutter";
import type { ToolDeps } from "./deps";
import { Joiner } from "./joiner";

type MakeTool = (root: HTMLElement, deps: ToolDeps) => { start: () => void };

const TOOLS: Readonly<Record<string, MakeTool>> = {
  bpm: (root, deps) => new AnalyzeTool(root, deps),
  key: (root, deps) => new AnalyzeTool(root, deps),
  cut: (root, deps) => new Cutter(root, deps),
  join: (root, deps) => new Joiner(root, deps),
};

/** Starts the tool the page asks for with `data-tool`; the tools index has none. */
export function startTool(doc: Document, deps: ToolDeps): void {
  const root = doc.querySelector("[data-tool]");
  if (!(root instanceof HTMLElement)) return;
  TOOLS[root.dataset["tool"] ?? ""]?.(root, deps).start();
}
