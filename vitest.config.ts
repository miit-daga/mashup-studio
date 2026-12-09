import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** Third-party components copied in by the shadcn CLI: not our code, not our coverage. */
const THIRD_PARTY = ["src/components/liquid-glass/**", "src/components/magicui/**"];

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    testTimeout: 30_000,
    // Engine tests analyze whole synthetic songs; more parallel workers spike memory.
    maxWorkers: 2,
    // next build sets this from `trailingSlash: true`; next/link then writes "/studio/" hrefs.
    env: { __NEXT_TRAILING_SLASH: "true" },
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/**/test-support/**", ...THIRD_PARTY],
      reporter: ["text", "lcov", "json-summary"],
      thresholds: { lines: 70, branches: 70 },
    },
  },
});
