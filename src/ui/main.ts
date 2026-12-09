import { EngineClient } from "../boundary/engine-client";
import { registerServiceWorker } from "../boundary/pwa";
import { loadSaved } from "../boundary/saved-state";
import { App } from "./app";
import { Loader } from "./loader";
import { Studio } from "./studio";

const studio = new Studio(loadSaved());
const engine = new EngineClient(new URL("./worker.js", import.meta.url).href);
new App(studio, engine, new Loader(studio, engine)).start();
registerServiceWorker();
