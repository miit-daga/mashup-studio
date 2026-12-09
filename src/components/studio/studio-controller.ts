import type { Engine } from "@/boundary/engine-client";
import { helperAvailable } from "@/boundary/helper";
import { clearSaved, helperRemembered, storeSaved } from "@/boundary/saved-state";
import { deleteSongFile } from "@/boundary/store";
import type { Notice } from "@/components/glass/toast";
import type { MixSettings, ProjectInput } from "@/engine/types";
import { Loader } from "@/lib/studio/loader";
import {
  buildProject,
  formatTime,
  moveItem,
  newRow,
  parseTime,
  type Row,
  type Saved,
  type Transition,
} from "@/lib/studio/model";
import { Studio } from "@/lib/studio/studio";
import type { StudioHost } from "./host";
import { MedleyFlow } from "./medley-flow";
import { MixOutput } from "./mix-output";
import { OrderFlow } from "./order-flow";
import { SectionPlayer } from "./section-player";
import { ShareFlow } from "./share-flow";

/**
 * The studio without its views: the saved songs and settings (`Studio`), the engine, playback,
 * rendering, the suggested order, Make my medley and shared links. Views subscribe and call its methods; it
 * tells them when anything changed.
 */

const PLAN_DELAY_MS = 250;
const START_OVER_MS = 4000;

export interface StudioOptions {
  readonly saved: Saved;
  readonly engine: Engine;
  readonly toast: (notice: Notice) => void;
  /** Reloads the page after Start over. */
  readonly reload?: () => void;
}

type TimeField = "start" | "end";

export class StudioController {
  readonly studio: Studio;
  readonly engine: Engine;
  readonly loader: Loader;
  readonly section: SectionPlayer;
  readonly output: MixOutput;
  readonly order: OrderFlow;
  readonly medley: MedleyFlow;
  readonly share: ShareFlow;
  /** Start over was pressed once and waits for the second press. */
  resetArmed = false;
  private readonly listeners = new Set<() => void>();
  private readonly reload: () => void;
  private planTimer: ReturnType<typeof setTimeout> | undefined;
  private resetTimer: ReturnType<typeof setTimeout> | undefined;
  private lastStored: Saved | null = null;
  private booted = false;
  /** Start over has cleared the saved studio; nothing may save it again before the reload. */
  private leaving = false;
  private readonly hashChanged = (): void => void this.share.openLink();

