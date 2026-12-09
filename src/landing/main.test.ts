// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { find } from "../ui/dom";
import { loadPage, manualFrames } from "../ui/test-support/page";

vi.mock("../boundary/log");

const medley = {
  duration: 60,
  points: 3,
  songs: [
    {
      title: "Only",
      on: 0,
      off: 60,
      start: 0,
      end: 60,
      bpm: 100,
      key: "C major",
      amp: [1, 1, 1],
      gain: [1, 1, 1],
    },
  ],
  transitions: [],
};

class Ignore {
  observe(): void {
    return undefined;
  }
}

/** Runs the landing page script on a fresh copy of the page. */
async function openLanding(answer: () => Promise<Response>) {
  vi.resetModules();
  loadPage("legacy/index.html");
  manualFrames();
  vi.stubGlobal("IntersectionObserver", Ignore);
  vi.stubGlobal("ResizeObserver", Ignore);
  const fetchMock = vi.fn(answer);
  vi.stubGlobal("fetch", fetchMock);
  await import("./main");
  return fetchMock;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("landing page script", () => {
  it("wires the menu and draws the sample medley", async () => {
    const fetchMock = await openLanding(() => Promise.resolve(Response.json(medley)));
    find(document, ".menu-toggle", HTMLButtonElement).click();
    expect(document.body.classList.contains("menu-open")).toBe(true);
    await vi.waitFor(() => {
      expect(find(document, "#mix .total", HTMLElement).textContent).toBe("1:00");
    });
    expect(fetchMock).toHaveBeenCalledWith("/data/medley.json", expect.anything());
  });

  it("keeps the page readable when the sample cannot load", async () => {
    await openLanding(() => Promise.reject(new TypeError("offline")));
    const { reportError } = await import("../boundary/log");
    await vi.waitFor(() => {
      expect(reportError).toHaveBeenCalledWith("loading the sample medley", expect.any(TypeError));
    });
    expect(find(document, "#mix .total", HTMLElement).textContent).toBe("2:12");
  });

  it("skips the medley on a page without the stage", async () => {
    vi.resetModules();
    loadPage("legacy/index.html");
    find(document, "#mix", HTMLElement).remove();
    vi.stubGlobal("IntersectionObserver", Ignore);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await import("./main");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
