/**
 * Bundles the audio engine (src/engine/worker.ts and everything it imports) into one plain script,
 * public/engine/worker.js, which pages start with `new Worker("/engine/worker.js?v=<build>")`.
 * A plain file starts the same way from the network, the HTTP cache or the offline cache; the
 * bundler-made worker it replaces read its settings from its own URL and broke when cached.
 *
 *   node scripts/build-worker.mjs          (run by `npm run build` and `npm run dev`)
 */
import { build } from "esbuild";

await build({
  entryPoints: ["src/engine/worker.ts"],
  outfile: "public/engine/worker.js",
  bundle: true,
  format: "iife",
  platform: "browser",
  target: "es2022",
  minify: true,
  sourcemap: true,
  legalComments: "eof",
  logLevel: "warning",
});
