import type { GlassOptics } from "@/components/liquid-glass/glass-layer";

/** The library's dark glass, tinted toward the warm ground (#131209) instead of neutral grey. */
const WARM_DARK = "#1c1a12";

/**
 * The site's glass for components that come whole from the library (dialogs, toasts, the
 * accordion, fields): their own optics, with the warm dark tint.
 */
export const WARM_GLASS: GlassOptics = { dark: { tintColor: WARM_DARK } };

/** Overlays (dialogs, toasts) tint toward the ground itself, so the page behind recedes. */
export const WARM_OVERLAY: GlassOptics = { dark: { tintColor: "#131209" } };

/**
 * A card's glass, as Liquid Glass UI's GlassCard draws it (glass-card.tsx, MIT, Bilal Abdullah
 * Gürşen): a rim that pulls the backdrop toward the centre close to the edge, a 3 px frost,
 * 1.5x saturation, no light; on a dark page a 62% tint and a white line just inside the rim.
 * Only the dark tint colour is ours.
 */
export const CARD_GLASS: GlassOptics = {
  bendMode: "radial",
  borderColor: "#000000",
  borderAlpha: 0,
  borderWidth: 0.95,
  outlineColor: "#000000",
  outlineAlpha: 0,
  outlineWidth: 0.1,
  frostMix: 1,
  frostEdge: 1,
  saturation: 1.5,
  refraction: 1,
  bendDepth: 0.7,
  bendCurve: 12,
  dispersion: 0,
  magnify: 0,
  light: 0,
  cursorLight: false,
  shadow: 0,
  dark: {
    tintColor: WARM_DARK,
    tint: 0.62,
    borderColor: "#ffffff",
    borderAlpha: 0.45,
    outlineColor: "#000000",
    outlineAlpha: 0.17,
  },
};
export const CARD_TINT = 0.85;
export const CARD_BLUR = 3;

/** GlassCard's soft drop shadow, drawn under the glass. */
export const CARD_SHADOW = "0 16.5px 36px rgb(0 0 0 / 8%), 0 26.4px 55.9px rgb(0 0 0 / 8%)";

/**
 * The look before the glass draws (and without WebGL2): the same tint and frost in CSS, a
 * hairline that also shows in forced-colors mode. Once drawn, the library clears these.
 */
export const CARD_FALLBACK =
  "border border-white/12 bg-[#1c1a12]/62 text-fg backdrop-blur-[3px] backdrop-saturate-150";

/**
 * The library draws its focus ring in its own blue; ours is the amber accent everywhere.
 * `!` because the library's class sits in the same layer with the same specificity.
 */
export const FOCUS_RING = "focus-visible:outline-accent!";

/** `primary`: the one main action of a view, cream glass. `glass`: everything else, clear glass. */
export type ButtonVariant = "primary" | "glass";
/** `md`: 48 px, page actions. `sm`: 40 px, toolbars and the nav. */
export type ButtonSize = "sm" | "md";

/** The look props every button and button link takes. */
export interface ButtonLook {
  readonly variant?: ButtonVariant | undefined;
  readonly size?: ButtonSize | undefined;
  readonly className?: string | undefined;
}
