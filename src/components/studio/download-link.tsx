"use client";

import type { ReactNode } from "react";
import { LazyGlassLayer } from "@/components/glass/lazy-layer";
import { FOCUS_RING } from "@/components/glass/look";

/**
 * A download of something made on the page (a rendered medley), as a glass button. A plain
 * `<a download>`: next/link would treat the file's blob URL as a page to visit.
 */
export function DownloadLink({
  href,
  fileName,
  children,
  className = "",
}: {
  readonly href: string;
  readonly fileName: string;
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <a
      href={href}
      download={fileName}
      data-glass-host=""
      className={`relative isolate inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full border border-white/15 bg-white/10 px-5 text-sm font-semibold whitespace-nowrap text-fg no-underline backdrop-blur-md select-none pointer-coarse:h-12 ${FOCUS_RING} ${className}`}
    >
      <LazyGlassLayer material="clear" pull={false} />
      {children}
    </a>
  );
}
