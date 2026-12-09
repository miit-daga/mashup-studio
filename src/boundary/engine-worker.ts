/**
 * Starts the audio engine in a module worker. The bundler finds this exact
 * `new Worker(new URL(...), ...)` pattern and emits `engine/worker.ts` with everything it
 * imports as a separate chunk, so the engine never lands in a page's own JavaScript.
 * Call it from client code only, after the page has loaded (a worker needs a browser).
 */
export function startEngineWorker(): Worker {
  return new Worker(new URL("../engine/worker.ts", import.meta.url), {
    type: "module",
    name: "audio-engine",
  });
}
