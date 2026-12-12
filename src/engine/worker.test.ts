import { beforeAll, describe, expect, it, vi } from "vitest";
import type { FromWorker } from "../boundary/messages";
import { makeSong, projectOf, songInput } from "./test-support/signals";

/** The worker's global scope, reduced to messaging: tests post in and read what comes out. */
const posted: { readonly message: FromWorker; readonly transfer: readonly Transferable[] }[] = [];
let deliver: ((event: { data: object }) => void) | undefined;

vi.stubGlobal("self", {
  addEventListener: (_type: "message", listener: (event: { data: object }) => void) => {
    deliver = listener;
  },
  postMessage: (message: FromWorker, options: { transfer: Transferable[] }) => {
    posted.push({ message, transfer: options.transfer });
  },
});

/** Posts `data` to the worker and returns everything it answered. */
function send(data: object): FromWorker[] {
  const before = posted.length;
  deliver?.({ data });
  return posted.slice(before).map((p) => p.message);
}

const last = (replies: readonly FromWorker[]): FromWorker | undefined => replies.at(-1);

function rendered(reply: FromWorker | undefined): Extract<FromWorker, { type: "rendered" }> {
  if (reply?.type !== "rendered")
    throw new Error(`Expected a render, got ${reply?.type ?? "nothing"}`);
  return reply;
}

const bitsPerSample = (wav: Uint8Array): number => new DataView(wav.buffer).getUint16(34, true);

function loadSong(id: string, seed: number): FromWorker[] {
  const { audio } = makeSong({ bpm: 120, duration: 12, seed });
  return send({ type: "load", requestId: seed, id, ...audio });
}

const project = projectOf([songInput("a", 1, 9), songInput("b", 1, 9)]);
let loadReplies: FromWorker[] = [];

// Analyzes two 12 s songs: well over the default 10 s hook time on a two-core CI runner with
// coverage on.
beforeAll(async () => {
  await import("./worker");
  loadReplies = loadSong("a", 1);
  loadSong("b", 2);
}, 120_000);

describe("engine worker", () => {
  it("analyzes a loaded song and reports progress on the way", () => {
    expect(loadReplies.slice(0, -1).every((m) => m.type === "progress" && m.requestId === 1)).toBe(
      true,
    );
    expect(loadReplies.length).toBeGreaterThan(1);
    expect(last(loadReplies)).toMatchObject({ type: "loaded", requestId: 1, id: "a" });
    expect(last(loadReplies)).toHaveProperty("analysis.bpm", expect.closeTo(120, 0));
  });

  it("plans the loaded songs", () => {
    const reply = last(send({ type: "plan", requestId: 10, project }));
    expect(reply).toMatchObject({ type: "planned", requestId: 10 });
    expect(reply).toHaveProperty("plan.songs.length", 2);
    expect(reply).toHaveProperty("plan.transitions.length", 1);
  });

  it("renders the whole mix as a 24-bit WAV and an MP3, moving both buffers", () => {
    const replies = send({ type: "render", requestId: 11, project, preview: null });
    const reply = last(replies);
    expect(reply).toMatchObject({ type: "rendered", requestId: 11 });
    expect(rendered(reply).mp3).toBeInstanceOf(Uint8Array);
    expect(replies).toContainEqual(
      expect.objectContaining({ type: "progress", message: "Encoding MP3" }),
    );
    expect(bitsPerSample(rendered(reply).wav)).toBe(24);
    expect(posted.at(-1)?.transfer).toHaveLength(2);
  });

  it("renders a transition preview as a shorter 16-bit WAV without an MP3", () => {
    const full = rendered(last(send({ type: "render", requestId: 12, project, preview: null })));
    const preview = rendered(last(send({ type: "render", requestId: 13, project, preview: 0 })));
    expect(preview).toMatchObject({ requestId: 13, mp3: null });
    expect(posted.at(-1)?.transfer).toHaveLength(1);
    expect(bitsPerSample(preview.wav)).toBe(16);
    expect(preview.duration).toBeLessThan(full.duration);
  });

  it("renders a practice copy slowed to 80%, 1 / 0.8 times as long", () => {
    const full = rendered(last(send({ type: "render", requestId: 17, project, preview: null })));
    const replies = send({ type: "render", requestId: 18, project, preview: null, speed: 0.8 });
    const slow = rendered(last(replies));
    expect(slow.duration).toBeCloseTo(full.duration / 0.8, 2);
    expect(slow.mp3).toBeInstanceOf(Uint8Array);
    expect(replies).toContainEqual(
      expect.objectContaining({ type: "progress", message: "Slowing down for practice" }),
    );
  });

  it("answers a request it cannot do with the reason", () => {
    const stranger = projectOf([songInput("zzz", 1, 9)]);
    expect(send({ type: "plan", requestId: 14, project: stranger })).toEqual([
      { type: "failed", requestId: 14, message: "Song 1 (Song zzz) has not been analyzed yet" },
    ]);
  });

  it("forgets a dropped song", () => {
    expect(send({ type: "drop", id: "b" })).toEqual([]);
    expect(last(send({ type: "plan", requestId: 15, project }))).toMatchObject({
      type: "failed",
      requestId: 15,
    });
  });

  it.each([
    ["an unknown message", { type: "stop" }],
    ["a load without audio", { type: "load", requestId: 16, id: "c" }],
  ])("ignores %s", (_label, data) => {
    expect(send(data)).toEqual([]);
  });
});
