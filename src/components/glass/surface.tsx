import type { HTMLAttributes, ReactNode } from "react";
import { LazyGlassLayer } from "./lazy-layer";
import { CARD_BLUR, CARD_FALLBACK, CARD_GLASS, CARD_SHADOW, CARD_TINT } from "./look";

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
 * backdrop behind it, drawn as Liquid Glass UI's GlassCard draws it. The page renders it as a
 * frosted CSS panel; the glass takes over once its code has loaded, and stays CSS without WebGL2.
 */
export function Surface({
  children,
  className = "",
  live = false,
  ...rest
}: Readonly<SurfaceProps>) {
  const corners = /(^|\s)rounded-/.test(className) ? "" : "rounded-card";
  return (
    <div
      data-glass-host=""
      className={`relative isolate ${corners} ${CARD_FALLBACK} ${className}`}
      {...rest}
    >
      <LazyGlassLayer
        material="clear"
        tint={CARD_TINT}
        blur={CARD_BLUR}
        live={live}
        swell={false}
        optics={CARD_GLASS}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-2 rounded-[inherit]"
        style={{ boxShadow: CARD_SHADOW }}
      />
      {children}
    </div>
  );
}
