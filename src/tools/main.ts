import { decodeAudio } from "../boundary/decode";
import { EngineClient } from "../boundary/engine-client";
import { startEngineWorker } from "../boundary/engine-worker";
import { startTool } from "./start";

/** The tool pages share the studio's audio engine worker; it starts when the first file comes. */
let engine: EngineClient | undefined;

startTool(document, {
  engine: () => (engine ??= new EngineClient(startEngineWorker())),
  decode: decodeAudio,
});
