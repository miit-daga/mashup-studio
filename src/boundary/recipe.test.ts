import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, newRow, type Saved } from "../lib/studio/model";
import { decodeRecipe, encodeRecipe, recipeOf, recipePayload, shareUrl } from "./recipe";

const LINK_TOO_LONG = "This medley link is too long to open.";
const LINK_DAMAGED = "This medley link is damaged or incomplete, so it was not opened.";
const LINK_UNSUPPORTED =
  "This browser can't unpack medley links. Open the link in a current browser.";

const saved: Saved = {
  rows: [
    {
      ...newRow(),
      source: "youtube",
      origin: "https://www.youtube.com/watch?v=abcdefghijk",
      title: "First song",
      start: "1:02.5",
      end: "1:34",
      pitch: -2,
      tempoMult: 2,
    },
    { ...newRow(), source: "file", origin: "My song.mp3", title: "My song", start: "0:30" },
    newRow(),
  ],
  transitions: [
    { type: "blend", bars: 4, riser: true },
    { type: "auto", bars: 2, riser: false },
  ],
  settings: { ...DEFAULT_SETTINGS, tempoMatch: true, outro: "echo" },
};

/** A payload holding `value` as plain JSON. */
const plain = (value: object | string): string =>
  `j${btoa(typeof value === "string" ? value : JSON.stringify(value))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "")}`;

async function deflated(text: string): Promise<string> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  return `z${btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "")}`;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("medley recipe links", () => {
  it("keeps titles, sources, times, transitions and settings but no song keys", () => {
    const recipe = recipeOf(saved);
    expect(recipe.rows[0]).toEqual({
      title: "First song",
      source: "youtube",
      origin: "https://www.youtube.com/watch?v=abcdefghijk",
      start: "1:02.5",
      end: "1:34",
      pitch: -2,
      tempoMult: 2,
      barPhase: null,
      keepTempo: false,
    });
    expect(JSON.stringify(recipe)).not.toContain(saved.rows[0]?.key);
    expect(recipe.transitions).toEqual(saved.transitions);
  });

  it("round-trips through a compressed, URL-safe payload", async () => {
    const payload = await encodeRecipe(recipeOf(saved));
    expect(payload).toMatch(/^z[\w-]+$/);
    expect(await decodeRecipe(payload)).toEqual({ recipe: recipeOf(saved) });
  });

  it("falls back to plain JSON where the browser cannot compress", async () => {
    vi.stubGlobal("CompressionStream", undefined);
    const payload = await encodeRecipe(recipeOf(saved));
    expect(payload).toMatch(/^j[\w-]+$/);
    expect(await decodeRecipe(payload)).toEqual({ recipe: recipeOf(saved) });
  });

  it("builds the studio link and finds the payload in a location hash", () => {
    expect(shareUrl("https://mashup.miitdaga.in", "zAbC")).toBe(
      "https://mashup.miitdaga.in/studio/#mix=zAbC",
    );
    expect(recipePayload("#mix=zAbC")).toBe("zAbC");
    expect(recipePayload("#songs")).toBeNull();
  });

  it("rejects a payload that is too long", async () => {
    expect(await decodeRecipe(`z${"A".repeat(16_000)}`)).toEqual({ error: LINK_TOO_LONG });
  });

  it.each([
    ["an empty payload", ""],
    ["an unknown format", "qAAAA"],
    ["characters outside base64url", "zAB+/="],
    ["bytes that do not inflate", "zAAAAAAAAAAA"],
    ["text that is not JSON", plain("not json")],
    ["JSON of the wrong shape", plain({ version: 1, rows: "x" })],
    ["a newer version", plain({ ...recipeOf(saved), version: 2 })],
    ["no songs", plain({ ...recipeOf(saved), rows: [] })],
    [
      "a pitch shift past an octave",
      plain({ ...recipeOf(saved), rows: [{ ...recipeOf(saved).rows[1], pitch: 9 }] }),
    ],
    [
      "a YouTube song that links elsewhere",
      plain({
        ...recipeOf(saved),
        rows: [{ ...recipeOf(saved).rows[0], origin: "https://example.com/watch?v=abc" }],
      }),
    ],
    [
      "a time that is not a time",
      plain({ ...recipeOf(saved), rows: [{ ...recipeOf(saved).rows[1], start: "soon" }] }),
    ],
  ])("rejects %s", async (_label, payload) => {
    expect(await decodeRecipe(payload)).toEqual({ error: LINK_DAMAGED });
  });

  it("rejects a small link that would unpack into something huge", async () => {
    const payload = await deflated(`"${" ".repeat(200_000)}"`);
    expect(payload.length).toBeLessThan(16_000);
    expect(await decodeRecipe(payload)).toEqual({ error: LINK_DAMAGED });
  });

  it("says when the browser cannot unpack a compressed link", async () => {
    const payload = await encodeRecipe(recipeOf(saved));
    vi.stubGlobal("DecompressionStream", undefined);
    expect(await decodeRecipe(payload)).toEqual({ error: LINK_UNSUPPORTED });
  });
});
