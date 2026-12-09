// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { find } from "../ui/dom";
import { audioFile, openToolPage, pickFiles, silentAudio } from "./test-support/tool-page";

vi.mock("../boundary/log");
vi.mock("../boundary/decode", () => ({ decodeAudio: () => Promise.resolve(silentAudio()) }));

/** The browser's Worker reduced to what the page script touches. */
class FakeWorker {
  static readonly urls: string[] = [];
  readonly posted: { type: string }[] = [];

  constructor(url: string) {
    FakeWorker.urls.push(url);
  }

  addEventListener(): void {
    return undefined;
  }

  postMessage(message: { type: string }): void {
    this.posted.push(message);
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("tool page script", () => {
  it("starts the studio's engine worker only when the first file arrives", async () => {
    vi.resetModules();
    openToolPage("static/tools/bpm-finder/index.html");
    vi.stubGlobal("Worker", FakeWorker);
    const register = vi.fn(() => Promise.resolve({}));
    vi.stubGlobal("navigator", { serviceWorker: { register } });
    await import("./main");
    expect(FakeWorker.urls).toEqual([]);
    window.dispatchEvent(new Event("load"));
    expect(register).toHaveBeenCalledWith("/sw.js");
    pickFiles(find(document, "input[type=file]", HTMLInputElement), [audioFile()]);
    await vi.waitFor(() => {
      expect(FakeWorker.urls).toEqual(["/studio/js/worker.js"]);
    });
  });
});
