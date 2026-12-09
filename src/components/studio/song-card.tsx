"use client";

import { Surface } from "@/components/glass/surface";
import { selectRow, selectRuntime } from "./selectors";
import { SongBody } from "./song-body";
import { SongHead } from "./song-head";
import { SongSource } from "./song-source";
import { SongTimes } from "./song-times";
import { useStudioOf } from "./use-studio";

/** One song of the list. It re-renders only when its own row, status or plan changes. */
export function SongCard({ songKey }: { readonly songKey: string }) {
  const { row, index, total } = useStudioOf(selectRow, songKey);
  const { analysis } = useStudioOf(selectRuntime, songKey);
  if (row === undefined) return null;
  return (
    <Surface data-song={index}>
      <article aria-labelledby={`${songKey}-title`} className="flex flex-col gap-4 p-4 sm:p-5">
        <SongHead row={row} index={index} total={total} />
        <SongSource row={row} />
        <SongTimes row={row} />
        {analysis === null ? null : <SongBody row={row} index={index} analysis={analysis} />}
      </article>
    </Surface>
  );
}
