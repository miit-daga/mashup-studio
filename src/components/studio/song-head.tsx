"use client";

import { useContext } from "react";
import { Button } from "@/components/glass/button";
import type { Row } from "@/lib/studio/model";
import { type CardDrag, CardDragContext } from "./drag-kit";
import { ADD_SONG_ID, colorOf, ICON_BUTTON, Icon } from "./look";
import { type RuntimeView, selectRuntime } from "./selectors";
import { useController, useStudioOf } from "./use-studio";

/** What the title line says: the song's name once ready, otherwise where it stands. */
function statusText(runtime: RuntimeView, title: string): string {
  switch (runtime.status) {
    case "ready":
      return title;
    case "loading":
      return `${runtime.message}… ${String(Math.round(runtime.progress * 100))}%`;
    case "error":
    case "missing":
      return runtime.message;
    case "empty":
      return "Add a song";
  }
}

/** What a screen reader hears when a song's state changes (not every progress step). */
function announcement(runtime: RuntimeView, row: Row, number: string): string {
  if (runtime.status === "ready") return `Song ${number} is ready: ${row.title}.`;
  if (runtime.status === "error" || runtime.status === "missing") return runtime.message;
  if (runtime.status === "loading") return `Loading song ${number}.`;
  return "";
}

/**
 * Moving or removing a card takes the pressed button out of the page for a moment, which drops
 * keyboard focus; put it back on the first of `ids` that can take it after the change.
 */
function refocus(...ids: readonly string[]): void {
  requestAnimationFrame(() => {
    const target = ids
      .map((id) => document.getElementById(id))
      .find((node) => node instanceof HTMLButtonElement && !node.disabled);
    target?.focus();
  });
}

interface SongHeadProps {
  readonly row: Row;
  readonly index: number;
  readonly total: number;
}

/** The grip a song is dragged by; Space picks it up from the keyboard. */
function DragHandle({
  setHandle,
  attributes,
  listeners,
  number,
}: Omit<CardDrag, "setNode"> & { readonly number: string }) {
  return (
    <Button
      size="sm"
      ref={setHandle}
      className={`${ICON_BUTTON} cursor-grab touch-manipulation`}
      {...attributes}
      {...listeners}
      aria-label={`Drag to reorder song ${number}`}
    >
      <Icon name="grip" />
    </Button>
  );
}

/** Move up, move down and remove, each named with the song's number. */
function SongMoves({ row, index, total }: SongHeadProps) {
  const controller = useController();
  const number = String(index + 1);
  return (
    <div className="ms-auto flex shrink-0 gap-1">
      <Button
        size="sm"
        className={ICON_BUTTON}
        aria-label={`Move song ${number} up`}
        disabled={index === 0}
        id={`${row.key}-up`}
        onClick={() => {
          controller.moveRow(row.key, -1);
          refocus(`${row.key}-up`, `${row.key}-down`);
        }}
      >
        <Icon name="up" />
      </Button>
      <Button
        size="sm"
        className={ICON_BUTTON}
        aria-label={`Move song ${number} down`}
        disabled={index === total - 1}
        id={`${row.key}-down`}
        onClick={() => {
          controller.moveRow(row.key, 1);
          refocus(`${row.key}-down`, `${row.key}-up`);
        }}
      >
        <Icon name="down" />
      </Button>
      <Button
        size="sm"
        className={ICON_BUTTON}
        aria-label={`Remove song ${number}`}
        onClick={() => {
          controller.removeRow(row.key);
          refocus(ADD_SONG_ID);
        }}
      >
        <Icon name="remove" />
      </Button>
    </div>
  );
}

/**
 * The drag handle, the song's number in its colour, its name or status, and the move and remove
 * buttons, which wrap below the name on narrow screens.
 */
export function SongHead({ row, index, total }: SongHeadProps) {
  const runtime = useStudioOf(selectRuntime, row.key);
  const drag = useContext(CardDragContext);
  const number = String(index + 1);
  const problem = runtime.status === "error" || runtime.status === "missing";
  const quiet = runtime.status !== "ready";
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div ref={drag?.setNode} className="flex min-w-[min(100%,14rem)] flex-1 items-center gap-3">
        {drag === null ? null : (
          <DragHandle
            setHandle={drag.setHandle}
            attributes={drag.attributes}
            listeners={drag.listeners}
            number={number}
          />
        )}
        <span
          aria-hidden
          className="grid size-8 shrink-0 place-items-center rounded-pill text-title-4 text-ground"
          style={{ background: colorOf(index) }}
        >
          {number}
        </span>
        <h3
          id={`${row.key}-title`}
          className={`min-w-0 flex-1 text-title-3 break-words ${problem ? "text-danger" : ""} ${quiet && !problem ? "text-muted" : ""}`}
          data-song-title
        >
          <span className="sr-only">Song {number}: </span>
          {statusText(runtime, row.title)}
        </h3>
      </div>
      <p role="status" className="sr-only">
        {announcement(runtime, row, number)}
      </p>
      <SongMoves row={row} index={index} total={total} />
    </div>
  );
}
