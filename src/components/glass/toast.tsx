"use client";

import { toast } from "@ui-sdk/react/toast";
import dynamic from "next/dynamic";
import { WARM_OVERLAY } from "./look";

/**
 * Liquid Glass UI's toaster (with its page-gather effect) loads after the page is interactive.
 * Toasts are queued by UI SDK's `toast()`, which this module calls directly, so a notice sent
 * before the toaster has loaded still shows once it arrives.
 */
const GlassToaster = dynamic(
  () => import("@/components/liquid-glass/glass-toast").then((module) => module.GlassToaster),
  { ssr: false },
);

/**
 * The place toasts appear, bottom centre, above the studio's mix bar. Mount it once in a
 * layout that needs toasts (the studio and the tools), not in the root layout.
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
