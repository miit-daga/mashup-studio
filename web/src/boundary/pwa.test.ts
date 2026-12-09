// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { reportError } from "./log";
import { registerServiceWorker } from "./pwa";

vi.mock("./log");

function stubWorkers(register: (url: string) => Promise<object>) {
  const registerMock = vi.fn(register);
  vi.stubGlobal("navigator", { serviceWorker: { register: registerMock } });
  return registerMock;
}

function stubReadyState(state: DocumentReadyState): void {
  vi.spyOn(document, "readyState", "get").mockReturnValue(state);
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("registerServiceWorker", () => {
  it("waits for the page to finish loading, then registers /sw.js", () => {
    const register = stubWorkers(() => Promise.resolve({}));
    stubReadyState("loading");
    registerServiceWorker();
    expect(register).not.toHaveBeenCalled();
    window.dispatchEvent(new Event("load"));
    expect(register).toHaveBeenCalledWith("/sw.js");
  });

  it("registers at once when the page has already loaded", () => {
    const register = stubWorkers(() => Promise.resolve({}));
    stubReadyState("complete");
    registerServiceWorker("/other.js");
    expect(register).toHaveBeenCalledWith("/other.js");
  });

  it("reports a failed registration without breaking the page", async () => {
    const failure = new Error("blocked");
    stubWorkers(() => Promise.reject(failure));
    stubReadyState("complete");
    registerServiceWorker();
    await vi.waitFor(() => {
      expect(reportError).toHaveBeenCalledWith("installing the offline cache", failure);
    });
  });

  it("does nothing in a browser without service workers", () => {
    vi.stubGlobal("navigator", {});
    stubReadyState("complete");
    expect(() => {
      registerServiceWorker();
    }).not.toThrow();
  });
});
