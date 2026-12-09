import { readFileSync } from "node:fs";
import { vi } from "vitest";
import { MemoryStorage } from "../../boundary/test-support/memory-storage";

/**
 * Puts the real page markup (templates included) into the test document, without its scripts,
 * and gives the page an empty localStorage.
 */
export function loadPage(path: "static/studio/index.html" | "static/index.html"): void {
  const html = readFileSync(path, "utf8");
  const body = /<body[^>]*>([\s\S]*)<\/body>/.exec(html)?.[1] ?? "";
  document.body.innerHTML = body.replaceAll(/<script[\s\S]*?<\/script>/g, "");
  vi.stubGlobal("localStorage", new MemoryStorage());
  // happy-dom has no `Option` constructor; the browser's one is a plain <option> factory.
  vi.stubGlobal("Option", function makeOption(text: string, value: string): HTMLOptionElement {
    const option = document.createElement("option");
    option.textContent = text;
    option.value = value;
    return option;
  });
}

/** requestAnimationFrame that runs only when the test says so. */
export function manualFrames(): { readonly run: () => void; readonly pending: () => number } {
  let queue: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback): number => {
    queue.push(callback);
    return queue.length;
  });
  return {
    run: () => {
      const due = queue;
      queue = [];
      for (const callback of due) callback(0);
    },
    pending: () => queue.length,
  };
}

export const rect = (left: number, width: number): DOMRect => new DOMRect(left, 0, width, 40);
