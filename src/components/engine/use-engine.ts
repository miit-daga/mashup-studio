"use client";

import { useCallback, useRef } from "react";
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
