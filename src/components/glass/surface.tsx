import type { HTMLAttributes, ReactNode } from "react";
import { GlassCard } from "@/components/liquid-glass/glass-card";
import { WARM_GLASS } from "./look";

export interface SurfaceProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "className" | "children"> {
  readonly children: ReactNode;
  /** Size, padding and layout. Corners default to the card radius; pass `rounded-*` to change. */
  readonly className?: string;
  /** Set when something moves behind the surface (it then repaints every frame on screen). */
  readonly live?: boolean;
}

/**
 * A glass panel for content: cards, panels, the nav pill. It frosts and bends the warm
 * backdrop behind it; without WebGL2 it is a plain frosted panel with the same layout.
 * Long text and forms read best on a `Surface` with the default tint.
 */
export function Surface({
  children,
  className = "",
  live = false,
  ...rest
}: Readonly<SurfaceProps>) {
  const corners = /(^|\s)rounded-/.test(className) ? "" : "rounded-card";
  return (
    <GlassCard live={live} optics={WARM_GLASS} className={`${corners} ${className}`} {...rest}>
      {children}
    </GlassCard>
  );
}
