import { beforeAll, describe, expect, it, vi } from "vitest";
import type { FromWorker } from "../boundary/messages";
import { makeSong, SR } from "./test-support/signals";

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

function send(data: object): FromWorker[] {
  const before = posted.length;
  deliver?.({ data });
  return posted.slice(before).map((p) => p.message);
}

function exported(replies: readonly FromWorker[]): Extract<FromWorker, { type: "exported" }> {
  const reply = replies.at(-1);
  if (reply?.type !== "exported") throw new Error(`Expected an export, got ${reply?.type ?? ""}`);
  return reply;
}

const cut = { kind: "cut", id: "a", start: 1, end: 5, fadeIn: 0.5, fadeOut: 1 };

beforeAll(async () => {
  await import("./worker");
  for (const [id, seed] of [
    ["a", 1],
    ["b", 2],
  ] as const) {
    const { audio } = makeSong({ bpm: 120, duration: 8, seed });
    send({ type: "load", requestId: seed, id, ...audio });
  }
});

describe("engine worker exports for the tool pages", () => {
  it("cuts a loaded song into a WAV and hands the bytes over", () => {
    const replies = send({ type: "export", requestId: 20, job: cut, format: "preview" });
    expect(replies[0]).toEqual({
      type: "progress",
      requestId: 20,
      fraction: 0,
      message: "Cutting",
    });
    const reply = exported(replies);
    expect(reply).toMatchObject({ requestId: 20, format: "preview", duration: 4 });
    expect(reply.bytes).toHaveLength(44 + 4 * SR * 4);
    expect(posted.at(-1)?.transfer).toEqual([reply.bytes.buffer]);
  });

  it("joins loaded songs into an MP3 with encoding progress", () => {
    const job = { kind: "join", ids: ["a", "b"], crossfade: 2, matchLoudness: true };
    const replies = send({ type: "export", requestId: 21, job, format: "mp3" });
    expect(replies[0]).toMatchObject({ type: "progress", message: "Joining" });
    expect(replies.some((r) => r.type === "progress" && r.message === "Encoding MP3")).toBe(true);
    expect(exported(replies)).toMatchObject({ requestId: 21, format: "mp3", duration: 14 });
  });

  it("reports a song that is not loaded", () => {
    const job = { ...cut, id: "missing" };
    const replies = send({ type: "export", requestId: 22, job, format: "wav" });
    expect(replies.at(-1)).toMatchObject({ type: "failed", requestId: 22 });
  });
});
