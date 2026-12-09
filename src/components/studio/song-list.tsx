"use client";

import { Fragment, useContext } from "react";
import { Button } from "@/components/glass/button";
import { DragKitContext } from "./drag-kit";
import { ADD_SONG_ID } from "./look";
import { selectKeys } from "./selectors";
import { SongCard } from "./song-card";
import { TransitionRow } from "./transition-row";
import { useController, useStudio } from "./use-studio";

/**
 * The songs in order with a transition between each pair. It re-renders only when songs are
 * added, removed or moved; each card follows its own song. With the drag kit loaded, songs can
 * also be dragged into a new order.
 */
export function SongList() {
  const controller = useController();
  const keys = useStudio(selectKeys);
  const kit = useContext(DragKitContext);
  const songs = keys.map((key, i) => (
    <Fragment key={key}>
      {kit === null ? (
        <SongCard songKey={key} />
      ) : (
        <kit.Card songKey={key}>
          <SongCard songKey={key} />
        </kit.Card>
      )}
      {i < keys.length - 1 ? <TransitionRow index={i} /> : null}
    </Fragment>
  ));
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-4">
        {kit === null ? songs : <kit.List>{songs}</kit.List>}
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
