"use client";

import { createContext, useContext, useMemo, useSyncExternalStore } from "react";
import type { StudioController } from "./studio-controller";

/**
 * Narrow subscriptions to the studio: a view picks the few values it shows and re-renders only
 * when one of them changes, not on every progress tick of every song.
 */

export const StudioContext = createContext<StudioController | null>(null);

export function useController(): StudioController {
  const controller = useContext(StudioContext);
  if (controller === null) throw new Error("A studio view was rendered outside the studio.");
  return controller;
}

type Selector<A, T> = (controller: StudioController, arg: A) => T;

/** Same values in the same places: arrays item by item, plain objects key by key. */
export function shallowEqual<T>(a: T, b: T): boolean {
  if (Object.is(a, b)) return true;
  if (!(a instanceof Object) || !(b instanceof Object)) return false;
  const left = Object.keys(a);
  const right = new Set(Object.keys(b));
  return (
    left.length === right.size &&
    left.every((key) => right.has(key) && Object.is(Reflect.get(a, key), Reflect.get(b, key)))
  );
}

/** One view's selection: the last value it gave, kept while new ones equal it. */
class Selection<A, T> {
  private last: { readonly value: T } | null = null;

  constructor(
    private readonly controller: StudioController,
    private readonly select: Selector<A, T>,
    private readonly arg: A,
  ) {}

  readonly read = (): T => {
    const next = this.select(this.controller, this.arg);
    if (this.last !== null && shallowEqual(this.last.value, next)) return this.last.value;
    this.last = { value: next };
    return next;
  };

  readonly subscribe = (listener: () => void): (() => void) => this.controller.subscribe(listener);
}

/**
 * The value `select(controller, arg)` gives, kept while it stays shallowly equal. Pass a
 * selector defined outside the component, and anything it depends on as `arg`.
 */
export function useStudioOf<A, T>(select: Selector<A, T>, arg: A): T {
  const controller = useController();
  const selection = useMemo(
    () => new Selection(controller, select, arg),
    [controller, select, arg],
  );
  return useSyncExternalStore(selection.subscribe, selection.read, selection.read);
}

/** `useStudioOf` for a selector that needs nothing but the controller. */
export function useStudio<T>(select: (controller: StudioController) => T): T {
  return useStudioOf(select, undefined);
}