  constructor(options: StudioOptions) {
    this.studio = new Studio(options.saved);
    this.engine = options.engine;
    this.reload =
      options.reload ??
      (() => {
        location.reload();
      });
    this.loader = new Loader(this.studio, this.engine);
    const host: StudioHost = {
      studio: this.studio,
      engine: this.engine,
      emit: () => {
        this.emit();
      },
      stopAll: () => {
        this.stopAll();
      },
      project: () => this.project(),
      projectKey: () => this.projectKey(),
      toast: options.toast,
    };
    this.section = new SectionPlayer(host.emit);
    this.output = new MixOutput(host);
    this.order = new OrderFlow(this.studio, host.stopAll, host.emit);
    this.medley = new MedleyFlow(host, this.output);
    this.share = new ShareFlow(host, this.loader);
    this.studio.onChange(() => {
      this.changed();
    });
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  emit(): void {
    for (const listener of this.listeners) listener();
  }

  private changed(): void {
    if (this.lastStored !== this.studio.saved && !this.leaving) {
      this.lastStored = this.studio.saved;
      storeSaved(this.studio.saved);
    }
    this.order.sync();
    this.medley.sync();
    this.schedulePlan();
    this.emit();
  }

  /**
   * Runs when the page shows the studio. The first time it opens a shared link (or brings back
   * the songs stored in this browser) and checks the helper for people who have used it.
   */
  start(): void {
    window.addEventListener("hashchange", this.hashChanged);
    if (this.booted) return;
    this.booted = true;
    const saved = this.studio.saved.rows;
    void this.share.openLink().then((replaced) => {
      if (!replaced) for (const row of saved) void this.loader.restore(row);
    });
    this.schedulePlan();
    // Contacting the helper on 127.0.0.1 makes browsers ask about local network access, so only
    // check on load for people who have used it before; everyone else is asked on first use.
    if (helperRemembered()) void this.checkHelper();
  }

  /** Runs when the page stops showing the studio: playback stops, the songs stay. */
  stop(): void {
    window.removeEventListener("hashchange", this.hashChanged);
    this.stopAll();
  }

  private async checkHelper(): Promise<void> {
    const online = await helperAvailable();
    if (online !== this.studio.helperOnline) {
      this.studio.helperOnline = online;
      this.emit();
    }
  }

  stopAll(): void {
    this.section.pause();
    this.output.stop();
  }

  keyAt(index: number): string {
    return this.studio.saved.rows[index]?.key ?? "";
  }

  private indexOf(key: string): number {
    return this.studio.saved.rows.findIndex((row) => row.key === key);
  }

  project(): ProjectInput | null {
    const built = buildProject(this.studio.saved, (key) => this.studio.ready(key));
    return "problem" in built ? null : built.project;
  }

  projectKey(): string {
    return JSON.stringify([
      this.studio.saved,
      this.studio.saved.rows.map((row) => this.studio.ready(row.key)),
    ]);
  }

  private schedulePlan(): void {
    clearTimeout(this.planTimer);
    this.planTimer = setTimeout(() => void this.replan(), PLAN_DELAY_MS);
  }

  private async replan(): Promise<void> {
    const { studio } = this;
    const built = buildProject(studio.saved, (key) => studio.ready(key));
    if ("problem" in built) {
      const song = String(built.problem.row + 1);
      studio.plan = null;
      studio.planProblem =
        built.problem.kind === "times"
          ? `Song ${song} needs a start and an end time.`
          : `Song ${song} has no audio yet.`;
      this.emit();
      return;
    }
    try {
      studio.plan = await this.engine.plan(built.project);
      studio.planProblem = null;
    } catch (error: unknown) {
      studio.plan = null;
      studio.planProblem = error instanceof Error ? error.message : "Could not plan the mix.";
    }
    this.emit();
  }

  addRow(): void {
    this.studio.setRows([...this.studio.saved.rows, newRow()]);
    this.studio.changed(true);
  }

  moveRow(key: string, by: number): void {
    const index = this.indexOf(key);
    this.stopAll();
    this.studio.setRows(moveItem(this.studio.saved.rows, index, index + by));
    this.studio.changed(true);
  }

  removeRow(key: string): void {
    const index = this.indexOf(key);
    if (index < 0) return;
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

  editRow(key: string, patch: Partial<Row>): void {
    const index = this.indexOf(key);
    if (index < 0) return;
    if ("start" in patch || "end" in patch) this.studio.runtimeOf(key).suggested = false;
    this.studio.updateRow(index, patch);
    this.studio.changed();
  }

  /** A handle of the waveform moves: the field follows at once, the plan once it is let go. */
  dragTime(key: string, field: TimeField, text: string): void {
    const index = this.indexOf(key);
    if (index < 0) return;
    this.studio.runtimeOf(key).suggested = false;
    this.studio.updateRow(index, { [field]: text });
    this.emit();
  }

  dragEnd(): void {
    this.studio.changed();
  }

  addFile(key: string, file: File): Promise<void> {
    return this.loader.fromFile(key, file);
  }

  addYouTube(key: string, url: string): Promise<void> {
    return this.loader.fromYouTube(key, url);
  }

  /** Sets a song's start and end to its suggested part. */
  suggestPart(key: string): void {
    const runtime = this.studio.runtimeOf(key);
    const part = runtime.analysis?.highlight ?? null;
    const index = this.indexOf(key);
    if (part === null || index < 0) return;
    this.studio.updateRow(index, { start: formatTime(part.start), end: formatTime(part.end) });
    runtime.suggested = true;
    this.studio.changed();
  }

  editTransition(index: number, patch: Partial<Transition>): void {
    this.studio.updateTransition(index, patch);
    this.studio.changed();
  }

  editSettings(patch: Partial<MixSettings>): void {
    const settings = { ...this.studio.saved.settings, ...patch };
    this.studio.saved = { ...this.studio.saved, settings };
    this.studio.changed();
  }

  /** Plays a song's kept section, or pauses it when it already plays. */
  toggleSection(key: string): void {
    if (this.section.playing === key) {
      this.section.pause();
      return;
    }
    const index = this.indexOf(key);
    const row = this.studio.saved.rows[index];
    const plan = this.studio.plan?.songs[index];
    const from = plan?.start ?? parseTime(row?.start ?? "") ?? 0;
    this.listen(key, from, plan?.end ?? parseTime(row?.end ?? ""));
  }

  /** Plays a song's original audio from `from` seconds, to `stopAt` when given. */
  listen(key: string, from: number, stopAt: number | null = null): void {
    const url = this.studio.runtimeOf(key).url;
    if (url === null) return;
    this.stopAll();
    this.section.play(key, url, from, stopAt);
  }

  /** The first press arms Start over for four seconds; the second forgets every song and reloads. */
  startOver(): void {
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.emit();
      this.resetTimer = setTimeout(() => {
        this.resetArmed = false;
        this.emit();
      }, START_OVER_MS);
      return;
    }
    clearTimeout(this.resetTimer);
    this.leaving = true;
    this.stopAll();
    for (const row of this.studio.saved.rows) void deleteSongFile(row.key);
    clearSaved();
    this.reload();
  }
}
