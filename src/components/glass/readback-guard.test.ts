// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { guardReadback } from "./readback-guard";

type ReadbackCanvas = Parameters<typeof guardReadback>[0];
type ContextSource = Parameters<typeof guardReadback>[1];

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

/** A stand-in canvas prototype whose own `getContext` records its calls. */
function prototypeOf() {
  const original = vi.fn((): RenderingContext | null => null);
  const prototype: ContextSource = { getContext: original };
  return { original, prototype };
}

/** Whether, after the guard ran with `canvas`, WebGL2 still reaches the original getContext. */
function webGl2Kept(canvas: ReadbackCanvas): boolean {
  const { original, prototype } = prototypeOf();
  guardReadback(canvas, prototype);
  prototype.getContext.call(document.createElement("canvas"), "webgl2");
  return original.mock.calls.length === 1;
}

describe("the glass readback guard", () => {
  it("keeps WebGL2 when a canvas reads back what was drawn", () => {
    expect(webGl2Kept(fakeCanvas("drawn"))).toBe(true);
  });

  it("allows the small nudge Brave's default protection adds", () => {
    expect(webGl2Kept(fakeCanvas("drawn", 2))).toBe(true);
  });

  it.each([
    ["blank", fakeCanvas("blank")],
    ["far off", fakeCanvas("drawn", 40)],
    ["without 2D", fakeCanvas("none")],
  ])("hides WebGL2 when reads come back %s", (_label, canvas) => {
    expect(webGl2Kept(canvas)).toBe(false);
  });

  it("passes every other context through with its canvas once WebGL2 is hidden", () => {
    const { original, prototype } = prototypeOf();
    guardReadback(fakeCanvas("blank"), prototype);
    const canvas = document.createElement("canvas");
    expect(prototype.getContext.call(canvas, "webgl2")).toBeNull();
    expect(original).not.toHaveBeenCalled();
    prototype.getContext.call(canvas, "2d", { willReadFrequently: true });
    expect(original).toHaveBeenCalledWith("2d", { willReadFrequently: true });
    expect(original.mock.contexts[0]).toBe(canvas);
  });
});
