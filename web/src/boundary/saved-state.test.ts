import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, newRow } from "../ui/model";
import { clearSaved, loadSaved, storeSaved } from "./saved-state";

class MemoryStorage implements Storage {
  private readonly items = new Map<string, string>();
  get length(): number {
    return this.items.size;
  }
  clear(): void {
    this.items.clear();
  }
  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }
  key(index: number): string | null {
    return [...this.items.keys()][index] ?? null;
  }
  removeItem(key: string): void {
    this.items.delete(key);
  }
  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }
}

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
