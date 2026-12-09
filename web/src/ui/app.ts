import type { Engine, Rendered } from "../boundary/engine-client";
import { helperAvailable } from "../boundary/helper";
import { reportError } from "../boundary/log";
import { clearSaved, helperRemembered, storeSaved } from "../boundary/saved-state";
import { deleteSongFile } from "../boundary/store";
import type { ProjectInput } from "../engine/types";
import { find, findAll, toast } from "./dom";
import type { Loader } from "./loader";
import { mixbarElements, updateMixbar, updatePlayhead } from "./mixbar";
import { buildProject, formatTime, moveItem, newRow, parseTime, type Row } from "./model";
import { OrderView } from "./order-view";
import { Practice } from "./practice";
import { bindSettings } from "./settings-view";
import { Share } from "./share";
import {
  buildSongCard,
  buildTransitionRow,
  COLORS,
  type SongActions,
  updateSongCard,
  updateTransitionRow,
} from "./song-view";
import type { Studio } from "./studio";
import { bindWave, drawWave } from "./wave";

/** Wires the studio state to the page: views, planning, rendering and playback. */

export class App {
  private readonly mixbar = mixbarElements();
  private readonly list = find(document, "#songs", HTMLElement);
  private readonly sectionAudio = new Audio();
  private readonly previewAudio = new Audio();
  private readonly mixAudio = new Audio();
  private sectionIndex = -1;
  private sectionStop: number | null = null;
  private previewBusy = false;
  private planTimer: ReturnType<typeof setTimeout> | undefined;
  private readonly order: OrderView;
  private readonly practice: Practice;

  constructor(
    private readonly studio: Studio,
    private readonly engine: Engine,
    private readonly loader: Loader,
  ) {
    this.order = new OrderView(studio, () => {
      this.stopAll();
    });
    this.practice = new Practice({
      studio,
      engine,
      mixAudio: this.mixAudio,
      projectKey: () => this.projectKey(),
      project: () => this.project(),
      refresh: () => {
        this.refresh();
      },
      progress: () => {
        updateMixbar(this.mixbar, this.studio, false, false);
      },
    });
  }

  start(): void {
    this.studio.onChange((structural) => {
      storeSaved(this.studio.saved);
      if (structural) this.rebuild();
      else this.refresh();
      this.schedulePlan();
    });
    const showSettings = bindSettings(this.studio.saved.settings, (settings) => {
      this.studio.saved = { ...this.studio.saved, settings };
      this.studio.changed();
    });
    const share = new Share({
      studio: this.studio,
      engine: this.engine,
      loader: this.loader,
      showSettings,
      beforeReplace: () => {
        this.stopAll();
      },
    });
    share.bind();
    this.order.bind();
    this.practice.bind();
    this.bindButtons();
    this.rebuild();
    const saved = this.studio.saved.rows;
    void share.openLink().then((replaced) => {
      if (!replaced) for (const row of saved) void this.loader.restore(row);
    });
    // Contacting the helper on 127.0.0.1 makes browsers ask about local network access, so only
    // check on load for people who have used it before; everyone else is asked on first use.
    if (helperRemembered()) void this.checkHelper();
    requestAnimationFrame(() => {
      this.tick();
    });
  }

  private async checkHelper(): Promise<void> {
    const online = await helperAvailable();
    if (online !== this.studio.helperOnline) {
      this.studio.helperOnline = online;
      this.refresh();
    }
  }

  private actions(): SongActions {
    return {
      file: (i, file) => void this.loader.fromFile(this.keyAt(i), file),
      youtube: (i, url) => void this.loader.fromYouTube(this.keyAt(i), url),
      move: (i, by) => {
        this.stopAll();
        this.studio.setRows(moveItem(this.studio.saved.rows, i, i + by));
        this.studio.changed(true);
      },
      remove: (i) => {
        this.removeRow(i);
      },
      edit: (i, patch) => {
        if ("start" in patch || "end" in patch)
          this.studio.runtimeOf(this.keyAt(i)).suggested = false;
        this.studio.updateRow(i, patch);
        this.studio.changed();
      },
      playSection: (i) => {
        this.toggleSection(i);
      },
      preview: (i) => void this.preview(i),
      suggest: (i) => {
        this.suggestPart(i);
      },
    };
  }

  /** Sets a song's start and end to its suggested part. */
  private suggestPart(index: number): void {
    const runtime = this.studio.runtimeOf(this.keyAt(index));
    const part = runtime.analysis?.highlight ?? null;
    if (part === null) return;
    this.studio.updateRow(index, { start: formatTime(part.start), end: formatTime(part.end) });
    runtime.suggested = true;
    this.studio.changed();
  }

  private keyAt(index: number): string {
    return this.studio.saved.rows[index]?.key ?? "";
  }

  private removeRow(index: number): void {
    const key = this.keyAt(index);
    this.stopAll();
    this.engine.drop(key);
    void deleteSongFile(key);
    const rows = this.studio.saved.rows.filter((_, i) => i !== index);
    const transitions = this.studio.saved.transitions.filter(
      (_, i) => i !== Math.min(index, rows.length - 1),
    );
    this.studio.setRows(rows.length > 0 ? rows : [newRow()], transitions);
    this.studio.changed(true);
  }

