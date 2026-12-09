import { decodeAudio } from "../boundary/decode";
import type { EngineClient } from "../boundary/engine-client";
import { fetchFromYouTube, helperAvailable } from "../boundary/helper";
import { reportError } from "../boundary/log";
import { rememberHelper } from "../boundary/saved-state";
import { loadSongFile, saveSongFile } from "../boundary/store";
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
    private readonly engine: EngineClient,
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
    const index = this.indexOf(key);
    const row = this.studio.saved.rows[index];
    if (row?.end === "") {
      const patch: Partial<Row> = {
        start: row.start || "0:00",
        end: formatTime(Math.min(analysis.duration, DEFAULT_SECTION), 0),
      };
      this.studio.updateRow(index, patch);
    }
    this.studio.changed();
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
      const index = this.indexOf(key);
      this.studio.updateRow(index, {
        source: "file",
        origin: file.name,
        title: titleFromFileName(file.name),
        start: "",
        end: "",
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
        source: "youtube",
        origin: url,
        title: song.title,
        start: "",
        end: "",
      });
      await saveSongFile(key, blob);
      await this.ingest(key, blob);
    });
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
