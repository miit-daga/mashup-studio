import { describe, expect, it } from "vitest";
import { parseFromWorker, parseToWorker } from "./messages";

const cut = { kind: "cut", id: "a", start: 1, end: 5, fadeIn: 0, fadeOut: 2 };
const join = { kind: "join", ids: ["a", "b"], crossfade: 6, matchLoudness: true };

describe("export messages", () => {
  it.each([
    ["a cut", cut],
    ["a join", join],
  ])("accepts %s", (_name, job) => {
    const message = { type: "export", requestId: 3, job, format: "mp3" };
    expect(parseToWorker(message)).toEqual(message);
  });

  it.each([
    ["a join of one song", { ...join, ids: ["a"] }],
    ["a crossfade over 30 s", { ...join, crossfade: 31 }],
    ["a negative fade", { ...cut, fadeIn: -1 }],
    ["a negative start", { ...cut, start: -1 }],
    ["an unknown kind", { ...cut, kind: "stretch" }],
  ])("rejects %s", (_name, job) => {
    expect(parseToWorker({ type: "export", requestId: 3, job, format: "wav" })).toBeNull();
  });

  it("rejects an unknown format", () => {
    expect(parseToWorker({ type: "export", requestId: 3, job: cut, format: "ogg" })).toBeNull();
  });

  it("accepts the encoded reply and only with bytes", () => {
    const reply = { type: "exported", requestId: 3, format: "preview", duration: 4 };
    const bytes = new Uint8Array([1]);
    expect(parseFromWorker({ ...reply, bytes })).toEqual({ ...reply, bytes });
    expect(parseFromWorker({ ...reply, bytes: [1] })).toBeNull();
  });
});