  private rebuild(): void {
    const rows = this.studio.saved.rows;
    const actions = this.actions();
    const nodes = rows.flatMap((row, i) => {
      const card = buildSongCard(row, i, rows.length, actions);
      this.bindCardWave(card, i);
      return i < rows.length - 1 ? [card, buildTransitionRow(i, this.studio, actions)] : [card];
    });
    this.list.replaceChildren(...nodes);
    this.refresh();
  }

  private bindCardWave(card: HTMLElement, index: number): void {
    bindWave(find(card, ".wave", HTMLCanvasElement), {
      duration: () => this.studio.runtimeOf(this.keyAt(index)).analysis?.duration ?? 1,
      row: () => this.studio.saved.rows[index] ?? newRow(),
      setTime: (field, text) => {
        this.studio.runtimeOf(this.keyAt(index)).suggested = false;
        this.studio.updateRow(index, { [field]: text });
        find(card, field === "start" ? ".in-start" : ".in-end", HTMLInputElement).value = text;
        this.drawWave(index);
      },
      dragEnd: () => {
        this.studio.changed();
      },
      listenFrom: (seconds) => {
        this.playSource(index, seconds, null);
      },
    });
  }

  private refresh(): void {
    const plan = this.studio.plan;
    for (const card of findAll(this.list, ".song", HTMLElement)) {
      const i = Number(card.dataset["index"]);
      const row = this.studio.saved.rows[i];
      if (row === undefined) continue;
      updateSongCard(card, this.studio, row, plan?.songs[i]);
      this.drawWave(i);
    }
    for (const node of findAll(this.list, ".trans", HTMLElement)) {
      updateTransitionRow(node, plan?.transitions[Number(node.dataset["index"])], this.previewBusy);
    }
    const notice = find(document, "#notice", HTMLElement);
    notice.hidden = this.studio.planProblem === null || plan !== null;
    notice.textContent = this.studio.planProblem ?? "";
    updateMixbar(this.mixbar, this.studio, this.isCurrent(), !this.mixAudio.paused);
    this.order.update();
    this.practice.update();
  }

  private drawWave(index: number): void {
    const row = this.studio.saved.rows[index];
    const analysis = row === undefined ? null : this.studio.runtimeOf(row.key).analysis;
    const card = this.list.querySelector(`.song[data-index="${String(index)}"]`);
    if (row === undefined || analysis === null || !(card instanceof HTMLElement)) return;
    const playing = this.sectionIndex === index && !this.sectionAudio.paused;
    drawWave(find(card, ".wave", HTMLCanvasElement), {
      analysis,
      row,
      plan: this.studio.plan?.songs[index],
      color: COLORS[index % COLORS.length] ?? "#a3a29a",
      playhead: playing ? this.sectionAudio.currentTime : null,
    });
  }

  private projectKey(): string {
    return JSON.stringify([
      this.studio.saved,
      this.studio.saved.rows.map((r) => this.studio.ready(r.key)),
    ]);
  }

  private isCurrent(): boolean {
    return this.studio.output !== null && this.studio.output.key === this.projectKey();
  }

  private schedulePlan(): void {
    clearTimeout(this.planTimer);
    this.planTimer = setTimeout(() => void this.replan(), 250);
  }

  private problemText(kind: "not-ready" | "times", row: number): string {
    return kind === "times"
      ? `Song ${String(row + 1)} needs a start and an end time.`
      : `Song ${String(row + 1)} has no audio yet.`;
  }

  private project(): ProjectInput | null {
    const built = buildProject(this.studio.saved, (key) => this.studio.ready(key));
    return "problem" in built ? null : built.project;
  }

  private async replan(): Promise<void> {
    const built = buildProject(this.studio.saved, (key) => this.studio.ready(key));
    if ("problem" in built) {
      this.studio.plan = null;
      this.studio.planProblem = this.problemText(built.problem.kind, built.problem.row);
      this.refresh();
      return;
    }
    try {
      this.studio.plan = await this.engine.plan(built.project);
      this.studio.planProblem = null;
    } catch (error: unknown) {
      this.studio.plan = null;
      this.studio.planProblem = error instanceof Error ? error.message : "Could not plan the mix.";
    }
    this.refresh();
  }

  private async render(): Promise<void> {
    const project = this.project();
    if (project === null) return;
    const key = this.projectKey();
    this.stopAll();
    this.studio.rendering = { fraction: 0, message: "Starting" };
    this.studio.renderError = null;
    this.refresh();
    try {
      const result = await this.engine.render(project, null, (fraction, message) => {
        this.studio.rendering = { fraction, message };
        updateMixbar(this.mixbar, this.studio, false, false);
      });
      this.useRender(result, key);
    } catch (error: unknown) {
      reportError("render", error);
      this.studio.renderError = error instanceof Error ? error.message : "Render failed.";
    }
    this.studio.rendering = null;
    this.refresh();
  }

