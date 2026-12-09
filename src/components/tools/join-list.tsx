"use client";

import type { Ref } from "react";
import { Button } from "@/components/glass/button";
import { Surface } from "@/components/glass/surface";
import type { Analysis } from "@/engine/types";

/** A song in the join list, in play order. */
export interface JoinSong {
  readonly id: string;
  readonly name: string;
  readonly status: string;
  readonly analysis: Analysis | null;
  readonly failed: boolean;
}

export type JoinAction = "up" | "down" | "remove";

const SMALL = "h-11! min-w-11";

function SongItem({
  song,
  first,
  last,
  onAction,
}: {
  readonly song: JoinSong;
  readonly first: boolean;
  readonly last: boolean;
  readonly onAction: (id: string, action: JoinAction) => void;
}) {
  const press = (action: JoinAction) => (): void => {
    onAction(song.id, action);
  };
  return (
    <li data-song={song.id}>
      <Surface className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex min-w-0 flex-1 basis-48 flex-col gap-1">
          <p className="text-title-3 break-words">{song.name}</p>
          <p className={`text-body-6 tabular-nums ${song.failed ? "text-danger" : "text-muted"}`}>
            {song.status}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            className={SMALL}
            data-action="up"
            aria-label={`Move ${song.name} up`}
            disabled={first}
            focusableWhenDisabled
            onClick={press("up")}
          >
            Up
          </Button>
          <Button
            size="sm"
            className={SMALL}
            data-action="down"
            aria-label={`Move ${song.name} down`}
            disabled={last}
            focusableWhenDisabled
            onClick={press("down")}
          >
            Down
          </Button>
          <Button
            size="sm"
            className={SMALL}
            data-action="remove"
            aria-label={`Remove ${song.name}`}
            onClick={press("remove")}
          >
            Remove
          </Button>
        </div>
      </Surface>
    </li>
  );
}

export interface JoinListProps {
  readonly songs: readonly JoinSong[];
  readonly onAction: (id: string, action: JoinAction) => void;
  readonly listRef: Ref<HTMLOListElement>;
}

/** The songs in play order, each with Up, Down and Remove. */
export function JoinList({ songs, onAction, listRef }: JoinListProps) {
  return (
    <ol ref={listRef} aria-label="Songs to join, in play order" className="flex flex-col gap-3">
      {songs.map((song, index) => (
        <SongItem
          key={song.id}
          song={song}
          first={index === 0}
          last={index === songs.length - 1}
          onAction={onAction}
        />
      ))}
    </ol>
  );
}
