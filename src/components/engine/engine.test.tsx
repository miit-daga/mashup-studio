// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { analyze } from "@/engine/analysis";
import { analysisFixture } from "@/lib/studio/test-support/fixtures";
import { clickTrack } from "./click-track";
import { EngineCheck } from "./engine-check";

vi.mock("@/boundary/log");

/** How the stand-in worker answers the next load. */
const engine: { answer: "loaded" | "failed" } = { answer: "loaded" };

/** The browser's Worker: records how it was started and answers a load like the engine. */
class FakeWorker {
  static readonly started: { url: URL; options: object }[] = [];
  private listener: ((event: { data: object }) => void) | undefined;

  constructor(url: URL, options: object) {
    FakeWorker.started.push({ url, options });
  }

  addEventListener(_type: "message", listener: (event: { data: object }) => void): void {
    this.listener = listener;
  }

  postMessage(message: { requestId: number; id: string }): void {
    const reply =
      engine.answer === "loaded"
        ? {
            type: "loaded",
            requestId: message.requestId,
            id: message.id,
            analysis: analysisFixture(),
          }
        : { type: "failed", requestId: message.requestId, message: "no audio" };
    queueMicrotask(() => this.listener?.({ data: reply }));
  }
}

beforeEach(() => {
  FakeWorker.started.length = 0;
  engine.answer = "loaded";
  vi.stubGlobal("Worker", FakeWorker);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("clickTrack", () => {
  it("is 12 s of stereo at 44.1 kHz with one click per beat", () => {
    const track = clickTrack(120, 12);
    expect(track.left).toHaveLength(12 * 44_100);
    expect(track.right).toEqual(track.left);
    expect(track.left[22_050 + 20]).not.toBe(0);
    expect(track.left[22_050 - 100]).toBe(0);
  });

  it("reads as 120 BPM to the real engine", () => {
    expect(analyze(clickTrack(120, 12)).bpm).toBeCloseTo(120, 0);
  });
});

describe("EngineCheck", () => {
  it("starts the engine worker only when asked, then reports the tempo it found", async () => {
    render(<EngineCheck />);
    expect(FakeWorker.started).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Check the audio engine" }));
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toMatch(
        /^The audio engine works: it found \d+\.\d BPM in \d+\.\d s\.$/,
      );
    });
    expect(FakeWorker.started[0]?.url.pathname).toMatch(/\/src\/engine\/worker\.ts$/);
    expect(FakeWorker.started[0]?.options).toEqual({ type: "module", name: "audio-engine" });
  });

  it("starts one worker however often it runs", async () => {
    render(<EngineCheck />);
    const button = screen.getByRole("button", { name: "Check the audio engine" });
    fireEvent.click(button);
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toMatch(/works/);
    });
    fireEvent.click(button);
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toMatch(/works/);
    });
    expect(FakeWorker.started).toHaveLength(1);
  });

  it("says so when the engine fails, and reports the error", async () => {
    engine.answer = "failed";
    const { reportError } = await import("@/boundary/log");
    render(<EngineCheck />);
    fireEvent.click(screen.getByRole("button", { name: "Check the audio engine" }));
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe(
        "The audio engine did not start in this browser.",
      );
    });
    expect(reportError).toHaveBeenCalledWith("checking the audio engine", expect.any(Error));
  });
});
