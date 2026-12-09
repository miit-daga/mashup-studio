import type { GlassOptics } from "@/components/liquid-glass/glass-layer";

/**
 * The site's glass, shared by every wrapper: the library's dark glass, tinted toward the warm
 * ground (#131209) instead of its neutral grey, so panels sit in the same palette as the page.
 */
export const WARM_GLASS: GlassOptics = {
  dark: { tintColor: "#1c1a12" },
};

/** Overlays (dialogs, toasts, menus) frost the page more and tint toward the ground itself. */
export const WARM_OVERLAY: GlassOptics = {
  dark: { tintColor: "#131209" },
};

/**
 * The library draws its focus ring in its own blue; ours is the amber accent everywhere.
 * `!` because the library's class sits in the same layer with the same specificity.
 */
export const FOCUS_RING = "focus-visible:outline-accent!";
