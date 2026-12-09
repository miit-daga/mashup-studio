import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const html = readFileSync("legacy/studio/index.html", "utf8");
const sheets = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => m[1]);

describe("studio stylesheets", () => {
  it("end with the hidden rule, so no later display rule can show a hidden panel", () => {
    const last = sheets.at(-1) ?? "";
    const css = readFileSync(`legacy/studio/${last}`, "utf8").trimEnd();
    expect(sheets.length).toBeGreaterThan(0);
    expect(css.endsWith("[hidden] {\n  display: none;\n}")).toBe(true);
  });
});
