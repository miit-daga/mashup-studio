import { describe, expect, it } from "vitest";
import {
  buildProject,
  DEFAULT_SETTINGS,
  DEFAULT_TRANSITION,
  fitTransitions,
  formatTime,
  moveItem,
  newRow,
  parseTime,
  type Row,
} from "./model";

describe("parseTime", () => {
  it.each([
    ["83", 83],
    ["1:23", 83],
    ["01:23.5", 83.5],
    ["1:02:03", 3723],
    [" 0:00 ", 0],
  ])("%s is %f seconds", (text, seconds) => {
    expect(parseTime(text)).toBe(seconds);
  });

  it.each(["", "  ", "abc", "1:", ":30", "1:-2", "1.2.3"])("%j is not a time", (text) => {
    expect(parseTime(text)).toBeNull();
  });
});

describe("formatTime", () => {
  it.each([
    [83.456, 2, "1:23.46"],
    [5, 2, "0:05.00"],
    [83.9, 0, "1:23"],
    [61.25, 1, "1:01.3"],
    [-4, 0, "0:00"],
  ] as const)("%f with %i decimals is %s", (seconds, decimals, text) => {
    expect(formatTime(seconds, decimals)).toBe(text);
  });
});

describe("rows and transitions", () => {
  it("gives every new row a different key and empty fields", () => {
    const a = newRow();
    const b = newRow();
    expect(a.key).not.toBe(b.key);
    expect(a).toMatchObject({
      source: null,
      start: "",
      end: "",
      pitch: 0,
      tempoMult: null,
      barPhase: null,
    });
  });

  it("keeps existing transitions and fills new gaps with the default", () => {
    const custom = { type: "echo", bars: 4, riser: true } as const;
    expect(fitTransitions(4, [custom])).toEqual([custom, DEFAULT_TRANSITION, DEFAULT_TRANSITION]);
    expect(fitTransitions(1, [custom])).toEqual([]);
    expect(fitTransitions(0, [])).toEqual([]);
  });

  it.each([
    [0, 2, ["b", "c", "a"]],
    [2, 0, ["c", "a", "b"]],
    [1, 1, ["a", "b", "c"]],
    [0, 5, ["a", "b", "c"]],
  ] as const)("moves item %i to %i", (from, to, expected) => {
    expect(moveItem(["a", "b", "c"], from, to)).toEqual(expected);
  });
});

describe("buildProject", () => {
  const row = (key: string, start: string, end: string): Row => ({
    ...newRow(),
    key,
    title: key,
    start,
    end,
  });
  const saved = {
    rows: [row("a", "0:00", "0:55"), row("b", "1:00", "2:00")],
    transitions: [],
    settings: DEFAULT_SETTINGS,
  };

  it("builds songs in seconds with a default transition between them", () => {
    const result = buildProject(saved, () => true);
    expect(result).toEqual({
      project: {
        songs: [
          {
            id: "a",
            title: "a",
            start: 0,
            end: 55,
            pitch: 0,
            tempoMult: null,
            barPhase: null,
            keepTempo: false,
          },
          {
            id: "b",
            title: "b",
            start: 60,
            end: 120,
            pitch: 0,
            tempoMult: null,
            barPhase: null,
            keepTempo: false,
          },
        ],
        transitions: [DEFAULT_TRANSITION],
        settings: DEFAULT_SETTINGS,
      },
    });
  });

  it("names the first song that is not loaded yet", () => {
    expect(buildProject(saved, (key) => key === "a")).toEqual({
      problem: { kind: "not-ready", row: 1 },
    });
  });

  it("names the first song with a missing time", () => {
    const broken = { ...saved, rows: [row("a", "0:00", "0:55"), row("b", "1:00", "")] };
    expect(buildProject(broken, () => true)).toEqual({ problem: { kind: "times", row: 1 } });
  });
});
