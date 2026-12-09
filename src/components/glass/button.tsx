import type { ComponentProps } from "react";
import { GlassButton, type GlassButtonSize } from "@/components/liquid-glass/glass-button";
import { BUTTON_LOOK, BUTTON_TINT, type ButtonLook, type ButtonSize, FOCUS_RING } from "./look";

const SIZE: Record<ButtonSize, GlassButtonSize> = { sm: "md", md: "lg" };

export type ButtonProps = ButtonLook &
  Omit<
    ComponentProps<typeof GlassButton>,
    "material" | "size" | "pull" | "asChild" | "className" | "tint"
  >;

/**
 * A glass button for actions. Return a Promise from `onClick` and it stays pending (no second
 * press, announced to screen readers) until it settles.
 */
export function Button({
  variant = "glass",
  size = "md",
  className = "",
  ...rest
}: Readonly<ButtonProps>) {
  return (
    <GlassButton
      {...rest}
      material="clear"
      tint={BUTTON_TINT[variant]}
      size={SIZE[size]}
      // A dragged button stays in place: no gel pull on the site's buttons.
      pull={false}
      className={`font-semibold ${BUTTON_LOOK[variant]} ${FOCUS_RING} ${className}`}
    />
  );
}
