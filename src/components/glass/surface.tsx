import type { HTMLAttributes, ReactNode } from "react";
import { LazyGlassLayer } from "./lazy-layer";
import { CARD_FALLBACK, CARD_SHADOW, SURFACE_GLASS, type SurfaceLook } from "./look";

export interface SurfaceProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "className" | "children"> {
  readonly children: ReactNode;
  /** Size, padding and layout. Corners default to the card radius; pass `rounded-*` to change. */
  readonly className?: string;
  /** Set when something moves behind the surface (it then repaints every frame on screen). */
  readonly live?: boolean;
  /**
   * `panel` (default): frosted, for content. `chrome`: the nav floating over the page, frosted
   * deeper with a sharp rim. `overlay`: deep frost, for a panel that opens over text (the phone menu).
   */
  readonly look?: SurfaceLook;
}

/**
 * A glass panel for content: cards, panels, the nav pill. It frosts the warm backdrop behind it
 * and bends it at a bevelled, lit rim (see SURFACE_GLASS). The page renders it as a frosted CSS
 * panel; the glass takes over once its code has loaded, and stays CSS without WebGL2.
 */
export function Surface({
  children,
  className = "",
  live = false,
  look = "panel",
  ...rest
}: Readonly<SurfaceProps>) {
  const corners = /(^|\s)rounded-/.test(className) ? "" : "rounded-card";
  const glass = SURFACE_GLASS[look];
  return (
    <div
      data-glass-host=""
      className={`relative isolate ${corners} ${CARD_FALLBACK} ${className}`}
      {...rest}
    >
      <LazyGlassLayer
        material="clear"
        tint={glass.tint}
        blur={glass.blur}
        live={live}
        swell={false}
        optics={glass.optics}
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
