import { EngineClient } from "../boundary/engine-client";
import { startEngineWorker } from "../boundary/engine-worker";
import { loadSaved } from "../boundary/saved-state";
import { App } from "./app";
import { Loader } from "./loader";
import { Studio } from "./studio";

const studio = new Studio(loadSaved());
const engine = new EngineClient(startEngineWorker());
new App(studio, engine, new Loader(studio, engine)).start();
