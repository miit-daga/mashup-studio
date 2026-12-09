import { decodeAudio } from "../../boundary/decode";
import type { Engine } from "../../boundary/engine-client";
import { fetchFromYouTube, helperAvailable } from "../../boundary/helper";
import { reportError } from "../../boundary/log";
import { rememberHelper } from "../../boundary/saved-state";
import { loadSongFile, saveSongFile } from "../../boundary/store";
import type { Analysis } from "../../engine/types";
import { formatTime, type Row } from "./model";
import type { Studio } from "./studio";

/** Gets a song's audio (file, YouTube via the helper, or a stored copy) into the engine. */

const DEFAULT_SECTION = 60;

function titleFromFileName(name: string): string {
  return (
    name
      .replace(/\.[a-z0-9]{1,5}$/i, "")
      .replaceAll(/_+/g, " ")
      .trim() || "Untitled song"
  );
}

export class Loader {
  constructor(
    private readonly studio: Studio,
    private readonly engine: Engine,
  ) {}

  private indexOf(key: string): number {
    return this.studio.saved.rows.findIndex((row) => row.key === key);
  }

  private status(key: string, status: "loading" | "error" | "missing", message: string): void {
    const runtime = this.studio.runtimeOf(key);
    runtime.status = status;
    runtime.message = message;
    this.studio.changed();
  }

  /** Decode, analyze and remember the audio for `key`; fills in start and end when empty. */
  private async ingest(key: string, blob: Blob): Promise<void> {
    const runtime = this.studio.runtimeOf(key);
    runtime.suggested = false;
    this.status(key, "loading", "Decoding");
    const audio = await decodeAudio(await blob.arrayBuffer());
    const analysis = await this.engine.load(key, audio, (fraction, message) => {
      runtime.progress = fraction;
      runtime.message = message;
      this.studio.changed();
    });
    if (runtime.url !== null) URL.revokeObjectURL(runtime.url);
    Object.assign(runtime, {
      status: "ready",
      message: "",
      progress: 1,
      analysis,
      url: URL.createObjectURL(blob),
    });
    this.fillTimes(key, analysis);
    this.studio.changed();
  }

  /** Empty times get the suggested part, or the first minute when there is none. */
  private fillTimes(key: string, analysis: Analysis): void {
    const index = this.indexOf(key);
    const row = this.studio.saved.rows[index];
    if (row?.end !== "") return;
    const part = row.start === "" ? analysis.highlight : null;
    if (part !== null) {
      this.studio.updateRow(index, { start: formatTime(part.start), end: formatTime(part.end) });
      this.studio.runtimeOf(key).suggested = true;
      return;
    }
    this.studio.updateRow(index, {
      start: row.start || "0:00",
      end: formatTime(Math.min(analysis.duration, DEFAULT_SECTION), 0),
    });
  }

  /** Times stay when the same song comes back (a shared link, or audio added again). */
  private keptTimes(key: string, source: Row["source"], origin: string): Partial<Row> {
    const row = this.studio.saved.rows[this.indexOf(key)];
    return row?.source === source && row.origin === origin ? {} : { start: "", end: "" };
  }

  private async guard(key: string, work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (error: unknown) {
      reportError(`loading song ${key}`, error);
      this.status(
        key,
        "error",
        error instanceof Error ? error.message : "Could not load this song.",
      );
    }
  }

  fromFile(key: string, file: File): Promise<void> {
    return this.guard(key, async () => {
      this.studio.updateRow(this.indexOf(key), {
        ...this.keptTimes(key, "file", file.name),
        source: "file",
        origin: file.name,
        title: titleFromFileName(file.name),
      });
      await saveSongFile(key, file);
      await this.ingest(key, file);
    });
  }

  fromYouTube(key: string, url: string): Promise<void> {
    return this.guard(key, async () => {
      this.status(key, "loading", "Looking for the helper");
      this.studio.helperOnline = await helperAvailable();
      if (!this.studio.helperOnline) {
        this.status(
          key,
          "error",
          "The YouTube helper isn't running on this computer. Set it up, start it, then try again.",
        );
        return;
      }
      rememberHelper();
      const song = await fetchFromYouTube(url, (message) => {
        this.status(key, "loading", message);
      });
      const blob = new Blob([song.bytes], { type: "audio/wav" });
      this.studio.updateRow(this.indexOf(key), {
        ...this.keptTimes(key, "youtube", url),
        source: "youtube",
        origin: url,
        title: song.title,
      });
      await saveSongFile(key, blob);
      await this.ingest(key, blob);
    });
  }

  /** A song from a shared link whose file only the sender has. */
  expectFile(key: string, name: string): void {
    this.status(key, "missing", `Add the file: ${name}`);
  }

  /** After a reload: bring back stored audio, or ask for the file again. */
  restore(row: Row): Promise<void> {
    return this.guard(row.key, async () => {
      if (row.source === null) return;
      const blob = await loadSongFile(row.key);
      if (blob === null) {
        this.status(row.key, "missing", "Add this song's audio again to use it.");
        return;
      }
      await this.ingest(row.key, blob);
    });
  }
}
