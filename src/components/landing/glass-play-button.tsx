"use client";

import type { ButtonHTMLAttributes } from "react";
import { LazyGlassLayer } from "@/components/glass/lazy-layer";

/**
 * The example's Play button: a plain button with the primary glass button's look, whose glass
 * loads after the page is interactive (as ButtonLink's does), so the landing page carries no
 * glass code in its first load.
 */
export function GlassPlayButton({
  className = "",
  children,
  ...rest
}: Readonly<ButtonHTMLAttributes<HTMLButtonElement>>) {
  return (
    <button
      type="button"
      data-glass-host=""
      className={`relative isolate inline-flex h-12 min-w-44 shrink-0 cursor-pointer items-center justify-center rounded-full bg-fg px-6 text-[15px] font-semibold whitespace-nowrap text-ground select-none ${className}`}
      {...rest}
    >
      <LazyGlassLayer material="tinted" pull={false} />
      {children}
    </button>
  );
}
