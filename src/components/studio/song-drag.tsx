"use client";

import {
  type Announcements,
  closestCenter,
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DropAnimation,
  type KeyboardCoordinateGetter,
  KeyboardSensor,
  MouseSensor,
  type ScreenReaderInstructions,
  TouchSensor,
  type UniqueIdentifier,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { createContext, type ReactNode, useContext, useMemo, useState } from "react";
import { useReducedMotion } from "@/components/site/use-reduced-motion";
import type { Row } from "@/lib/studio/model";
import { CardDragContext, type DragKit } from "./drag-kit";
import { colorOf, Icon } from "./look";
import { selectKeys, selectRow } from "./selectors";
import type { StudioController } from "./studio-controller";
import { useController, useStudio, useStudioOf } from "./use-studio";

/**
 * Reordering songs by dragging a card's handle: mouse, touch (after a short hold, so a swipe
 * still scrolls the page) and keyboard. A dropped song moves exactly as its move buttons move
 * it. The cards stay where they are while a copy of the dragged song's title line follows the
 * pointer and a line marks where it will land.
 */

interface DragState {
  readonly active: string;
  readonly over: string | null;
}

const DragStateContext = createContext<DragState | null>(null);

/** Settles like a spring without a bounce (no motion library here). */
const DROP: DropAnimation = { duration: 250, easing: "cubic-bezier(0.2, 0, 0, 1)" };

const STEPS: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };

/**
 * Up and down arrows move the dragged song one place at a time: its copy jumps to the middle of
 * the next card above or below, whatever the cards' heights. Other keys do nothing. Each step
 * starts from the card the last step aimed at, not from the card the copy is over: that one only
 * updates once the page has scrolled the copy into view, so quick presses would repeat a step.
 */
function makeStepper() {
  let aim: UniqueIdentifier | null = null;
  const getter: KeyboardCoordinateGetter = (event, { context, currentCoordinates }) => {
    const step = STEPS[event.code];
    const { active, over, collisionRect, droppableRects } = context;
    if (step === undefined || active === null || collisionRect === null) return undefined;
    event.preventDefault();
    const order = [...droppableRects.entries()]
      .sort(([, a], [, b]) => a.top - b.top)
      .map(([id]) => id);
    const next = order[order.indexOf(aim ?? over?.id ?? active.id) + step];
    const target = next === undefined ? undefined : droppableRects.get(next);
    if (next === undefined || target === undefined) return undefined;
    aim = next;
    return { x: currentCoordinates.x, y: target.top + (target.height - collisionRect.height) / 2 };
  };
  return {
    getter,
    reset: (): void => {
      aim = null;
    },
  };
}

const DRAG_INSTRUCTIONS: ScreenReaderInstructions = {
  draggable:
    "Press Space to pick up this song. Use the up and down arrow keys to move it, Space to drop it, or Escape to cancel.",
};

const titleOf = (row: Row | undefined): string =>
  row === undefined || row.title === "" ? "Untitled song" : row.title;

/** What a screen reader hears while a song is dragged. */
export function dragAnnouncements(controller: StudioController): Announcements {
  const place = (id: UniqueIdentifier) => {
    const rows = controller.studio.saved.rows;
    const index = rows.findIndex((row) => row.key === String(id));
    return {
      position: String(index + 1),
      total: String(rows.length),
      title: titleOf(rows[index]),
    };
  };
  // A picked-up song is first over its own place; saying so would cut off "Picked up".
  let heard: UniqueIdentifier | null = null;
  return {
    onDragStart: ({ active }) => {
      heard = active.id;
      const { title, position, total } = place(active.id);
      return `Picked up ${title}, song ${position} of ${total}.`;
    },
    onDragOver: ({ over }) => {
      const id = over?.id ?? null;
      if (id === heard) return undefined;
      heard = id;
      return id === null
        ? "Not over a song. Dropping here keeps the order."
        : `Moved to position ${place(id).position}.`;
    },
    // The list has already moved the song when this is asked, so its own place is where it landed.
    onDragEnd: ({ active }) => `Dropped at position ${place(active.id).position}.`,
    onDragCancel: () => "Reorder cancelled.",
  };
}

