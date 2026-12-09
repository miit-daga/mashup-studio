import { decodeAudio } from "../boundary/decode";
import { EngineClient } from "../boundary/engine-client";
import { registerServiceWorker } from "../boundary/pwa";
import { startTool } from "./start";

/** The tool pages share the studio's audio engine worker; it starts when the first file comes. */
let engine: EngineClient | undefined;

registerServiceWorker();
startTool(document, {
  engine: () => (engine ??= new EngineClient("/studio/js/worker.js")),
  decode: decodeAudio,
});
