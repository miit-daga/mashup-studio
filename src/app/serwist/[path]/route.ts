import { randomUUID } from "node:crypto";
import { createSerwistRoute } from "@serwist/turbopack";
import { PRECACHE_GLOBS, PRECACHE_IGNORES } from "@/sw/routes";

/** Vercel's commit hash on a deploy, a fresh id for a local build. */
const buildId = process.env["VERCEL_GIT_COMMIT_SHA"] ?? randomUUID();

/**
 * Serves the service worker (src/sw/sw.ts, bundled with esbuild at build time) as the static
 * file /serwist/sw.js, with the precache manifest built from PRECACHE_GLOBS.
 */
export const { dynamic, dynamicParams, revalidate, generateStaticParams, GET } = createSerwistRoute(
  {
    swSrc: "src/sw/sw.ts",
    globPatterns: [...PRECACHE_GLOBS],
    globIgnores: [...PRECACHE_IGNORES],
    useNativeEsbuild: true,
    esbuildOptions: { define: { BUILD_ID: JSON.stringify(buildId) } },
  },
);
