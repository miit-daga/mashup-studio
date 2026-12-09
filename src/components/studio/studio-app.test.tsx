// @vitest-environment happy-dom
import { act, cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import StudioLayout from "@/app/studio/layout";
import StudioPage, { metadata } from "@/app/studio/page";
import { MemoryStorage } from "@/boundary/test-support/memory-storage";
import { DEFAULT_SETTINGS } from "@/lib/studio/model";
import { lazyEngine, StudioApp } from "./studio-app";
import { fakeEngine } from "./test-support/studio-page";

vi.mock("@/boundary/decode");
vi.mock("@/boundary/helper");
vi.mock("@/boundary/log");
vi.mock("@/boundary/store");

const engine = fakeEngine();
vi.mock("@/components/engine/use-engine", () => ({ useEngine: () => () => engine }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Studio page", () => {
  it("sends a loading line from the server, where there are no saved songs", () => {
    expect(renderToString(<StudioApp />)).toContain("Opening the studio…");
  });

  it("opens the studio with two empty songs on a first visit", async () => {
    vi.stubGlobal("localStorage", new MemoryStorage());
    // The studio draws once drag and drop, a chunk of its own, has arrived.
    await act(async () => {
      render(
        <StudioLayout>
          <StudioPage />
        </StudioLayout>,
      );
      await import("./song-drag");
    });
    // The toaster loads after the page; let it arrive before the test ends.
    await act(() => import("@/components/glass/toast"));
    expect(screen.getAllByRole("article")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Drag to reorder song 1" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Mix settings" })).toBeTruthy();
    expect(screen.getByRole("contentinfo", { name: "Mix" })).toBeTruthy();
  });

  it("carries the studio's title and canonical address", () => {
    expect(metadata.title).toEqual({
      absolute: "Studio · Mashup Studio, the free song medley maker",
    });
    expect(metadata.alternates?.canonical).toBe("/studio/");
  });
});

describe("lazyEngine", () => {
  it("passes every call to the engine it gets on first use", async () => {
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
