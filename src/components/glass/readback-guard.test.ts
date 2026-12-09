// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import {
  type ContextSource,
  canvasReadsAreTrue,
  hideWebGl2,
  type ReadbackCanvas,
} from "./readback-guard";

/** A canvas that reads back what was drawn, shifted by `nudge`, or zeros; or has no 2D at all. */
function fakeCanvas(read: "drawn" | "blank" | "none", nudge = 0): ReadbackCanvas {
  const drawn: number[] = [];
  const context = {
    fillStyle: "",
    fillRect(x: number) {
      const channels = /rgb\((\d+) (\d+) (\d+)\)/.exec(context.fillStyle)?.slice(1) ?? [];
      drawn.push(...channels.map(Number), 255);
      expect(drawn).toHaveLength((x + 1) * 4);
    },
    getImageData: () => ({ data: drawn.map((value) => (read === "blank" ? 0 : value + nudge)) }),
  };
  return { width: 0, height: 0, getContext: () => (read === "none" ? null : context) };
}

describe("canvasReadsAreTrue", () => {
  it("trusts a canvas that reads back what was drawn", () => {
    expect(canvasReadsAreTrue(fakeCanvas("drawn"))).toBe(true);
  });

  it("allows the small nudge Brave's default protection adds", () => {
    expect(canvasReadsAreTrue(fakeCanvas("drawn", 2))).toBe(true);
  });

  it("distrusts reads that come back blank or far off, and canvases without 2D", () => {
    expect(canvasReadsAreTrue(fakeCanvas("blank"))).toBe(false);
    expect(canvasReadsAreTrue(fakeCanvas("drawn", 40))).toBe(false);
    expect(canvasReadsAreTrue(fakeCanvas("none"))).toBe(false);
  });
});

describe("hideWebGl2", () => {
  it("answers null for WebGL2 and passes every other context through with its canvas", () => {
    const original = vi.fn((): RenderingContext | null => null);
    const prototype: ContextSource = { getContext: original };
    hideWebGl2(prototype);
    const canvas = document.createElement("canvas");
    expect(prototype.getContext.call(canvas, "webgl2")).toBeNull();
    expect(original).not.toHaveBeenCalled();
    prototype.getContext.call(canvas, "2d", { willReadFrequently: true });
    expect(original).toHaveBeenCalledWith("2d", { willReadFrequently: true });
    expect(original.mock.contexts[0]).toBe(canvas);
  });
});
