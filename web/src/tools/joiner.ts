import type { ExportJob } from "../engine/tools";
import { joinedLength } from "../engine/tools/join";
import type { Analysis } from "../engine/types";
import { cloneTemplate, find } from "../ui/dom";
import { formatTime, moveItem } from "../ui/model";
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
import { fadeSeconds } from "./format";

/** Join songs: whole files in list order, an equal-power crossfade between each pair. */

interface JoinSong {
  readonly id: string;
  readonly name: string;
  status: string;
  analysis: Analysis | null;
  failed: boolean;
}

type Action = "up" | "down" | "remove";

/** Seconds per sample unit used for the length estimate (the engine works at 44.1 kHz). */
const RATE = 44_100;

export class Joiner {
  private songs: JoinSong[] = [];
  private queue: Promise<void> = Promise.resolve();
  private busy = false;
  private readonly list: HTMLElement;
  private readonly crossfade: HTMLInputElement;
  private readonly match: HTMLInputElement;
  private readonly buttons: readonly HTMLButtonElement[];

  constructor(
    private readonly root: HTMLElement,
    private readonly deps: ToolDeps,
  ) {
    this.list = find(root, ".join-list", HTMLElement);
    this.crossfade = find(root, "#join-crossfade", HTMLInputElement);
    this.match = find(root, "#join-match", HTMLInputElement);
    this.buttons = ["#join-mp3", "#join-wav"].map((id) => find(root, id, HTMLButtonElement));
  }

  start(): void {
    bindDropZone(find(this.root, ".drop", HTMLElement), (files) => {
      for (const file of files) this.add(file);
    });
    this.crossfade.addEventListener("input", () => {
      this.render();
    });
    const [mp3, wav] = this.buttons;
    mp3?.addEventListener("click", () => void this.save("mp3"));
    wav?.addEventListener("click", () => void this.save("wav"));
    this.list.addEventListener("click", (event) => {
      const button = event.target instanceof Element ? event.target.closest("button") : null;
      const id = button?.closest("li")?.dataset["id"];
      const action = button?.dataset["action"];
      if (id !== undefined && (action === "up" || action === "down" || action === "remove")) {
        this.act(id, action);
      }
    });
    this.render();
  }

  private status(text: string): void {
    setText(this.root, ".tool-status", text);
  }

  /** Songs load one at a time, so a stack of long files never fills the memory. */
  private add(file: File): void {
    const song: JoinSong = {
      id: nextSongId(),
      name: file.name,
      status: "Waiting for the files before it",
      analysis: null,
      failed: false,
    };
    this.songs.push(song);
    this.render();
    this.queue = this.queue.then(() => this.load(song, file));
  }

  private async load(song: JoinSong, file: File): Promise<void> {
    const analysis = await attempt(
      "adding a song to join",
      () =>
        loadFile(this.deps, song.id, file, (fraction, message) => {
          song.status = progressText(fraction, message);
          this.render();
        }),
      (message) => {
        song.status = message;
        song.failed = true;
      },
    );
    if (analysis !== null) {
      song.analysis = analysis;
      song.status = formatTime(analysis.duration, 0);
    }
    // A song removed while it loaded is released as soon as the engine has it.
    if (!this.songs.includes(song)) this.deps.engine().drop(song.id);
    this.render();
  }

  private act(id: string, action: Action): void {
    const index = this.songs.findIndex((song) => song.id === id);
    const song = this.songs[index];
    if (song === undefined) return;
    if (action === "remove") {
      this.songs.splice(index, 1);
      if (song.analysis !== null) this.deps.engine().drop(song.id);
    } else {
      this.songs = moveItem(this.songs, index, action === "up" ? index - 1 : index + 1);
    }
    this.render();
    // Keep keyboard focus on the song that moved.
    const again = this.list.querySelector(`li[data-id="${id}"] [data-action="${action}"]`);
    if (again instanceof HTMLButtonElement && !again.disabled) again.focus();
  }

  private ready(): JoinSong[] {
    return this.songs.filter((song) => song.analysis !== null);
  }

  private render(): void {
    this.list.replaceChildren(...this.songs.map((song, i) => this.item(song, i)));
    const ready = this.ready();
    const loading = this.songs.some((song) => song.analysis === null && !song.failed);
    for (const button of this.buttons) button.disabled = this.busy || loading || ready.length < 2;
    const lengths = ready.map((song) => Math.round((song.analysis?.duration ?? 0) * RATE));
    const seconds = joinedLength(lengths, fadeSeconds(this.crossfade.value) * RATE) / RATE;
    setText(
      this.root,
      ".join-length",
      ready.length < 2
        ? "Add at least two songs."
        : `Length of the joined file: ${formatTime(seconds, 0)}`,
    );
  }

  private item(song: JoinSong, index: number): HTMLElement {
    const node = cloneTemplate("tpl-song");
    node.dataset["id"] = song.id;
    node.classList.toggle("failed", song.failed);
    setText(node, ".r-name", song.name);
    setText(node, ".r-status", song.status);
    const labels: Record<Action, string> = {
      up: `Move ${song.name} up`,
      down: `Move ${song.name} down`,
      remove: `Remove ${song.name}`,
    };
    for (const button of node.querySelectorAll("button")) {
      const action = button.dataset["action"];
      if (action === "up" || action === "down" || action === "remove") {
        button.setAttribute("aria-label", labels[action]);
      }
      button.disabled =
        (action === "up" && index === 0) || (action === "down" && index === this.songs.length - 1);
    }
    return node;
  }

  private async save(format: "mp3" | "wav"): Promise<void> {
    const job: ExportJob = {
      kind: "join",
      ids: this.ready().map((song) => song.id),
      crossfade: fadeSeconds(this.crossfade.value),
      matchLoudness: this.match.checked,
    };
    this.busy = true;
    this.render();
    const result = await runExport(this.deps, job, format, (text) => {
      this.status(text);
    });
    this.busy = false;
    this.render();
    if (result === null) return;
    saveFile(find(this.root, ".tool-output", HTMLElement), result.bytes, `Joined songs.${format}`);
  }
}
