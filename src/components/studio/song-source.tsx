"use client";

import Link from "next/link";
import { type DragEvent, useState } from "react";
import { Button } from "@/components/glass/button";
import { TextField } from "@/components/glass/fields";
import type { Row } from "@/lib/studio/model";
import { NOTE } from "./look";
import { selectHelperOnline } from "./selectors";
import { useController, useStudio } from "./use-studio";

const ACCEPT = "audio/*,.mp3,.m4a,.wav,.aac,.ogg,.opus,.flac,.webm";

/** An audio file for the song: chosen with the file picker or dropped on the zone. */
function DropZone({ row }: { readonly row: Row }) {
  const controller = useController();
  const [over, setOver] = useState(false);
  const take = (file: File | undefined): void => {
    if (file !== undefined) void controller.addFile(row.key, file);
  };
  const drop = (event: DragEvent<HTMLLabelElement>): void => {
    event.preventDefault();
    setOver(false);
    take(event.dataTransfer.files[0]);
  };
  const lead =
    row.source === "file" ? `${row.origin}. Drop another file or ` : "Drop an audio file here or ";
  return (
    <label
      data-drop
      data-over={over ? "" : undefined}
      className="flex min-h-16 cursor-pointer items-center rounded-control border border-dashed border-line-strong px-4 py-3 text-body-6 text-muted break-words focus-within:outline-2 focus-within:outline-accent data-over:border-accent data-over:bg-surface-2"
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => {
        setOver(false);
      }}
      onDrop={drop}
    >
      <input
        type="file"
        accept={ACCEPT}
        className="sr-only"
        onChange={(event) => {
          take(event.currentTarget.files?.[0]);
        }}
      />
      <span className="min-w-0">
        {lead}
        <span className="text-fg underline underline-offset-3">choose one</span>
      </span>
    </label>
  );
}

/** A YouTube link for the song, fetched through the helper on this computer. */
function YouTubeField({ row }: { readonly row: Row }) {
  const controller = useController();
  const helperOnline = useStudio(selectHelperOnline);
  const [url, setUrl] = useState(row.source === "youtube" ? row.origin : "");
  const id = `${row.key}-url`;
  const hint = `${row.key}-helper`;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-end gap-2">
        <TextField
          id={id}
          label="Or a YouTube link"
          type="url"
          inputMode="url"
          autoComplete="off"
          placeholder="youtube.com/watch?v=…"
          className="min-w-0 flex-1"
          value={url}
          onValueChange={setUrl}
          aria-describedby={helperOnline === true ? undefined : hint}
        />
        <Button
          onClick={() => {
            void controller.addYouTube(row.key, url);
          }}
        >
          Get song
        </Button>
      </div>
      {helperOnline === true ? null : (
        <p id={hint} className={NOTE}>
          Needs the free helper running on your computer.{" "}
          <Link href="/helper/" className="prose-link">
            Set it up
          </Link>
          .
        </p>
      )}
    </div>
  );
}

/** Where a song's audio comes from. */
export function SongSource({ row }: { readonly row: Row }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <DropZone row={row} />
      <YouTubeField row={row} />
    </div>
  );
}
