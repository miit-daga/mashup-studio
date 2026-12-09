import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "esbuild";

const common = {
  bundle: true,
  format: "esm",
  target: "es2022",
  minify: true,
  sourcemap: true,
  logLevel: "warning",
};

await Promise.all([
  build({ ...common, entryPoints: ["web/src/ui/main.ts"], outfile: "static/studio/js/main.js" }),
  build({
    ...common,
    entryPoints: ["web/src/engine/worker.ts"],
    outfile: "static/studio/js/worker.js",
  }),
  build({ ...common, entryPoints: ["web/src/landing/main.ts"], outfile: "static/js/landing.js" }),
  build({ ...common, entryPoints: ["web/src/tools/main.ts"], outfile: "static/tools/js/tools.js" }),
]);

/** Site files whose change should make returning visitors fetch a fresh offline copy. */
function siteFiles(dir) {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => !["audio", "sw.js", "sw.js.map"].includes(entry.name))
    .flatMap((entry) => {
      const path = join(dir, entry.name);
      return entry.isDirectory() ? siteFiles(path) : [path];
    })
    .filter((path) => !path.endsWith(".map"))
    .sort();
}

// The service worker is built last: its cache version is a hash of everything it may store.
const hash = createHash("sha256");
for (const path of siteFiles("static")) hash.update(path).update(readFileSync(path));
await build({
  ...common,
  format: "iife",
  entryPoints: ["web/src/sw/sw.ts"],
  outfile: "static/sw.js",
  define: { SW_VERSION: JSON.stringify(hash.digest("hex").slice(0, 12)) },
});
