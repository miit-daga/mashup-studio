// @vitest-environment happy-dom
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AnalyzeTool } from "./analyze-tool";
import {
  audioFile,
  fakeTools,
  renderedToolDeps,
  renderTool,
  toolAnalysis,
} from "./test-support/fake-engine";

vi.mock("./use-tool-deps", () => ({ useToolDeps: () => renderedToolDeps() }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function pick(files: File[], label = "Audio files"): void {
  fireEvent.change(screen.getByLabelText(label), { target: { files } });
}

const cards = () => within(screen.getByRole("list", { name: "Results" })).getAllByRole("listitem");

describe("BPM finder", () => {
  it("shows tempo, key and beat grid for each audio file and skips the rest", async () => {
    const { deps, engine } = fakeTools();
    renderTool(<AnalyzeTool kind="bpm" />, deps);
    pick([audioFile("one.mp3"), audioFile("notes.txt", "text/plain"), audioFile("two.flac", "")]);
    await waitFor(() => {
      expect(engine.drop).toHaveBeenCalledTimes(2);
    });
    expect(cards()).toHaveLength(2);
    expect(cards()[0]?.textContent).toContain("one.mp3");
    expect(cards()[0]?.textContent).toContain("128 BPM");
    expect(cards()[0]?.textContent).toContain("A minor (8A)");
    expect(cards()[0]?.textContent).toContain("Steady, 80% of beats line up");
    expect(screen.getByRole("status").textContent).toContain("two.flac: 128 BPM, A minor");
  });

  it("switches to half and double and says what was detected", async () => {
    const { deps } = fakeTools();
    renderTool(<AnalyzeTool kind="bpm" />, deps);
    pick([audioFile("one.mp3")]);
    const half = await screen.findByRole("button", { name: "Half" });
    fireEvent.click(half);
    expect(screen.getByText("64 BPM")).toBeTruthy();
    expect(screen.getByText("Detected as 128 BPM")).toBeTruthy();
    expect(half.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Double" }));
    fireEvent.click(screen.getByRole("button", { name: "Double" }));
    expect(screen.getByText("256 BPM")).toBeTruthy();
  });

  it("hides half and double when there is no beat and explains why", async () => {
    const { deps } = fakeTools(toolAnalysis({ beatMethod: "none" }));
    renderTool(<AnalyzeTool kind="bpm" />, deps);
    pick([audioFile("speech.mp3")]);
    expect(await screen.findByText("No steady beat")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Half" })).toBeNull();
    expect(screen.getByText(/No steady beat was found/)).toBeTruthy();
  });

  it("shows the reason on the card when a file can't be read", async () => {
    const { deps, decode } = fakeTools();
    decode.mockRejectedValue(new Error("bad"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    renderTool(<AnalyzeTool kind="bpm" />, deps);
    pick([audioFile("broken.mp3")]);
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain("broken.mp3: This file could not");
    });
    expect(cards()[0]?.textContent).toContain("could not be read as audio");
  });

  it("shows progress while a file is analyzed", async () => {
    const { deps, engine } = fakeTools();
    engine.load.mockImplementation((_id, _audio, progress) => {
      progress?.(0.4, "Finding the beat grid");
      return new Promise(() => undefined);
    });
    renderTool(<AnalyzeTool kind="bpm" />, deps);
    pick([audioFile("one.mp3"), audioFile("two.mp3")]);
    expect(await screen.findByText("Finding the beat grid, 40%")).toBeTruthy();
    expect(screen.getByText("Waiting for the files before it")).toBeTruthy();
  });
});

describe("key finder", () => {
  it("shows the key, its confidence, tempo and the keys it mixes with", async () => {
    const { deps } = fakeTools();
    renderTool(<AnalyzeTool kind="key" />, deps);
    pick([audioFile("one.mp3")]);
    expect(await screen.findByText("High")).toBeTruthy();
    expect(cards()[0]?.textContent).toContain("A minor (8A)");
    expect(cards()[0]?.textContent).toContain("Mixes well with");
    expect(cards()[0]?.textContent).toContain("(7A)");
    expect(cards()[0]?.textContent).toContain("C major (8B)");
    expect(screen.getByRole("status").textContent).toContain("one.mp3: A minor (8A)");
  });

  it("warns when the key is unsure", async () => {
    const key = { tonic: 0, mode: "major", name: "C major", camelot: "8B", confidence: 0 } as const;
    const { deps } = fakeTools(toolAnalysis({ key }));
    renderTool(<AnalyzeTool kind="key" />, deps);
    pick([audioFile("one.mp3")]);
    expect(await screen.findByText(/The key is unsure/)).toBeTruthy();
    expect(screen.getByText("Low")).toBeTruthy();
  });
});
