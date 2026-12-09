"use client";

import { useEffect, useRef, useState } from "react";
import { ButtonLink } from "@/components/glass/button-link";
import { type SavedFile, savedFile, startDownload } from "./files";

/**
 * The last saved file: its download starts at once, and a link stays on the page in case the
 * browser blocked it. Saving again, or leaving the page, releases the previous file's memory.
 */
export function useSavedFile() {
  const [saved, setSaved] = useState<SavedFile | null>(null);
  const current = useRef<SavedFile | null>(null);

  const save = (bytes: Uint8Array, name: string): void => {
    if (current.current !== null) URL.revokeObjectURL(current.current.url);
    const file = savedFile(bytes, name);
    current.current = file;
    setSaved(file);
    startDownload(file);
  };

  useEffect(
    () => () => {
      if (current.current !== null) URL.revokeObjectURL(current.current.url);
    },
    [],
  );

  return { saved, save };
}

/** The fallback link to the last saved file, in case the browser blocked the download. */
export function SavedLink({ saved }: { readonly saved: SavedFile | null }) {
  if (saved === null) return null;
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="text-body-6 text-muted">Saved. If the download did not start, use this link:</p>
      <ButtonLink href={saved.url} download={saved.name} className="max-w-full">
        <span className="min-w-0 truncate">{saved.name}</span>
      </ButtonLink>
    </div>
  );
}