  private useRender(result: Rendered, key: string): void {
    for (const url of [this.studio.output?.wavUrl, this.studio.output?.mp3Url]) {
      if (url !== undefined && url !== null) URL.revokeObjectURL(url);
    }
    const wavUrl = URL.createObjectURL(
      new Blob([new Uint8Array(result.wav)], { type: "audio/wav" }),
    );
    const mp3Url =
      result.mp3 === null
        ? null
        : URL.createObjectURL(new Blob([new Uint8Array(result.mp3)], { type: "audio/mpeg" }));
    this.studio.output = {
      key,
      wavUrl,
      mp3Url,
      duration: result.duration,
      lufs: result.lufs,
      peakDb: result.peakDb,
    };
    this.mixAudio.src = mp3Url ?? wavUrl;
  }

  private async preview(index: number): Promise<void> {
    const project = this.project();
    if (project === null || this.previewBusy) return;
    this.previewBusy = true;
    this.refresh();
    try {
      const result = await this.engine.render(project, index);
      this.stopAll();
      URL.revokeObjectURL(this.previewAudio.src);
      this.previewAudio.src = URL.createObjectURL(
        new Blob([new Uint8Array(result.wav)], { type: "audio/wav" }),
      );
      await this.previewAudio.play();
    } catch (error: unknown) {
      toast(error instanceof Error ? error.message : "Preview failed.");
    }
    this.previewBusy = false;
    this.refresh();
  }

  private playSource(index: number, from: number, stopAt: number | null): void {
    const url = this.studio.runtimeOf(this.keyAt(index)).url;
    if (url === null) return;
    this.stopAll();
    if (this.sectionAudio.src !== url) this.sectionAudio.src = url;
    this.sectionIndex = index;
    this.sectionStop = stopAt;
    this.sectionAudio.currentTime = from;
    void this.sectionAudio.play();
  }

  private toggleSection(index: number): void {
    if (this.sectionIndex === index && !this.sectionAudio.paused) {
      this.sectionAudio.pause();
      return;
    }
    const row: Row | undefined = this.studio.saved.rows[index];
    const plan = this.studio.plan?.songs[index];
    this.playSource(
      index,
      plan?.start ?? parseTime(row?.start ?? "") ?? 0,
      plan?.end ?? parseTime(row?.end ?? ""),
    );
  }

  private stopAll(): void {
    for (const audio of [this.sectionAudio, this.previewAudio, this.mixAudio]) audio.pause();
  }

  private bindButtons(): void {
    this.mixbar.render.addEventListener("click", () => void this.render());
    this.mixbar.play.addEventListener("click", () => {
      if (this.mixAudio.paused) {
        this.stopAll();
        void this.mixAudio.play();
      } else this.mixAudio.pause();
    });
    this.mixbar.overview.addEventListener("click", (event) => {
      const output = this.studio.output;
      if (output === null || !this.isCurrent()) return;
      const rect = this.mixbar.overview.getBoundingClientRect();
      this.mixAudio.currentTime = ((event.clientX - rect.left) / rect.width) * output.duration;
      if (this.mixAudio.paused) void this.mixAudio.play();
    });
    find(document, "#btn-add", HTMLButtonElement).addEventListener("click", () => {
      this.studio.setRows([...this.studio.saved.rows, newRow()]);
      this.studio.changed(true);
    });
    this.bindReset();
  }

  private bindReset(): void {
    const reset = find(document, "#btn-reset", HTMLButtonElement);
    let armed = false;
    reset.addEventListener("click", () => {
      if (!armed) {
        armed = true;
        reset.classList.add("confirm");
        reset.textContent = "Click again to remove all songs";
        setTimeout(() => {
          armed = false;
          reset.classList.remove("confirm");
          reset.textContent = "Start over";
        }, 4000);
        return;
      }
      for (const row of this.studio.saved.rows) void deleteSongFile(row.key);
      clearSaved();
      location.reload();
    });
  }

  private tick(): void {
    if (this.sectionIndex >= 0 && !this.sectionAudio.paused) {
      if (this.sectionStop !== null && this.sectionAudio.currentTime >= this.sectionStop)
        this.sectionAudio.pause();
      this.drawWave(this.sectionIndex);
    }
    for (const button of findAll(this.list, ".act-play", HTMLButtonElement)) {
      const i = Number(button.closest(".song")?.getAttribute("data-index"));
      button.textContent =
        this.sectionIndex === i && !this.sectionAudio.paused ? "Pause" : "Play section";
    }
    const total = this.studio.output?.duration ?? this.studio.plan?.duration ?? 0;
    updatePlayhead(
      this.mixbar,
      this.isCurrent() ? this.mixAudio.currentTime : 0,
      total,
      this.isCurrent(),
    );
    const playing = !this.mixAudio.paused;
    this.mixbar.play.classList.toggle("playing", playing);
    this.mixbar.play.setAttribute("aria-label", playing ? "Pause mix" : "Play mix");
    requestAnimationFrame(() => {
      this.tick();
    });
  }
}
