// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadPage, manualFrames } from "./test-support/page";

vi.mock("../boundary/decode");
vi.mock("../boundary/helper");
vi.mock("../boundary/log");
vi.mock("../boundary/store");

const started: string[] = [];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("studio page script", () => {
  it("starts the engine worker and shows the saved songs", async () => {
    loadPage("legacy/studio/index.html");
    manualFrames();
    vi.stubGlobal(
      "Worker",
      class {
        constructor(url: URL) {
          started.push(url.pathname);
        }
        addEventListener(): void {
          return undefined;
        }
      },
    );
    await import("./main");
    expect(started).toHaveLength(1);
    expect(started[0]).toMatch(/\/engine\/worker\.ts$/);
    expect(document.querySelectorAll("#songs .song")).toHaveLength(2);
  });
});
