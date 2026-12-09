// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { find, findAll } from "../ui/dom";
import { AnalyzeTool } from "./analyze-tool";
import {
  audioFile,
  fakeTools,
  openToolPage,
  pickFiles,
  type ToolPagePath,
  toolAnalysis,
} from "./test-support/tool-page";

vi.mock("../boundary/log");

function open(path: ToolPagePath, analysis = toolAnalysis()) {
  openToolPage(path);
  const tools = fakeTools(analysis);
  const root = find(document, "[data-tool]", HTMLElement);
  new AnalyzeTool(root, tools.deps).start();
  const add = (...files: File[]): void => {
    pickFiles(find(root, "input[type=file]", HTMLInputElement), files);
  };
  return { ...tools, add };
}

const cards = () => findAll(document, ".results .result", HTMLElement);
const text = (card: HTMLElement | undefined, selector: string): string =>
  card?.querySelector(selector)?.textContent ?? "";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("BPM finder", () => {
  it("shows the tempo, key and beat grid of each file, one after another", async () => {
    const { add, engine } = open("static/tools/bpm-finder/index.html");
    add(audioFile("One.mp3"), audioFile("Two.wav", "audio/wav"));
    expect(cards().map((card) => text(card, ".r-name"))).toEqual(["One.mp3", "Two.wav"]);
    await vi.waitFor(() => {
      expect(text(cards()[1], ".r-bpm")).toBe("128 BPM");
    });
    const [first] = cards();
    expect(text(first, ".r-key")).toBe("A minor");
    expect(text(first, ".r-camelot")).toBe("8A");
    expect(text(first, ".r-grid")).toBe("Steady, 80% of beats line up");
    expect(text(first, ".r-status")).toBe("");
    expect(find(document, ".figures", HTMLElement).hidden).toBe(false);
    expect(engine.drop.mock.calls.map(([id]) => id)).toEqual(
      engine.load.mock.calls.map(([id]) => id),
    );
  });

  it("switches the reading to half or double the tempo", async () => {
    const { add } = open("static/tools/bpm-finder/index.html");
    add(audioFile());
    await vi.waitFor(() => {
      expect(text(cards()[0], ".r-bpm")).toBe("128 BPM");
    });
    const card = cards()[0] ?? document.body;
    const half = find(card, ".r-half", HTMLButtonElement);
    half.click();
    expect(text(card, ".r-bpm")).toBe("64 BPM");
    expect(text(card, ".r-detected")).toBe("Detected as 128 BPM");
    expect(half.disabled).toBe(true);
    find(card, ".r-double", HTMLButtonElement).click();
    find(card, ".r-double", HTMLButtonElement).click();
    expect(text(card, ".r-bpm")).toBe("256 BPM");
    expect(find(card, ".r-double", HTMLButtonElement).disabled).toBe(true);
  });

  it("says when the tempo is unsure", async () => {
    const { add } = open("static/tools/bpm-finder/index.html", toolAnalysis({ beatQuality: 0.3 }));
    add(audioFile());
    await vi.waitFor(() => {
      expect(text(cards()[0], ".r-note")).toMatch(/tempo is unsure/);
    });
    expect(text(cards()[0], ".r-grid")).toBe("Unsure, 30% of beats line up");
  });

  it("hides half and double when no beat was found", async () => {
    const none = toolAnalysis({ beatMethod: "none", beatQuality: 0 });
    const { add } = open("static/tools/bpm-finder/index.html", none);
    add(audioFile());
    await vi.waitFor(() => {
      expect(text(cards()[0], ".r-bpm")).toBe("No steady beat");
    });
    expect(find(document, ".r-tempo-actions", HTMLElement).hidden).toBe(true);
  });

  it("shows why a file could not be read and carries on with the next", async () => {
    const { add, decode } = open("static/tools/bpm-finder/index.html");
    decode.mockRejectedValueOnce(new Error("bad"));
    add(audioFile("Broken.mp3"), audioFile("Fine.mp3"));
    await vi.waitFor(() => {
      expect(text(cards()[1], ".r-bpm")).toBe("128 BPM");
    });
    expect(cards()[0]?.classList.contains("failed")).toBe(true);
    expect(text(cards()[0], ".r-status")).toMatch(/could not be read as audio/);
  });
});

describe("key finder", () => {
  it("leads with the key and lists the keys that mix well with it", async () => {
    const { add } = open("static/tools/key-finder/index.html");
    add(audioFile());
    await vi.waitFor(() => {
      expect(text(cards()[0], ".r-key")).toBe("A minor");
    });
    const card = cards()[0];
    expect(text(card, ".figure-main dt")).toBe("Key");
    expect(text(card, ".r-keyconf")).toBe("High");
    expect(text(card, ".r-mix")).toBe("D minor (7A), E minor (9A), C major (8B)");
    expect(text(card, ".r-bpm")).toBe("128 BPM");
  });
});
