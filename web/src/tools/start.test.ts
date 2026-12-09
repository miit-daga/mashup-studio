// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { find } from "../ui/dom";
import { startTool } from "./start";
import {
  audioFile,
  fakeTools,
  openToolPage,
  pickFiles,
  type ToolPagePath,
} from "./test-support/tool-page";

vi.mock("../boundary/log");

afterEach(() => {
  vi.restoreAllMocks();
});

describe("startTool", () => {
  it.each([
    ["static/tools/bpm-finder/index.html", ".results .result"],
    ["static/tools/key-finder/index.html", ".results .result"],
    ["static/tools/join-songs/index.html", ".join-list .join-song"],
  ] as const)("starts the tool on %s", (path: ToolPagePath, added) => {
    openToolPage(path);
    startTool(document, fakeTools().deps);
    pickFiles(find(document, "input[type=file]", HTMLInputElement), [audioFile()]);
    expect(document.querySelector(added)).not.toBeNull();
  });

  it("starts the cutter on the audio cutter page", async () => {
    openToolPage("static/tools/audio-cutter/index.html");
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:song");
    startTool(document, fakeTools().deps);
    pickFiles(find(document, "input[type=file]", HTMLInputElement), [audioFile()]);
    await vi.waitFor(() => {
      expect(find(document, ".cut-editor", HTMLElement).hidden).toBe(false);
    });
  });

  it("does nothing on the tools index, which has no tool", () => {
    openToolPage("static/tools/index.html");
    const { deps } = fakeTools();
    const engine = vi.spyOn(deps, "engine");
    startTool(document, deps);
    expect(document.querySelector("[data-tool]")).toBeNull();
    expect(engine).not.toHaveBeenCalled();
  });
});
