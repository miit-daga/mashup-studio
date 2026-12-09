"use client";

import { createContext, useContext, useMemo } from "react";
import { decodeAudio } from "@/boundary/decode";
import { useEngine } from "@/components/engine/use-engine";
import type { ToolDeps } from "./deps";

/**
 * Tests put a stand-in engine here. Pages leave it empty and get the shared engine worker,
 * started when the first file comes.
 */
export const ToolDepsContext = createContext<ToolDeps | null>(null);

export function useToolDeps(): ToolDeps {
  const given = useContext(ToolDepsContext);
  const engine = useEngine();
  return useMemo(() => given ?? { engine, decode: decodeAudio }, [given, engine]);
}
