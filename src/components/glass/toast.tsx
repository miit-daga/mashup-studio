"use client";

import { GlassToaster, toast } from "@/components/liquid-glass/glass-toast";
import { WARM_OVERLAY } from "./look";

/**
 * The place toasts appear, bottom centre, above the studio's mix bar. Mount it once in a
 * layout that needs toasts (the studio and the tools), not in the root layout: the landing
 * page stays free of its code.
 */
export function Toaster() {
  return (
    <GlassToaster
      side="bottom"
      align="center"
      offset={128}
      optics={WARM_OVERLAY}
      aria-label="Notifications"
    />
  );
}

export type NoticeKind = "info" | "success" | "error";

export interface Notice {
  readonly title: string;
  readonly description?: string;
  readonly kind?: NoticeKind;
}

/**
 * Shows a toast and returns its id. Errors interrupt a screen reader and stay until dismissed;
 * the others wait for a pause and leave after five seconds.
 */
export function notify({ title, description, kind = "info" }: Notice): string {
  const options = {
    title,
    ...(description === undefined ? {} : { description }),
    ...(kind === "error" ? { duration: Number.POSITIVE_INFINITY } : {}),
  };
  return toast[kind](options);
}
