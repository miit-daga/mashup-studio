/**
 * Mutation testing of the code a change touches (CONTRIBUTING.md: mutation score >= 80% on
 * covered changed code). Reads a zero-context diff, mutates only its added or changed lines in
 * the files stryker.config.json selects, and leaves the report for mutation_score.py to gate.
 * A diff with no such lines writes an empty report: there is nothing to mutate.
 * MUTATION_CONCURRENCY overrides the config's concurrency (CI has more cores than a laptop).
 *
 *   git diff --unified=0 origin/main...HEAD -- src > changed.diff && node scripts/mutation.ts changed.diff
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, matchesGlob } from "node:path";
import { Stryker } from "@stryker-mutator/core";
import * as z from "zod";

const REPORT = "reports/mutation/mutation.json";

const patterns = z
  .object({ mutate: z.array(z.string()) })
  .parse(JSON.parse(readFileSync("stryker.config.json", "utf8"))).mutate;
const include = patterns.filter((pattern) => !pattern.startsWith("!"));
const exclude = patterns.filter((pattern) => pattern.startsWith("!")).map((p) => p.slice(1));
const selected = (file: string): boolean =>
  include.some((pattern) => matchesGlob(file, pattern)) &&
  !exclude.some((pattern) => matchesGlob(file, pattern));

/** "src/a.ts:12-20" for every run of added or changed lines in a selected file. */
function changedRanges(diff: string): string[] {
  const ranges: string[] = [];
  let file: string | undefined;
  for (const line of diff.split("\n")) {
    if (line.startsWith("+++ ")) file = /^\+\+\+ b\/(.+)$/.exec(line)?.[1];
    const hunk = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (hunk === null || file === undefined || !selected(file)) continue;
    const start = Number(hunk[1]);
    const count = Number(hunk[2] ?? "1");
    if (count > 0) ranges.push(`${file}:${String(start)}-${String(start + count - 1)}`);
  }
  return ranges;
}

const diffFile = process.argv[2];
if (diffFile === undefined) throw new Error("usage: node scripts/mutation.ts <diff file>");
const ranges = changedRanges(readFileSync(diffFile, "utf8"));
console.log(`mutation: ${String(ranges.length)} changed line ranges to mutate`);
if (ranges.length === 0) {
  mkdirSync(dirname(REPORT), { recursive: true });
  writeFileSync(REPORT, JSON.stringify({ schemaVersion: "2", thresholds: {}, files: {} }));
} else {
  const concurrency = process.env["MUTATION_CONCURRENCY"];
  await new Stryker({
    mutate: ranges,
    ...(concurrency === undefined ? {} : { concurrency: Number(concurrency) }),
  }).runMutationTest();
}
