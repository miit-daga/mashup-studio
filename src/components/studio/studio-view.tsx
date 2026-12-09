"use client";

import { useEffect } from "react";
import { type DragKit, DragKitContext } from "./drag-kit";
import { MedleyPanel } from "./medley-panel";
import { MixBar } from "./mix-bar";
import { OrderPanel } from "./order-panel";
import { PlanNotice } from "./plan-notice";
import { ReplaceDialog } from "./replace-dialog";
import { SettingsPanel } from "./settings-panel";
import { SharePanel } from "./share-panel";
import { SongList } from "./song-list";
import type { StudioController } from "./studio-controller";
import { StudioHeader } from "./studio-header";
import { StudioContext } from "./use-studio";

interface StudioViewProps {
  readonly controller: StudioController;
  /** Drag and drop for the song list; without it songs move with their buttons only. */
  readonly dragKit?: DragKit | null;
}

/** The whole studio page for one controller: header, songs, settings, mix bar and dialogs. */
export function StudioView({ controller, dragKit = null }: StudioViewProps) {
  useEffect(() => {
    controller.start();
    return () => {
      controller.stop();
    };
  }, [controller]);
  return (
    <StudioContext value={controller}>
      <StudioHeader />
      <main
        id="main"
        className="mx-auto grid max-w-[1280px] items-start gap-6 px-3 pt-6 pb-8 sm:px-6 min-[961px]:grid-cols-[minmax(0,1fr)_280px] min-[961px]:pb-56"
      >
        <section aria-labelledby="songs-title" className="flex min-w-0 flex-col gap-4">
          <h2 id="songs-title" className="sr-only">
            Songs
          </h2>
          <SharePanel />
          <PlanNotice />
          <MedleyPanel />
          <OrderPanel />
          <DragKitContext value={dragKit}>
            <SongList />
          </DragKitContext>
        </section>
        <SettingsPanel />
      </main>
      <MixBar />
      <ReplaceDialog />
    </StudioContext>
  );
}