/** Moves the dropped song to the place of the song it was dropped on, as the move buttons do. */
function drop(controller: StudioController, { active, over }: DragEndEvent): void {
  if (over === null) return;
  const keys = controller.studio.saved.rows.map((row) => row.key);
  const by = keys.indexOf(String(over.id)) - keys.indexOf(String(active.id));
  if (by !== 0) controller.moveRow(String(active.id), by);
}

/** The floating copy of the dragged song's title line; screen readers hear the announcements. */
function DragCopy({ songKey }: { readonly songKey: string }) {
  const { row, index } = useStudioOf(selectRow, songKey);
  return (
    <div
      aria-hidden
      className="flex size-full cursor-grabbing items-center gap-3 rounded-control border border-white/12 bg-[#1c1a12]/90 shadow-[0_12px_32px_rgb(0_0_0/35%)] backdrop-blur-[3px]"
    >
      <span className="grid w-10 shrink-0 place-items-center text-fg pointer-coarse:w-12">
        <Icon name="grip" />
      </span>
      <span
        aria-hidden
        className="grid size-8 shrink-0 place-items-center rounded-pill text-title-4 text-ground"
        style={{ background: colorOf(index) }}
      >
        {String(index + 1)}
      </span>
      <span className="min-w-0 flex-1 truncate text-title-3">{titleOf(row)}</span>
    </div>
  );
}

function DragList({ children }: { readonly children: ReactNode }) {
  const controller = useController();
  const reduced = useReducedMotion();
  const [stepper] = useState(makeStepper);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: stepper.getter }),
  );
  const [state, setState] = useState<DragState | null>(null);
  const announcements = useMemo(() => dragAnnouncements(controller), [controller]);
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      accessibility={{ announcements, screenReaderInstructions: DRAG_INSTRUCTIONS }}
      onDragStart={({ active }) => {
        stepper.reset();
        setState({ active: String(active.id), over: String(active.id) });
      }}
      onDragOver={({ active, over }) => {
        setState({ active: String(active.id), over: over === null ? null : String(over.id) });
      }}
      onDragEnd={(event) => {
        stepper.reset();
        setState(null);
        drop(controller, event);
      }}
      onDragCancel={() => {
        stepper.reset();
        setState(null);
      }}
    >
      <DragStateContext value={state}>{children}</DragStateContext>
      <DragOverlay dropAnimation={reduced ? null : DROP}>
        {state === null ? null : <DragCopy songKey={state.active} />}
      </DragOverlay>
    </DndContext>
  );
}

/** Where the line that marks the drop goes on this card, if it is the one under the pointer. */
function dropEdge(state: DragState | null, key: string, keys: readonly string[]) {
  if (state?.over !== key || state.active === key) return null;
  return keys.indexOf(state.active) < keys.indexOf(key) ? "after" : "before";
}

function DragCard({
  songKey,
  children,
}: {
  readonly songKey: string;
  readonly children: ReactNode;
}) {
  const keys = useStudio(selectKeys);
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, isDragging } = useDraggable({
    id: songKey,
  });
  const { setNodeRef: setDropNode } = useDroppable({ id: songKey });
  const state = useContext(DragStateContext);
  const drag = useMemo(
    () => ({ setNode: setNodeRef, setHandle: setActivatorNodeRef, attributes, listeners }),
    [setNodeRef, setActivatorNodeRef, attributes, listeners],
  );
  const edge = dropEdge(state, songKey, keys);
  return (
    <CardDragContext value={drag}>
      <div
        ref={setDropNode}
        data-dragging={isDragging ? "" : undefined}
        className={`relative transition-opacity duration-150 ease-out ${isDragging ? "opacity-40" : ""}`}
      >
        {children}
        {edge === null ? null : (
          <span
            aria-hidden
            data-drop-line={edge}
            className={`pointer-events-none absolute inset-x-3 h-1 rounded-pill bg-fg ${edge === "before" ? "-top-2.5" : "-bottom-2.5"}`}
          />
        )}
      </div>
    </CardDragContext>
  );
}

export const DRAG_KIT: DragKit = { List: DragList, Card: DragCard };
