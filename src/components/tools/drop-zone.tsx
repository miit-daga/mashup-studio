"use client";

import { type DragEvent, useId, useRef, useState } from "react";
import { Button } from "@/components/glass/button";
import { Surface } from "@/components/glass/surface";
import { AUDIO_ACCEPT, audioFiles } from "./files";

export interface DropZoneProps {
  /** Several files at once (the finders, join) or one (the cutter). */
  readonly multiple: boolean;
  readonly onFiles: (files: File[]) => void;
}

/**
 * Where files come in: a button that opens the file picker, and the whole panel takes dropped
 * files. Files that are not audio are ignored; a one-file tool keeps only the first.
 */
export function DropZone({ multiple, onFiles }: DropZoneProps) {
  const input = useRef<HTMLInputElement>(null);
  const hint = useId();
  const [over, setOver] = useState(false);
  const take = (files: FileList | null): void => {
    const audio = audioFiles(files ?? [], multiple);
    if (audio.length > 0) onFiles(audio);
  };
  const drop = (event: DragEvent): void => {
    event.preventDefault();
    setOver(false);
    take(event.dataTransfer.files);
  };
  const ring = over ? "outline-2 outline-accent outline-dashed outline-offset-4" : "";
  return (
    <Surface
      className={`flex flex-col items-start gap-3 p-6 max-sm:p-4 ${ring}`}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => {
        setOver(false);
      }}
      onDrop={drop}
      data-testid="drop-zone"
    >
      <input
        ref={input}
        type="file"
        hidden
        accept={AUDIO_ACCEPT}
        multiple={multiple}
        aria-label={multiple ? "Audio files" : "Audio file"}
        onChange={(event) => {
          take(event.currentTarget.files);
          event.currentTarget.value = "";
        }}
      />
      <Button
        variant="primary"
        aria-describedby={hint}
        onClick={() => {
          input.current?.click();
        }}
      >
        {multiple ? "Choose audio files" : "Choose an audio file"}
      </Button>
      <p id={hint} className="text-body-6 text-muted">
        {multiple ? "Or drop them here." : "Or drop it here."} MP3, M4A, WAV, OGG or FLAC.
      </p>
    </Surface>
  );
}
