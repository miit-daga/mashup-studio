"use client";

import type { DraggableAttributes, DraggableSyntheticListeners } from "@dnd-kit/core";
import { type ComponentType, createContext, type ReactNode } from "react";

/**
 * Drag and drop for the song list. The library loads as its own chunk next to the page (it
 * would not fit the studio's first-load budget), so views reach it through these contexts: no
 * kit means the list keeps only its move buttons.
 */

/** What a song's title line needs to be dragged by its handle. */
export interface CardDrag {
  /** The element the floating copy takes its size and place from. */
  readonly setNode: (element: HTMLElement | null) => void;
  readonly setHandle: (element: HTMLElement | null) => void;
  readonly attributes: DraggableAttributes;
  readonly listeners: DraggableSyntheticListeners;
}

export interface DragKit {
  /** Holds the songs that can be dragged. */
  readonly List: ComponentType<{ readonly children: ReactNode }>;
  /** One song that can be dragged and dropped on. */
  readonly Card: ComponentType<{ readonly songKey: string; readonly children: ReactNode }>;
}

export const DragKitContext = createContext<DragKit | null>(null);

export const CardDragContext = createContext<CardDrag | null>(null);
