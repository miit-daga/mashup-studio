import { withSerwist } from "@serwist/turbopack";
import type { NextConfig } from "next";

/** The reading pages were plain .html files before; their old URLs move permanently. */
const MOVED_PAGES = ["privacy", "terms", "helper"] as const;

const config: NextConfig = {
  // Every URL ends in a slash (/studio/, /tools/bpm-finder/), exactly as before the move.
  trailingSlash: true,
  poweredByHeader: false,
  reactStrictMode: true,
  experimental: {
    // Turbopack keeps its work on disk (.next/cache) between runs, so repeat dev starts and
    // builds (Vercel keeps the cache between deploys) only redo what changed.
    turbopackFileSystemCacheForDev: true,
    turbopackFileSystemCacheForBuild: true,
  },
  typescript: {
    // The copied third-party components are written for plain `strict`; our own code is held
    // to tsconfig.json's stricter settings by `npm run typecheck`. See CONTRIBUTING.md.
    tsconfigPath: "tsconfig.build.json",
  },
  redirects() {
    return Promise.resolve(
      MOVED_PAGES.map((page) => ({
        source: `/${page}.html`,
        destination: `/${page}/`,
        statusCode: 301 as const,
      })),
    );
  },
  headers() {
    return Promise.resolve([
      {
        // The worker lives under /serwist/ but controls the whole site; browsers check for a
        // new one on every visit.
        source: "/serwist/sw.js",
        headers: [
          { key: "Service-Worker-Allowed", value: "/" },
          { key: "Cache-Control", value: "no-cache" },
        ],
      },
    ]);
  },
};

export default withSerwist(config);
