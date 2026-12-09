"use client";

import { useRef, useState } from "react";
import { nextSongId } from "./deps";
import { DropZone } from "./drop-zone";
import { attempt, loadFile, progressText } from "./files";
import { type AnalyzeKind, type Entry, ResultCard, resultSummary } from "./result-card";
import { useToolDeps } from "./use-tool-deps";

/**
 * The BPM finder and the key finder: one result card per file. Files are analyzed one at a time,
 * so a stack of long songs never fills the memory; only the readings are kept.
 */
export function AnalyzeTool({ kind }: { readonly kind: AnalyzeKind }) {
  const deps = useToolDeps();
  const [entries, setEntries] = useState<readonly Entry[]>([]);
  const [said, setSaid] = useState("");
  const queue = useRef<Promise<void>>(Promise.resolve());

  const update = (id: string, change: Partial<Entry>): void => {
    setEntries((list) => list.map((entry) => (entry.id === id ? { ...entry, ...change } : entry)));
  };

  const analyze = async (entry: Entry, file: File): Promise<void> => {
    const analysis = await attempt(
      "analyzing a file",
      () =>
        loadFile(deps, entry.id, file, (fraction, message) => {
          update(entry.id, { status: progressText(fraction, message) });
        }),
      (message) => {
        update(entry.id, { status: message, failed: true });
        setSaid(`${entry.name}: ${message}`);
      },
    );
    if (analysis === null) return;
    // Only the readings are kept; the audio is released straight away.
    deps.engine().drop(entry.id);
    update(entry.id, { status: "", analysis });
    setSaid(`${entry.name}: ${resultSummary(kind, analysis)}`);
  };

  const add = (files: readonly File[]): void => {
    for (const file of files) {
      const entry: Entry = {
        id: nextSongId(),
        name: file.name,
        status: "Waiting for the files before it",
        analysis: null,
        failed: false,
      };
      setEntries((list) => [...list, entry]);
      queue.current = queue.current.then(() => analyze(entry, file));
    }
  };

  return (
    <section
      aria-label={kind === "bpm" ? "BPM finder" : "Key finder"}
      className="flex flex-col gap-4"
    >
      <DropZone multiple onFiles={add} />
      <p role="status" className="sr-only">
        {said}
      </p>
      {entries.length === 0 ? null : (
        <ul className="flex flex-col gap-4" aria-label="Results">
          {entries.map((entry) => (
            <ResultCard key={entry.id} kind={kind} entry={entry} />
          ))}
        </ul>
      )}
    </section>
  );
}
