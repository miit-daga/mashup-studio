import type { ExportFormat, ExportJob } from "../engine/tools";
import type { Analysis } from "../engine/types";
import { find } from "../ui/dom";
import { formatTime, newRow, type Row } from "../ui/model";
import { bindWave, drawWave } from "../ui/wave";
import { nextSongId, type ToolDeps } from "./deps";
import {
  attempt,
  bindDropZone,
  loadFile,
  progressText,
  runExport,
  saveFile,
  setText,
} from "./files";
import { baseName, type CutForm, readCut } from "./format";

/** The audio cutter: one file, a waveform with start and end handles, fades, preview, export. */

interface OpenSong {
  readonly id: string;
  readonly name: string;
  readonly analysis: Analysis;
  /** The original file, for listening from any point. */
  readonly url: string;
}

const WAVE_COLOR = "#f0efea";

export class Cutter {
  private song: OpenSong | null = null;
  private previewUrl: string | null = null;
  private readonly baseRow: Row = newRow();
  private readonly editor: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly fields: Record<"start" | "end" | "fadeIn" | "fadeOut", HTMLInputElement>;
  private readonly audio: HTMLAudioElement;
  private readonly buttons: readonly HTMLButtonElement[];

  constructor(
    private readonly root: HTMLElement,
    private readonly deps: ToolDeps,
  ) {
    this.editor = find(root, ".cut-editor", HTMLElement);
    this.canvas = find(root, ".cut-wave", HTMLCanvasElement);
    this.fields = {
      start: find(root, "#cut-start", HTMLInputElement),
      end: find(root, "#cut-end", HTMLInputElement),
      fadeIn: find(root, "#cut-fade-in", HTMLInputElement),
      fadeOut: find(root, "#cut-fade-out", HTMLInputElement),
    };
    this.audio = find(root, ".cut-audio", HTMLAudioElement);
    this.buttons = ["#cut-preview", "#cut-mp3", "#cut-wav"].map((id) =>
      find(root, id, HTMLButtonElement),
    );
  }

  start(): void {
    bindDropZone(find(this.root, ".drop", HTMLElement), (files) => {
      const [file] = files;
      if (file !== undefined) void this.open(file);
    });
    for (const field of Object.values(this.fields)) {
      field.addEventListener("input", () => {
        this.changed();
      });
    }
    const [preview, mp3, wav] = this.buttons;
    preview?.addEventListener("click", () => void this.togglePreview());
    mp3?.addEventListener("click", () => void this.save("mp3"));
    wav?.addEventListener("click", () => void this.save("wav"));
    for (const type of ["play", "pause", "ended"]) {
      this.audio.addEventListener(type, () => {
        if (preview !== undefined)
          preview.textContent = this.audio.paused ? "Play the cut" : "Stop";
      });
    }
    window.addEventListener("resize", () => {
      this.draw();
    });
    bindWave(this.canvas, {
      duration: () => this.song?.analysis.duration ?? 1,
      row: () => this.row(),
      setTime: (field, text) => {
        this.fields[field].value = text;
        this.changed();
      },
      dragEnd: () => undefined,
      listenFrom: (seconds) => {
        this.listen(seconds);
      },
    });
  }

  private status(text: string): void {
    setText(this.root, ".tool-status", text);
  }

  private row(): Row {
    return { ...this.baseRow, start: this.fields.start.value, end: this.fields.end.value };
  }

  private async open(file: File): Promise<void> {
    this.release();
    this.editor.hidden = true;
    const id = nextSongId();
    await attempt(
      "opening a file to cut",
      async () => {
        const analysis = await loadFile(this.deps, id, file, (fraction, message) => {
          this.status(progressText(fraction, message));
        });
        this.song = { id, name: file.name, analysis, url: URL.createObjectURL(file) };
        setText(this.root, ".cut-name", file.name);
        this.fields.start.value = "0:00";
        this.fields.end.value = formatTime(Math.ceil(analysis.duration * 10) / 10, 1);
        this.fields.fadeIn.value = "0";
        this.fields.fadeOut.value = "0";
        this.editor.hidden = false;
        this.status("");
        this.changed();
      },
      (message) => {
        this.status(message);
      },
    );
  }

  /** Lets go of the previous file: in the engine, and the page's audio links. */
  private release(): void {
    this.audio.pause();
    if (this.song !== null) {
      this.deps.engine().drop(this.song.id);
      URL.revokeObjectURL(this.song.url);
      this.song = null;
    }
    this.dropPreview();
  }

  private dropPreview(): void {
    if (this.previewUrl !== null) URL.revokeObjectURL(this.previewUrl);
    this.previewUrl = null;
  }

  private form(): CutForm {
    const { start, end, fadeIn, fadeOut } = this.fields;
    return { start: start.value, end: end.value, fadeIn: fadeIn.value, fadeOut: fadeOut.value };
  }

  private changed(): void {
    if (this.song === null) return;
    const { cut, problem } = readCut(this.form(), this.song.analysis.duration);
    const length =
      cut === null ? problem : `Length of the cut: ${formatTime(cut.end - cut.start, 1)}`;
    setText(this.root, ".cut-length", length);
    // A preview of the old times would be misleading.
    if (this.previewUrl !== null) {
      this.audio.pause();
      this.dropPreview();
    }
    this.draw();
  }

  private draw(): void {
    if (this.song === null) return;
    const input = { analysis: this.song.analysis, row: this.row(), plan: undefined };
    drawWave(this.canvas, { ...input, color: WAVE_COLOR, playhead: null });
  }

  private listen(seconds: number): void {
    if (this.song === null) return;
    this.audio.src = this.song.url;
    this.audio.currentTime = seconds;
    this.play();
  }

  private play(): void {
    this.audio.play().catch(() => {
      this.status("Your browser did not start playback. Press play again.");
    });
  }

  private async togglePreview(): Promise<void> {
    if (!this.audio.paused) {
      this.audio.pause();
      return;
    }
    if (this.previewUrl === null) {
      const bytes = await this.render("preview");
      if (bytes === null) return;
      this.previewUrl = URL.createObjectURL(
        new Blob([new Uint8Array(bytes)], { type: "audio/wav" }),
      );
    }
    this.audio.src = this.previewUrl;
    this.play();
  }

  private async save(format: "mp3" | "wav"): Promise<void> {
    const song = this.song;
    const bytes = await this.render(format);
    if (bytes === null || song === null) return;
    saveFile(
      find(this.root, ".tool-output", HTMLElement),
      bytes,
      `${baseName(song.name)} (cut).${format}`,
    );
  }

  /** Cuts in the engine; null (with the reason shown) when the form or the engine says no. */
  private async render(format: ExportFormat): Promise<Uint8Array | null> {
    const song = this.song;
    if (song === null) return null;
    const { cut, problem } = readCut(this.form(), song.analysis.duration);
    if (cut === null) {
      this.status(problem);
      return null;
    }
    const job: ExportJob = { kind: "cut", id: song.id, ...cut };
    this.setBusy(true);
    const result = await runExport(this.deps, job, format, (text) => {
      this.status(text);
    });
    this.setBusy(false);
    return result?.bytes ?? null;
  }

  private setBusy(busy: boolean): void {
    for (const button of this.buttons) button.disabled = busy;
  }
}
