"use client";

import { useCallback, useRef } from "react";
import type { Engine } from "@/boundary/engine-client";
import { LazyEngine } from "@/boundary/lazy-engine";

/**
 * The page's audio engine. Its client and worker load on the first call, so pages that never
 * analyze anything never download them. Call the returned function from event handlers or
 * effects, not while rendering: a worker only exists in the browser.
 */
export function useEngine(): () => LazyEngine {
  const engine = useRef<LazyEngine | null>(null);
  return useCallback(() => {
    engine.current ??= new LazyEngine();
    return engine.current;
  }, []);
}

/** An `Engine` over `useEngine()`'s getter: the engine starts with the first call that needs it. */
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
