"use client";

import { useCallback, useRef } from "react";
import { EngineClient } from "@/boundary/engine-client";
import { startEngineWorker } from "@/boundary/engine-worker";

/**
 * The page's audio engine, started on first use so pages that never analyze anything never
 * download the worker. Call the returned function from event handlers or effects, not while
 * rendering: a worker only exists in the browser.
 */
export function useEngine(): () => EngineClient {
  const engine = useRef<EngineClient | null>(null);
  return useCallback(() => {
    engine.current ??= new EngineClient(startEngineWorker());
    return engine.current;
  }, []);
}
