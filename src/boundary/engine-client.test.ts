import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { projectOf, songInput } from "../engine/test-support/signals";
import { analysisFixture, planFixture } from "../lib/studio/test-support/fixtures";
import { EngineClient } from "./engine-client";

const ENGINE_NOT_STARTED =
  "The audio engine couldn't start in this browser. Reload the page to try again.";

import { startEngineWorker } from "./engine-worker";

/** Stands in for the browser's Worker: records what the page posts and replays answers. */
const workers: FakeWorker[] = [];

class FakeWorker {
  readonly posted: { message: { type: string; requestId?: number }; transfer: Transferable[] }[] =
    [];
  private readonly listeners: ((event: { data: object | null }) => void)[] = [];
  private readonly errorListeners: (() => void)[] = [];

  constructor(
    readonly url: string,
    readonly options: object,
  ) {
    workers.push(this);
  }

  addEventListener(type: "message" | "error", listener: (event: { data: object | null }) => void) {
    if (type === "message") this.listeners.push(listener);
    else
      this.errorListeners.push(() => {
        listener({ data: null });
      });
  }

  /** The browser's "error" event: the script failed to load or threw outside a request. */
  fail(): void {
    for (const listener of this.errorListeners) listener();
  }

  postMessage(
    message: { type: string; requestId?: number },
    options?: { transfer: Transferable[] },
  ): void {
    this.posted.push({ message, transfer: options?.transfer ?? [] });
  }

  reply(data: object | null): void {
    for (const listener of this.listeners) listener({ data });
  }
}

function start(): { client: EngineClient; worker: FakeWorker } {
  const client = new EngineClient(startEngineWorker());
  const worker = workers.at(-1);
  if (worker === undefined) throw new Error("no worker started");
  return { client, worker };
}

const project = projectOf([songInput("a", 0, 10)]);
const plan = planFixture(["a"]);
const audio = () => ({ left: new Float32Array(8), right: new Float32Array(8), sampleRate: 44_100 });

beforeEach(() => {
  vi.stubGlobal("Worker", FakeWorker);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("EngineClient", () => {
  it("starts the engine from its own plain script, versioned per build", () => {
    const { worker } = start();
    expect(worker.url).toMatch(/^\/engine\/worker\.js\?v=\S+$/);
    expect(worker.options).toEqual({ name: "audio-engine" });
  });

  it("fails every request at once when the engine never started", async () => {
    const { client, worker } = start();
    const loading = client.plan(project);
    worker.fail();
    await expect(loading).rejects.toThrow(ENGINE_NOT_STARTED);
    await expect(client.plan(project)).rejects.toThrow(ENGINE_NOT_STARTED);
    expect(worker.posted).toHaveLength(1);
  });

  it("after the engine has answered, an error fails only what was waiting", async () => {
    const { client, worker } = start();
    const first = client.plan(project);
    worker.reply({ type: "planned", requestId: 1, plan });
    await first;
    const waiting = client.plan(project);
    worker.fail();
    await expect(waiting).rejects.toThrow(ENGINE_NOT_STARTED);
    const next = client.plan(project);
    worker.reply({ type: "planned", requestId: 3, plan });
    await expect(next).resolves.toEqual(plan);
  });

  it("loads a song, moving its buffers and routing progress to the caller", async () => {
    const { client, worker } = start();
    const song = audio();
    const progress = vi.fn<(fraction: number, message: string) => void>();
    const loaded = client.load("a", song, progress);
    expect(worker.posted[0]?.message).toMatchObject({ type: "load", requestId: 1, id: "a" });
    expect(worker.posted[0]?.transfer).toEqual([song.left.buffer, song.right.buffer]);
    worker.reply({ type: "progress", requestId: 1, fraction: 0.4, message: "Analyzing" });
    worker.reply({ type: "loaded", requestId: 1, id: "a", analysis: analysisFixture() });
    await expect(loaded).resolves.toEqual(analysisFixture());
    expect(progress).toHaveBeenCalledWith(0.4, "Analyzing");
  });

  it("gives each request its own id and answers them in any order", async () => {
    const { client, worker } = start();
    const first = client.plan(project);
    const second = client.render(project, 0);
    expect(worker.posted.map((p) => p.message.requestId)).toEqual([1, 2]);
    const rendered = {
      type: "rendered",
      requestId: 2,
      plan,
      wav: new Uint8Array(1),
      mp3: null,
      duration: 1,
      lufs: -14,
      peakDb: -1,
    };
    worker.reply(rendered);
    worker.reply({ type: "planned", requestId: 1, plan });
    await expect(first).resolves.toEqual(plan);
    await expect(second).resolves.toMatchObject({ duration: 1, lufs: -14, mp3: null });
  });

  it("sends a full render with no preview window", () => {
    const { client, worker } = start();
    void client.render(project, null);
    expect(worker.posted[0]?.message).toEqual({
      type: "render",
      requestId: 1,
      project,
      preview: null,
    });
  });

  it("asks for a practice copy at a slower speed", () => {
    const { client, worker } = start();
    void client.render(project, null, undefined, 0.8);
    expect(worker.posted[0]?.message).toEqual({
      type: "render",
      requestId: 1,
      project,
      preview: null,
      speed: 0.8,
    });
  });

  it("rejects with the worker's message when a request fails", async () => {
    const { client, worker } = start();
    const planned = client.plan(project);
    worker.reply({ type: "failed", requestId: 1, message: "Song 1 has not been analyzed yet" });
    await expect(planned).rejects.toThrow("Song 1 has not been analyzed yet");
  });

  const planned = { type: "planned", requestId: 1, plan };
  const loadedReply = { type: "loaded", requestId: 1, id: "a", analysis: analysisFixture() };
  it.each([
    ["load", (client: EngineClient) => client.load("a", audio()), planned],
    ["plan", (client: EngineClient) => client.plan(project), loadedReply],
    ["render", (client: EngineClient) => client.render(project, null), planned],
  ])("rejects a %s answered with the wrong kind of reply", async (_label, call, reply) => {
    const { client, worker } = start();
    const pending = call(client);
    worker.reply(reply);
    await expect(pending).rejects.toThrow("Unexpected reply from the audio engine.");
  });

  it("ignores answers to requests it is not waiting for", async () => {
    const { client, worker } = start();
    const pending = client.plan(project);
    worker.reply({ type: "failed", requestId: 99, message: "someone else's" });
    worker.reply({ type: "planned", requestId: 1, plan });
    await expect(pending).resolves.toEqual(plan);
  });

  it("ignores messages that are not from the engine", async () => {
    const { client, worker } = start();
    const planned = client.plan(project);
    worker.reply(null);
    worker.reply({ type: "planned", requestId: 1, plan });
    await expect(planned).resolves.toEqual(plan);
  });

  it("tells the worker to forget a dropped song", () => {
    const { client, worker } = start();
    client.drop("a");
    expect(worker.posted[0]?.message).toEqual({ type: "drop", id: "a" });
  });
});
