/**
 * First-load JavaScript per route, measured from `next build` output, against the budgets in
 * .route-budgets.json. A route's first load is every script its prerendered HTML references
 * (gzip, as served). Also checks that the audio engine is emitted as its own worker chunk and
 * is never part of a page's first load.
 *
 *   npm run build && node scripts/route-budgets.ts
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import * as z from "zod";

const NEXT = ".next";
const CHUNKS = join(NEXT, "static", "chunks");
/** A string only the engine worker contains (src/engine/worker.ts). */
const ENGINE_MARKER = "Encoding MP3";

const budgetFile = z.object({
  routes: z.array(z.object({ route: z.string(), limitKb: z.number().positive() })),
});
const budgets = budgetFile.parse(JSON.parse(readFileSync(".route-budgets.json", "utf8"))).routes;

/** "/" is app/index.html; "/tools/bpm-finder/" is app/tools/bpm-finder.html. */
function htmlFor(route: string): string {
  const name = route === "/" ? "index" : route.replace(/^\/|\/$/g, "");
  return join(NEXT, "server", "app", `${name}.html`);
}

/**
 * Scripts the page loads: script tags and preloads. Polyfills marked `noModule` are skipped:
 * browsers that run the site's modules never download them.
 */
function scriptsOf(html: string): string[] {
  const tags = [...html.matchAll(/<(?:script|link)\b[^>]*>/g)].map((match) => match[0]);
  const found = tags
    .filter((tag) => !/\bnoModule\b/i.test(tag))
    .map((tag) => /\/_next\/(static\/chunks\/[^"'\s?]+\.js)/.exec(tag)?.[1])
    .filter((file): file is string => file !== undefined);
  return [...new Set(found)];
}

const gzipKb = (file: string): number => gzipSync(readFileSync(join(NEXT, file))).length / 1024;
const hasEngine = (file: string): boolean =>
  readFileSync(join(NEXT, file), "utf8").includes(ENGINE_MARKER);

const failures: string[] = [];
const report = (ok: boolean, line: string): void => {
  console.log(`${ok ? "ok  " : "FAIL"} ${line}`);
  if (!ok) failures.push(line);
};

for (const { route, limitKb } of budgets) {
  const path = htmlFor(route);
  if (!existsSync(path)) {
    report(false, `${route}: no prerendered page at ${path} (run next build first)`);
    continue;
  }
  const scripts = scriptsOf(readFileSync(path, "utf8"));
  const total = scripts.reduce((sum, file) => sum + gzipKb(file), 0);
  report(
    total <= limitKb,
    `${route}: ${total.toFixed(1)} kB first-load JS (limit ${String(limitKb)} kB)`,
  );
  const engine = scripts.filter(hasEngine);
  report(engine.length === 0, `${route}: audio engine not in the first load`);
}

const engineChunks = readdirSync(CHUNKS)
  .filter((name) => name.endsWith(".js"))
  .map((name) => join("static", "chunks", name))
  .filter(hasEngine);
report(engineChunks.length > 0, `audio engine worker chunk: ${engineChunks.join(", ") || "none"}`);

if (failures.length > 0) process.exit(1);
