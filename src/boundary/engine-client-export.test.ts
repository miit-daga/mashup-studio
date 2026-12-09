import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EngineClient } from "./engine-client";
import { startEngineWorker } from "./engine-worker";

/** The browser's Worker reduced to what the export round trip uses. */
class FakeWorker {
  static readonly made: FakeWorker[] = [];
  readonly posted: object[] = [];
  private listener: ((event: { data: object }) => void) | undefined;

  constructor() {
    FakeWorker.made.push(this);
  }

  addEventListener(type: "message" | "error", listener: (event: { data: object }) => void): void {
    if (type === "message") this.listener = listener;
  }

  postMessage(message: object): void {
    this.posted.push(message);
  }

  reply(data: object): void {
    this.listener?.({ data });
  }
}

function start(): { client: EngineClient; worker: FakeWorker } {
  const client = new EngineClient(startEngineWorker());
  const worker = FakeWorker.made.at(-1);
  if (worker === undefined) throw new Error("no worker started");
  return { client, worker };
}

const cut = { kind: "cut", id: "a", start: 1, end: 5, fadeIn: 0, fadeOut: 2 } as const;

beforeEach(() => {
  vi.stubGlobal("Worker", FakeWorker);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("EngineClient.exportAudio", () => {
  it("asks for a job in a format and returns the encoded bytes", async () => {
    const { client, worker } = start();
    const progress = vi.fn<(fraction: number, message: string) => void>();
    const done = client.exportAudio(cut, "mp3", progress);
    expect(worker.posted[0]).toEqual({ type: "export", requestId: 1, job: cut, format: "mp3" });
    worker.reply({ type: "progress", requestId: 1, fraction: 0.5, message: "Encoding MP3" });
    const bytes = new Uint8Array([1, 2, 3]);
    worker.reply({ type: "exported", requestId: 1, format: "mp3", bytes, duration: 4 });
    await expect(done).resolves.toEqual({ bytes, duration: 4 });
    expect(progress).toHaveBeenCalledWith(0.5, "Encoding MP3");
  });

  it("passes on the engine's error message", async () => {
    const { client, worker } = start();
    const done = client.exportAudio(cut, "wav");
    worker.reply({ type: "failed", requestId: 1, message: "That song is no longer loaded." });
    await expect(done).rejects.toThrow("That song is no longer loaded.");
  });

  it("rejects a reply of the wrong kind", async () => {
    const { client, worker } = start();
    const done = client.exportAudio(cut, "wav");
    worker.reply({ type: "loaded", requestId: 1, id: "a", analysis: null });
    worker.reply({
      type: "planned",
      requestId: 1,
      plan: {
        targetBpm: 120,
        settings: {
          tempoMatch: false,
          targetBpm: null,
          maxStretch: 0,
          snap: "bar",
          introBars: 0,
          outro: "fade",
          outroBars: 0,
          loudness: -14,
          songLoudness: -16,
        },
        songs: [],
        transitions: [],
        outro: { type: "fade", bars: 0, length: 0 },
        introBars: 0,
        duration: 0,
      },
    });
    await expect(done).rejects.toThrow("Unexpected reply");
  });
});
