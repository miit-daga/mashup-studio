"use client";

import { useState } from "react";
import { reportError } from "@/boundary/log";
import { clickTrack } from "./click-track";
import { useEngine } from "./use-engine";

const TEST_BPM = 120;
const TEST_SECONDS = 12;

type Check =
  | { readonly state: "idle" }
  | { readonly state: "running" }
  | { readonly state: "done"; readonly bpm: number; readonly seconds: number }
  | { readonly state: "failed" };

function describe(check: Check): string {
  switch (check.state) {
    case "idle":
      return "";
    case "running":
      return "Analyzing a 12 second click track…";
    case "done":
      return `The audio engine works: it found ${check.bpm.toFixed(1)} BPM in ${check.seconds.toFixed(1)} s.`;
    case "failed":
      return "The audio engine did not start in this browser.";
  }
}

/**
 * Runs the real audio engine worker on a generated click track. It proves the worker loads
 * on this page and in this browser; the studio replaces it.
 */
export function EngineCheck() {
  const engine = useEngine();
  const [check, setCheck] = useState<Check>({ state: "idle" });

  const run = (): void => {
    setCheck({ state: "running" });
    const started = performance.now();
    engine()
      .load("engine-check", clickTrack(TEST_BPM, TEST_SECONDS))
      .then((analysis) => {
        setCheck({
          state: "done",
          bpm: analysis.bpm,
          seconds: (performance.now() - started) / 1000,
        });
      })
      .catch((error: unknown) => {
        reportError("checking the audio engine", error);
        setCheck({ state: "failed" });
      });
  };

  return (
    <div className="flex flex-col items-start gap-3">
      <button type="button" onClick={run} disabled={check.state === "running"}>
        Check the audio engine
      </button>
      <p className="text-body-6 text-muted" aria-live="polite" data-engine-status>
        {describe(check)}
      </p>
    </div>
  );
}
