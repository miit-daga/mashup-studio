import { describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/studio/model";
import { fakeEngine } from "../studio/test-support/studio-page";
import { lazyEngine } from "./use-engine";

describe("lazyEngine", () => {
  it("passes every call to the engine it gets on first use", async () => {
    const engine = fakeEngine();
    const get = vi.fn(() => engine);
    const lazy = lazyEngine(get);
    expect(get).not.toHaveBeenCalled();
    lazy.drop("a");
    const audio = { left: new Float32Array(1), right: new Float32Array(1), sampleRate: 44_100 };
    await lazy.load("a", audio);
    const project = { songs: [], transitions: [], settings: DEFAULT_SETTINGS };
    engine.plan.mockReturnValueOnce(new Promise(() => undefined));
    engine.render.mockReturnValueOnce(new Promise(() => undefined));
    void lazy.plan(project);
    void lazy.render(project, null, undefined, 0.8);
    expect(engine.drop).toHaveBeenCalledWith("a");
    expect(engine.load).toHaveBeenCalledWith("a", audio, undefined);
    expect(engine.plan).toHaveBeenCalledWith(project);
    expect(engine.render).toHaveBeenCalledWith(project, null, undefined, 0.8);
  });
});
