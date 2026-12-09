// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import type { SongPlan } from "../../engine/types";
import { newRow, type Row } from "./model";
import { analysisFixture, planFixture } from "./test-support/fixtures";

import { drawWave, type WaveInput } from "./wave";

/** Records every rectangle drawn, with the colour it was drawn in. */
class Recorder {
  fillStyle: string | CanvasGradient | CanvasPattern = "";
  readonly rects: { style: string; x: number; y: number; w: number; h: number }[] = [];
  scaled = false;

  scale(): void {
    this.scaled = true;
  }

  fillRect(x: number, y: number, w: number, h: number): void {
    const style = typeof this.fillStyle === "string" ? this.fillStyle : "gradient";
    this.rects.push({ style, x, y, w, h });
  }

  of(style: string): { x: number; y: number; w: number; h: number }[] {
    return this.rects.filter((r) => r.style === style).map(({ x, y, w, h }) => ({ x, y, w, h }));
  }
}

const row = (start: string, end: string): Row => ({ ...newRow(), start, end });
const size = { w: 400, h: 48 };
const HANDLE = "#f0efea";
const BAR_LINE = "rgba(255,255,255,0.06)";

function paint(extra: Partial<WaveInput>): Recorder {
  const recorder = new Recorder();
  const canvas = {
    clientWidth: size.w,
    clientHeight: size.h,
    width: 0,
    height: 0,
    getContext: () => recorder,
  };
  drawWave(canvas, {
    analysis: analysisFixture(),
    row: row("0:10", "0:20"),
    plan: undefined,
    color: "#6ea8fe",
    playhead: null,
    ...extra,
  });
  return recorder;
}

describe("drawWave painting", () => {
  it("scales the context to the screen's pixel density", () => {
    expect(paint({}).scaled).toBe(true);
  });

  it("shades the kept section in the song's colour", () => {
    // 40 s over 400 px: 10 s to 20 s is x 100 to 200.
    expect(paint({}).of("#6ea8fe26")).toEqual([{ x: 100, y: 0, w: 100, h: 48 }]);
  });

  it("draws the peaks inside the section in colour and the rest in grey", () => {
    const recorder = paint({});
    const inside = recorder.of("#6ea8fe").map((r) => r.x);
    expect(inside[0]).toBe(100);
    expect(inside.at(-1)).toBe(200);
    expect(recorder.of("#4a4940")).toHaveLength(size.w - inside.length);
  });

  it("draws one line per bar from the downbeat", () => {
    // 120 BPM from 0.5 s: 78 beats in 40 s, so 20 bars from beat 0 and 19 from beat 2.
    expect(paint({}).of(BAR_LINE)).toHaveLength(20);
    expect(paint({ analysis: analysisFixture({ downbeatPhase: 2 }) }).of(BAR_LINE)).toHaveLength(
      19,
    );
  });

  it("follows the plan's section and bar phase when there is one", () => {
    const plan: SongPlan | undefined = planFixture(["a"]).songs[0];
    const recorder = paint({ plan, row: row("", "") });
    const [shade] = recorder.of("#6ea8fe26");
    expect(shade?.x).toBeCloseTo(((plan?.start ?? 0) / 40) * 400);
    expect(recorder.of(HANDLE)).toEqual([]);
  });

  it("draws a handle with a grip at the start and the end", () => {
    expect(paint({}).of(HANDLE)).toEqual([
      { x: 99, y: 0, w: 2, h: 48 },
      { x: 96, y: 0, w: 8, h: 6 },
      { x: 199, y: 0, w: 2, h: 48 },
      { x: 196, y: 0, w: 8, h: 6 },
    ]);
  });

  it.each([
    ["empty", row("", "")],
    ["reversed", row("0:20", "0:10")],
    ["not times", row("soon", "later")],
  ])("leaves the wave unshaded when the section is %s", (_label, r) => {
    expect(paint({ row: r }).of("#6ea8fe26")).toEqual([]);
  });

  it("draws the playhead while the section plays", () => {
    expect(paint({ playhead: 15 }).of(HANDLE).at(-1)).toEqual({ x: 150, y: 0, w: 1, h: 48 });
  });
});

describe("drawWave", () => {
  it("skips a canvas that has no size yet", () => {
    const canvas = document.createElement("canvas");
    drawWave(canvas, {
      analysis: analysisFixture(),
      row: row("0:10", "0:20"),
      plan: undefined,
      color: "#6ea8fe",
      playhead: null,
    });
    expect(canvas.width).toBe(300);
  });
});
