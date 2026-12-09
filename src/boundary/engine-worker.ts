/**
 * The audio engine's script: scripts/build-worker.mjs bundles src/engine/worker.ts into
 * public/engine/worker.js on every build. `ENGINE_BUILD` (next.config.ts) changes with every
 * deploy, so a visitor never runs an engine from an older deploy than the page.
 */
export const ENGINE_WORKER_URL = `/engine/worker.js?v=${process.env["ENGINE_BUILD"] ?? "dev"}`;

/**
 * Starts the audio engine in a plain (classic) worker. It is one self-contained file, so it
 * starts the same whether it comes from the network, the HTTP cache or the offline cache.
 * Call it from client code only, after the page has loaded (a worker needs a browser).
 */
export function startEngineWorker(): Worker {
  return new Worker(ENGINE_WORKER_URL, { name: "audio-engine" });
}
