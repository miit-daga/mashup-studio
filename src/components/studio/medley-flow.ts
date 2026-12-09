import { buildProject, fillEmptyTimes, type ProjectProblem } from "@/lib/studio/model";
import type { StudioHost } from "./host";
import type { MixOutput } from "./mix-output";

/**
 * "Make my medley": fills the songs' empty times with their suggested parts, then renders the
 * mix, in one press. It never reorders songs, never changes a time that is set and keeps the
 * transitions and settings. Pressed while songs are loading, it waits and runs once they are.
 */

export type MedleyTone = "info" | "error" | "done";

type Check =
  | { readonly kind: "ready" }
  | { readonly kind: "waiting"; readonly count: number }
  | { readonly kind: "problem"; readonly text: string };

const plural = new Intl.PluralRules("en");
const songList = new Intl.ListFormat("en", { type: "conjunction" });

const songsWord = (count: number): string => (plural.select(count) === "one" ? "song" : "songs");

/** A message from elsewhere, ending in a full stop so another sentence can follow it. */
function sentence(text: string): string {
  const trimmed = text.trim();
  return /[.!?…]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function waitingText(count: number): string {
  return `Waiting for ${String(count)} ${songsWord(count)} to finish loading. Your medley renders right after.`;
}

function projectText({ kind, row }: ProjectProblem): string {
  const song = `Song ${String(row + 1)}`;
  return kind === "times"
    ? `${song} has a start or end that isn't a time. Write it like 1:30, or clear it to use the song's best part.`
    : `${song} has no audio yet. Add it, then make your medley.`;
}

function doneText(filled: readonly number[]): string {
  const ready = "Your medley is ready. Play or download it in the mix bar.";
  if (filled.length === 0) return ready;
  const songs = songList.format(filled.map(String));
  return `${ready} Filled in empty times for ${songsWord(filled.length)} ${songs}.`;
}

export class MedleyFlow {
  /** What the last press did or is doing, for the status line. */
  text = "";
  tone: MedleyTone = "info";
  /** Pressed while songs were loading: runs once they all are. */
  waiting = false;
  /** Counts the medleys made, so the view moves focus to the player once for each. */
  made = 0;
  private running = false;

  constructor(
    private readonly host: StudioHost,
    private readonly output: MixOutput,
  ) {}

  get busy(): boolean {
    return this.waiting || this.running || this.host.studio.rendering !== null;
  }

  make(): Promise<void> {
    if (this.running) return Promise.resolve();
    this.waiting = false;
    return this.next();
  }

  /** After any change: a medley that waits for songs goes ahead once they have loaded. */
  sync(): void {
    if (this.waiting) void this.next();
  }

  private say(text: string, tone: MedleyTone): void {
    this.text = text;
    this.tone = tone;
    this.host.emit();
  }

  private async next(): Promise<void> {
    const check = this.check();
    if (check.kind === "problem") {
      this.waiting = false;
      this.say(check.text, "error");
      return;
    }
    if (check.kind === "waiting") {
      this.waiting = true;
      this.say(waitingText(check.count), "info");
      return;
    }
    this.waiting = false;
    await this.run();
  }

  /** Whether every song has its audio; the first song that stops the medley, if any. */
  private check(): Check {
    const { studio } = this.host;
    const rows = studio.saved.rows;
    if (rows.every((row) => row.source === null && studio.runtimeOf(row.key).status === "empty")) {
      return { kind: "problem", text: "Add a song first, then make your medley." };
    }
    let loading = 0;
    for (const [index, row] of rows.entries()) {
      const { status, message } = studio.runtimeOf(row.key);
      const song = `Song ${String(index + 1)}`;
      if (status === "error") {
        const text = `${song} couldn't load. ${sentence(message)} Replace or remove it to make your medley.`;
        return { kind: "problem", text };
      }
      if (status === "missing") {
        return { kind: "problem", text: `${song} has no audio yet. ${sentence(message)}` };
      }
      if (status === "empty" && row.source === null) {
        return { kind: "problem", text: `${song} is empty. Add a song to it or remove it.` };
      }
      if (status !== "ready") loading += 1;
    }
    return loading > 0 ? { kind: "waiting", count: loading } : { kind: "ready" };
  }

  private async run(): Promise<void> {
    const { studio } = this.host;
    if (studio.rendering !== null) {
      this.say("A render is already running. Make your medley once it has finished.", "error");
      return;
    }
    this.running = true;
    const filled = this.fillTimes();
    const built = buildProject(studio.saved, (key) => studio.ready(key));
    if ("problem" in built) {
      this.running = false;
      this.say(projectText(built.problem), "error");
      return;
    }
    this.say("Rendering your medley…", "info");
    await this.output.render();
    this.running = false;
    if (studio.renderError !== null) {
      this.say(`Your medley didn't render. ${sentence(studio.renderError)} Try again.`, "error");
      return;
    }
    this.made += 1;
    this.say(doneText(filled), "done");
  }

  /** Fills the empty times of every song; gives the numbers of the songs it filled. */
  private fillTimes(): number[] {
    const { studio } = this.host;
    const filled: number[] = [];
    for (const [index, row] of studio.saved.rows.entries()) {
      const runtime = studio.runtimeOf(row.key);
      const times = runtime.analysis === null ? null : fillEmptyTimes(row, runtime.analysis);
      if (times === null) continue;
      studio.updateRow(index, { start: times.start, end: times.end });
      if (times.suggested) runtime.suggested = true;
      filled.push(index + 1);
    }
    if (filled.length > 0) studio.changed();
    return filled;
  }
}
