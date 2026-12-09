"use client";

import { useMemo } from "react";
import { decodeAudio } from "@/boundary/decode";
import { useEngine } from "@/components/engine/use-engine";
import type { ToolDeps } from "./deps";

/** The shared engine worker, started when the first file comes, and the browser's decoder. */
export function useToolDeps(): ToolDeps {
  const engine = useEngine();
  return useMemo(() => ({ engine, decode: decodeAudio }), [engine]);
}
