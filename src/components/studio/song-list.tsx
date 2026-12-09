"use client";

import { Fragment } from "react";
import { Button } from "@/components/glass/button";
import { ADD_SONG_ID } from "./look";
import { selectKeys } from "./selectors";
import { SongCard } from "./song-card";
import { TransitionRow } from "./transition-row";
import { useController, useStudio } from "./use-studio";

/**
 * The songs in order with a transition between each pair. It re-renders only when songs are
 * added, removed or moved; each card follows its own song.
 */
export function SongList() {
  const controller = useController();
  const keys = useStudio(selectKeys);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-4">
        {keys.map((key, i) => (
          <Fragment key={key}>
            <SongCard songKey={key} />
            {i < keys.length - 1 ? <TransitionRow index={i} /> : null}
          </Fragment>
        ))}
      </div>
      <Button
        id={ADD_SONG_ID}
        className="self-start"
        onClick={() => {
          controller.addRow();
        }}
      >
        Add song
      </Button>
    </div>
  );
}
