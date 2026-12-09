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
