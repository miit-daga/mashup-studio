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

  constructor(url: URL) {
    FakeWorker.urls.push(url.pathname);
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
    openToolPage("legacy/tools/bpm-finder/index.html");
    vi.stubGlobal("Worker", FakeWorker);
    await import("./main");
    expect(FakeWorker.urls).toEqual([]);
    pickFiles(find(document, "input[type=file]", HTMLInputElement), [audioFile()]);
    await vi.waitFor(() => {
      expect(FakeWorker.urls).toEqual([expect.stringMatching(/\/engine\/worker\.ts$/)]);
    });
  });
});
