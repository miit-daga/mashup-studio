import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, newRow } from "../lib/studio/model";
import { clearSaved, helperRemembered, loadSaved, rememberHelper, storeSaved } from "./saved-state";
import { MemoryStorage } from "./test-support/memory-storage";

describe("saved studio state", () => {
  it("starts with two empty songs and the default settings", () => {
    const state = loadSaved(new MemoryStorage());
    expect(state.rows).toHaveLength(2);
    expect(state.transitions).toHaveLength(1);
    expect(state.settings).toEqual(DEFAULT_SETTINGS);
  });

  it("round-trips what was stored", () => {
    const storage = new MemoryStorage();
    const state = {
      rows: [{ ...newRow(), title: "Song", start: "0:10", end: "1:00", source: "file" as const }],
      transitions: [],
      settings: { ...DEFAULT_SETTINGS, tempoMatch: true },
    };
    storeSaved(state, storage);
    expect(loadSaved(storage)).toEqual(state);
  });

  it.each([
    ["not JSON", "{"],
    ["the wrong shape", JSON.stringify({ rows: "x" })],
    ["no songs", JSON.stringify({ rows: [], transitions: [], settings: DEFAULT_SETTINGS })],
  ])("falls back to a fresh studio for %s", (_label, text) => {
    const storage = new MemoryStorage();
    storage.setItem("mashup-studio-v3", text);
    expect(loadSaved(storage).rows).toHaveLength(2);
  });

  it("clears the stored state", () => {
    const storage = new MemoryStorage();
    storeSaved(loadSaved(storage), storage);
    clearSaved(storage);
    expect(storage).toHaveLength(0);
  });
});

describe("remembered helper", () => {
  it("is not remembered on a new computer", () => {
    expect(helperRemembered(new MemoryStorage())).toBe(false);
  });

  it("is remembered once it has answered", () => {
    const storage = new MemoryStorage();
    rememberHelper(storage);
    expect(helperRemembered(storage)).toBe(true);
  });

  it("survives starting over", () => {
    const storage = new MemoryStorage();
    rememberHelper(storage);
    clearSaved(storage);
    expect(helperRemembered(storage)).toBe(true);
  });
});
