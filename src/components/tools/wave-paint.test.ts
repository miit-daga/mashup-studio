import { describe, expect, it } from "vitest";
import { toolAnalysis } from "./test-support/fake-engine";
import { handleNear, type Painter, paintWave } from "./wave-paint";

/** Records each rectangle with the colour it was filled with. */
function recorder() {
  const rects: { fill: Painter["fillStyle"]; x: number; y: number; w: number; h: number }[] = [];
  const painter: Painter = {
    fillStyle: "",
    fillRect(x, y, w, h) {
      rects.push({ fill: painter.fillStyle, x, y, w, h });
    },
  };
  return { painter, rects };
}

const view = { analysis: toolAnalysis(), width: 300, height: 100 };

describe("paintWave", () => {
  it("lights the chosen part and draws both handles", () => {
    const { painter, rects } = recorder();
    paintWave(painter, { ...view, start: 10, end: 20 });
    expect(rects[0]).toEqual({ fill: "rgba(240,239,234,0.15)", x: 100, y: 0, w: 100, h: 100 });
    const handles = rects.filter((r) => r.fill === "#f0efea" && r.w === 2);
    expect(handles.map((r) => r.x)).toEqual([99, 199]);
    expect(rects.filter((r) => r.fill === "#f0efea" && r.w === 1).length).toBeGreaterThan(90);
  });

  it("dims the whole song while a time is not a time", () => {
    const { painter, rects } = recorder();
    paintWave(painter, { ...view, start: null, end: 20 });
    expect(rects.some((r) => r.fill === "rgba(240,239,234,0.15)")).toBe(false);
    expect(rects.filter((r) => r.fill === "#f0efea" && r.w === 2)).toHaveLength(1);
  });
});

describe("handleNear", () => {
  const times = { start: 10, end: 20 };

  it.each([
    [100, "start"],
    [112, "start"],
    [195, "end"],
    [150, null],
  ] as const)("at %d px it grabs %s", (px, handle) => {
    expect(handleNear(px, 300, 30, times)).toBe(handle);
  });

  it("ignores a handle whose field is not a time", () => {
    expect(handleNear(100, 300, 30, { start: null, end: 20 })).toBeNull();
  });
});
