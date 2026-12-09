import { describe, expect, it } from "vitest";
import {
  buildProject,
  DEFAULT_SETTINGS,
  DEFAULT_TRANSITION,
  fillEmptyTimes,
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

describe("fillEmptyTimes", () => {
  const song = { duration: 200, highlight: { start: 62.5, end: 95 } };
  const noPart = { duration: 40, highlight: null };

  it("fills both times with the suggested part", () => {
    expect(fillEmptyTimes({ start: "", end: " " }, song)).toEqual({
      start: "1:02.50",
      end: "1:35.00",
      suggested: true,
    });
  });

  it("leaves times that are set alone", () => {
    expect(fillEmptyTimes({ start: "0:10", end: "soon" }, song)).toBeNull();
  });

  it.each([
    ["the part's start before an end that is set", { start: "", end: "2:00" }, "1:02.50", "2:00"],
    ["0:00 when the part starts after the end", { start: "", end: "0:30" }, "0:00.00", "0:30"],
    ["0:00 when the end is not a time", { start: "", end: "soon" }, "0:00.00", "soon"],
    ["the part's end after a start that is set", { start: "0:30", end: "" }, "0:30", "1:35.00"],
    ["a minute after a start past the part", { start: "1:40", end: "" }, "1:40", "2:40.00"],
    ["the part's end when the start is not a time", { start: "x", end: "" }, "x", "1:35.00"],
  ])("fills one empty time: %s", (_, times, start, end) => {
    expect(fillEmptyTimes(times, song)).toMatchObject({ start, end });
  });

  it("marks only times from the suggested part as suggested", () => {
    expect(fillEmptyTimes({ start: "", end: "0:30" }, song)?.suggested).toBe(false);
    expect(fillEmptyTimes({ start: "1:40", end: "" }, song)?.suggested).toBe(false);
    expect(fillEmptyTimes({ start: "", end: "2:00" }, song)?.suggested).toBe(true);
  });

  it("takes the first minute, or the whole of a shorter song, without a suggested part", () => {
    expect(fillEmptyTimes({ start: "", end: "" }, noPart)).toEqual({
      start: "0:00.00",
      end: "0:40.00",
      suggested: false,
    });
    expect(fillEmptyTimes({ start: "", end: "" }, { duration: 300, highlight: null })?.end).toBe(
      "1:00.00",
    );
  });
});
