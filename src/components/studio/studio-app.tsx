"use client";

import { useState, useSyncExternalStore } from "react";
import type { Engine } from "@/boundary/engine-client";
import { loadSaved } from "@/boundary/saved-state";
import { useEngine } from "@/components/engine/use-engine";
import { notify } from "@/components/glass/toast";
import { StudioController } from "./studio-controller";
import { StudioView } from "./studio-view";

/**
 * The studio as the page mounts it. Saved songs live in this browser, so the studio draws only
 * once it runs in the browser; the server sends the page's frame and a short loading line.
 */

/** The engine the page uses, started by the first call that needs it. */
export function lazyEngine(get: () => Engine): Engine {
  return {
    load: (id, audio, progress) => get().load(id, audio, progress),
    drop: (id) => {
      get().drop(id);
    },
    plan: (project) => get().plan(project),
    render: (project, preview, progress, speed) => get().render(project, preview, progress, speed),
  };
}

const subscribeNothing = (): (() => void) => () => undefined;

function BrowserStudio() {
  const engine = useEngine();
  const [controller] = useState(
    () =>
      new StudioController({
        saved: loadSaved(),
        engine: lazyEngine(engine),
        toast: (notice) => {
          notify(notice);
        },
      }),
  );
  return <StudioView controller={controller} />;
}

export function StudioApp() {
  const inBrowser = useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
  if (inBrowser) return <BrowserStudio />;
  return (
    <main id="main" className="mx-auto max-w-[1280px] px-6 py-10">
      <h1 className="text-title-2">Mashup Studio</h1>
      <p className="mt-2 text-body-6 text-muted">Opening the studio…</p>
    </main>
  );
}
