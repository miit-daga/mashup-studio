"use client";

import dynamic from "next/dynamic";

/**
 * The Liquid Glass drawing layer (WebGL2, about 56 kB gzip), loaded after the page is
 * interactive instead of with it. Until it arrives, and in browsers without WebGL2, the host
 * keeps its CSS look (frosted fill, hairline, shadow), so nothing jumps. Put it first inside an
 * element marked `data-glass-host`: the library draws on the host's first child.
 */
export const LazyGlassLayer = dynamic(
  () => import("@/components/liquid-glass/glass-layer").then((module) => module.GlassLayer),
  { ssr: false },
);
