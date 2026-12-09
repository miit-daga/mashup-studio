import type { GlassOptics } from "@/components/liquid-glass/glass-layer";
import { guardReadback } from "./readback-guard";

// Every wrapper imports this module and pages reach the glass only through the wrappers, so the
// check runs once in the browser, before the first glass asks for WebGL2 (not on the server).
if (typeof document !== "undefined") {
  guardReadback(document.createElement("canvas"), HTMLCanvasElement.prototype);
}

/** The library's dark glass, tinted toward the warm ground (#131209) instead of neutral grey. */
const WARM_DARK = "#1c1a12";

/**
 * The site's glass for components that come whole from the library (dialogs, toasts, the
 * accordion, fields): their own optics, with the warm dark tint.
 */
export const WARM_GLASS: GlassOptics = { dark: { tintColor: WARM_DARK } };

/** Overlays (dialogs, toasts) tint toward the ground itself, so the page behind recedes. */
export const WARM_OVERLAY: GlassOptics = { dark: { tintColor: "#131209" } };

/** Panels tint a shade darker than the ground's glass, so small faint text inside them keeps 4.5:1. */
const PANEL_DARK = "#15140c";

/**
 * A panel's glass: a bevelled rim that bends the backdrop straight in from the edge, as light
 * bends through a rounded bezel (`bezel`, the engine's Glisse rim), with a thin shine along it
 * and a little colour split, a frost over the middle that keeps text calm, and a drop shadow.
 * On the dark page the tint is a shade darker than the ground and covers a little over half,
 * so the light fields and bands behind still show through. Nothing follows the cursor: at rest
 * the glass is still.
 */
const PANEL_OPTICS: GlassOptics = {
  bendMode: "bezel",
  dispersion: 0.4,
  rimShine: 0.85,
  frostMix: 0.9,
  frostEdge: 0.5,
  saturation: 1.6,
  light: 1,
  cursorLight: false,
  shadow: 1,
  shadowFlush: true,
  dark: {
    tintColor: PANEL_DARK,
    borderColor: "#ffffff",
    borderAlpha: 0.22,
    outlineColor: "#000000",
    outlineAlpha: 0.35,
  },
};

/** A Surface's glass: how much the tint covers, the frost in px, and the optics. */
export interface SurfaceGlass {
  readonly tint: number;
  readonly blur: number;
  readonly optics: GlassOptics;
}

function surfaceGlass(tint: number, blur: number, extra: GlassOptics = {}): SurfaceGlass {
  return {
    tint,
    blur,
    optics: { ...PANEL_OPTICS, ...extra, dark: { ...PANEL_OPTICS.dark, tint } },
  };
}

/**
 * The Surface looks. `panel`: content (cards, panels, the mix bar). `chrome`: what floats over
 * the page (the nav pill): headings scroll right under its links, so its middle is frosted
 * deeper, while its rim stays sharp (less frost at the edge) and shows them bend. `overlay`: a
 * panel that opens over the page's own text (the phone menu), frosted deep and tinted dark, so
 * the words underneath fade to colour behind its links.
 */
export const SURFACE_GLASS = {
  panel: surfaceGlass(0.62, 5),
  chrome: surfaceGlass(0.6, 10, { frostEdge: 0.25 }),
  overlay: surfaceGlass(0.74, 14),
} as const satisfies Record<string, SurfaceGlass>;

/** The Surface looks by name. */
export type SurfaceLook = keyof typeof SURFACE_GLASS;

/** A soft drop shadow under the glass, also there before it draws. */
export const CARD_SHADOW = "0 16.5px 36px rgb(0 0 0 / 18%), 0 26.4px 55.9px rgb(0 0 0 / 14%)";

/**
 * The look before the glass draws (and without WebGL2): the same tint and frost in CSS, a
 * hairline that also shows in forced-colors mode. Once drawn, the library clears these.
 */
export const CARD_FALLBACK =
  "border border-white/14 bg-[#1c1a12]/62 text-fg backdrop-blur-[5px] backdrop-saturate-150";

/**
 * The library draws its focus ring in its own blue; ours is the amber accent everywhere.
 * `!` because the library's class sits in the same layer with the same specificity.
 */
export const FOCUS_RING = "focus-visible:outline-accent!";

/**
 * Buttons are clear glass, so the rim bends the backdrop and catches the light. The tint is how
 * much of the glass's colour covers what it shows: the primary is cream glass, opaque enough in
 * the middle that its dark label reads, clear enough at the rim to show the bend; every other
 * button is warm dark glass, mostly clear. (The library's tinted material is painted solid in
 * the host's colour and bends nothing, so it is not used.)
 */
export const BUTTON_TINT: Record<ButtonVariant, number> = { primary: 0.88, glass: 0.3 };

/**
 * The colour of each button's glass (`--glass-tint`), its label, and its look before the glass
 * draws (and without WebGL2). The fill only shows until then: `not-data-[glass-ready]`.
 */
export const BUTTON_LOOK: Record<ButtonVariant, string> = {
  primary:
    "[--glass-tint:var(--color-cream)] text-ground! not-data-[glass-ready]:bg-cream! not-data-[glass-ready]:border-transparent!",
  glass: "[--glass-tint:#1c1a12]",
};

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
