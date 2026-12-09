"use client";

import { Suspense, use, useState, useSyncExternalStore } from "react";
import type { Engine } from "@/boundary/engine-client";
import { reportError } from "@/boundary/log";
import { loadSaved } from "@/boundary/saved-state";
import { useEngine } from "@/components/engine/use-engine";
import { notify } from "@/components/glass/toast";
import type { DragKit } from "./drag-kit";
import { StudioController } from "./studio-controller";
import { StudioView } from "./studio-view";

let dragKit: Promise<DragKit | null> | undefined;

/**
 * Drag and drop for the song list, a chunk of its own so it stays out of the page's first load.
 * The studio draws once it is here (from the first draw, so no card is drawn twice); without it,
 * songs still move with their buttons.
 */
async function importDragKit(): Promise<DragKit | null> {
  try {
    return (await import("./song-drag")).DRAG_KIT;
  } catch (error: unknown) {
    reportError("loading drag and drop", error);
    return null;
  }
}

function loadDragKit(): Promise<DragKit | null> {
  dragKit ??= importDragKit();
  return dragKit;
}

// Asked for as soon as this module runs in a browser, so it is usually here before the studio
// draws.
if (typeof window !== "undefined") void loadDragKit();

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
  const kit = use(loadDragKit());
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
  return <StudioView controller={controller} dragKit={kit} />;
}

function Opening() {
  return (
    <main id="main" className="mx-auto max-w-[1280px] px-6 py-10">
      <h1 className="text-title-2">Mashup Studio</h1>
      <p className="mt-2 text-body-6 text-muted">Opening the studio…</p>
    </main>
  );
}

export function StudioApp() {
  const inBrowser = useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  );
  if (!inBrowser) return <Opening />;
  return (
    <Suspense fallback={<Opening />}>
      <BrowserStudio />
    </Suspense>
  );
}
