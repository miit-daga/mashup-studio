import { describe, expect, it, vi } from "vitest";
import { projectOf, songInput } from "../engine/test-support/signals";
import { analysisFixture, planFixture } from "../lib/studio/test-support/fixtures";
import { LazyEngine } from "./lazy-engine";

const audio = () => ({ left: new Float32Array(4), right: new Float32Array(4), sampleRate: 44_100 });
const project = projectOf([songInput("a", 0, 10)]);
const rendered = {
  plan: planFixture(["a"]),
  wav: new Uint8Array(1),
  mp3: null,
  duration: 1,
  lufs: -14,
  peakDb: -1,
};

/** A stand-in client that records the calls it gets. */
function fakeClient() {
  return {
    load: vi.fn(() => Promise.resolve(analysisFixture())),
    drop: vi.fn(),
    plan: vi.fn(() => Promise.resolve(planFixture(["a"]))),
    render: vi.fn(() => Promise.resolve(rendered)),
    exportAudio: vi.fn(() => Promise.resolve({ bytes: new Uint8Array(2), duration: 2 })),
  };
}

function lazy() {
  const client = fakeClient();
  const start = vi.fn(() => Promise.resolve(client));
  return { engine: new LazyEngine(start), client, start };
}

describe("LazyEngine", () => {
  it("starts nothing until the first call, then one client for every call", async () => {
    const { engine, client, start } = lazy();
    expect(start).not.toHaveBeenCalled();
    const song = audio();
    await expect(engine.load("a", song)).resolves.toEqual(analysisFixture());
    await engine.plan(project);
    await engine.render(project, null, undefined, 0.8);
    await engine.exportAudio(
      { kind: "cut", id: "a", start: 0, end: 1, fadeIn: 0, fadeOut: 0 },
      "wav",
    );
    expect(start).toHaveBeenCalledOnce();
    expect(client.load).toHaveBeenCalledWith("a", song, undefined);
    expect(client.render).toHaveBeenCalledWith(project, null, undefined, 0.8);
    expect(client.exportAudio).toHaveBeenCalledOnce();
  });

  it("drops nothing before a song was ever loaded", () => {
    const { engine, start } = lazy();
    engine.drop("a");
    expect(start).not.toHaveBeenCalled();
  });

  it("drops a song from the running client", async () => {
    const { engine, client } = lazy();
    await engine.load("a", audio());
    engine.drop("a");
    await vi.waitFor(() => {
      expect(client.drop).toHaveBeenCalledWith("a");
    });
  });
});
