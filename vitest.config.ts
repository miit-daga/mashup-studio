import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["web/src/**/*.test.ts"],
    testTimeout: 30_000,
    // Engine tests analyze whole synthetic songs; more parallel workers spike memory.
    maxWorkers: 2,
    coverage: {
      provider: "v8",
      include: ["web/src/**/*.ts"],
      exclude: ["web/src/**/*.test.ts", "web/src/**/test-support/**"],
      reporter: ["text", "lcov", "json-summary"],
      thresholds: { lines: 70, branches: 70 },
    },
  },
});
