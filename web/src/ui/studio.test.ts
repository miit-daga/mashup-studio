import { describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, DEFAULT_TRANSITION, newRow } from "./model";
import { Studio } from "./studio";

const fresh = (count: number): Studio => {
  const rows = Array.from({ length: count }, () => newRow());
  return new Studio({ rows, transitions: [], settings: DEFAULT_SETTINGS });
};

describe("Studio", () => {
  it("tells every listener about a change and whether rows moved", () => {
    const studio = fresh(2);
    const first = vi.fn<(structural: boolean) => void>();
    const second = vi.fn<(structural: boolean) => void>();
    studio.onChange(first);
    studio.onChange(second);
    studio.changed();
    studio.changed(true);
    expect(first.mock.calls).toEqual([[false], [true]]);
    expect(second.mock.calls).toEqual([[false], [true]]);
  });

  it("starts every row empty and keeps its runtime between lookups", () => {
    const studio = fresh(1);
    const runtime = studio.runtimeOf("k");
    expect(runtime).toEqual({
      status: "empty",
      message: "",
      progress: 0,
      analysis: null,
      url: null,
      suggested: false,
    });
    runtime.status = "ready";
    expect(studio.runtimeOf("k")).toBe(runtime);
    expect(studio.ready("k")).toBe(true);
    expect(studio.ready("other")).toBe(false);
  });

  it("patches one row without touching the others", () => {
    const studio = fresh(2);
    const [a, b] = studio.saved.rows;
    studio.updateRow(1, { title: "Second", start: "0:10" });
    expect(studio.saved.rows[0]).toBe(a);
    expect(studio.saved.rows[1]).toEqual({ ...b, title: "Second", start: "0:10" });
  });

  it("patches one transition and fills in the missing ones", () => {
    const studio = fresh(3);
    studio.updateTransition(1, { type: "echo", bars: 4 });
    expect(studio.saved.transitions).toEqual([
      DEFAULT_TRANSITION,
      { ...DEFAULT_TRANSITION, type: "echo", bars: 4 },
    ]);
  });

  it("keeps one transition per gap when rows change", () => {
    const studio = fresh(2);
    studio.updateTransition(0, { type: "cut" });
    studio.setRows([...studio.saved.rows, newRow()]);
    expect(studio.saved.rows).toHaveLength(3);
    expect(studio.saved.transitions.map((t) => t.type)).toEqual(["cut", "auto"]);
    studio.setRows(studio.saved.rows.slice(0, 1), []);
    expect(studio.saved.transitions).toEqual([]);
  });
});
