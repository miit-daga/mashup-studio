import { mixableKeys } from "../engine/tools/keys";
import type { Analysis } from "../engine/types";
import { cloneTemplate, find } from "../ui/dom";
import { nextSongId, type ToolDeps } from "./deps";
import { attempt, bindDropZone, loadFile, optional, progressText, setText } from "./files";
import {
  analysisNotes,
  bpmText,
  gridText,
  keyConfidenceText,
  shiftTempo,
  type TempoMult,
  tempoReadout,
} from "./format";

/**
 * The BPM finder and the key finder: one result card per file. Both pages share this code;
 * each page's card template decides which readings it shows and which come first.
 */

function bindTempoButtons(card: HTMLElement, analysis: Analysis): void {
  let mult: TempoMult = 1;
  const half = optional(card, ".r-half", HTMLButtonElement);
  const double = optional(card, ".r-double", HTMLButtonElement);
  const show = (): void => {
    setText(card, ".r-bpm", tempoReadout(analysis, mult));
    setText(card, ".r-detected", mult === 1 ? "" : `Detected as ${bpmText(analysis.bpm)}`);
    if (half !== null) half.disabled = mult === 0.5;
    if (double !== null) double.disabled = mult === 2;
  };
  const shift = (direction: "half" | "double") => (): void => {
    mult = shiftTempo(mult, direction);
    show();
  };
  half?.addEventListener("click", shift("half"));
  double?.addEventListener("click", shift("double"));
  const actions = optional(card, ".r-tempo-actions", HTMLElement);
  if (actions !== null) actions.hidden = analysis.beatMethod === "none";
  show();
}

function showAnalysis(card: HTMLElement, analysis: Analysis): void {
  const { key } = analysis;
  setText(card, ".r-status", "");
  find(card, ".figures", HTMLElement).hidden = false;
  setText(card, ".r-key", key.name);
  setText(card, ".r-camelot", key.camelot);
  setText(card, ".r-keyconf", keyConfidenceText(key.confidence));
  setText(card, ".r-grid", gridText(analysis.beatQuality));
  const mixable = mixableKeys(key.camelot).map((k) => `${k.name} (${k.camelot})`);
  setText(card, ".r-mix", mixable.join(", "));
  setText(card, ".r-note", analysisNotes(analysis).join(" "));
  bindTempoButtons(card, analysis);
}

export class AnalyzeTool {
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly root: HTMLElement,
    private readonly deps: ToolDeps,
  ) {}

  start(): void {
    bindDropZone(find(this.root, ".drop", HTMLElement), (files) => {
      for (const file of files) this.enqueue(file);
    });
  }

  /** Files are analyzed one at a time, so a stack of long songs never fills the memory. */
  private enqueue(file: File): void {
    const card = cloneTemplate("tpl-result");
    setText(card, ".r-name", file.name);
    setText(card, ".r-status", "Waiting for the files before it");
    find(this.root, ".results", HTMLElement).append(card);
    this.queue = this.queue.then(() => this.analyze(file, card));
  }

  private async analyze(file: File, card: HTMLElement): Promise<void> {
    const id = nextSongId();
    await attempt(
      "analyzing a file",
      async () => {
        const analysis = await loadFile(this.deps, id, file, (fraction, message) => {
          setText(card, ".r-status", progressText(fraction, message));
        });
        // Only the readings are kept; the audio is released straight away.
        this.deps.engine().drop(id);
        showAnalysis(card, analysis);
      },
      (message) => {
        setText(card, ".r-status", message);
        card.classList.add("failed");
      },
    );
  }
}
