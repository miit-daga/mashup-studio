import type { ComponentProps } from "react";
import { GlassButton, type GlassButtonSize } from "@/components/liquid-glass/glass-button";
import { type ButtonLook, type ButtonSize, type ButtonVariant, FOCUS_RING } from "./look";

export type { ButtonSize, ButtonVariant } from "./look";

const SIZE: Record<ButtonSize, GlassButtonSize> = { sm: "md", md: "lg" };
const LOOK: Record<ButtonVariant, string> = {
  primary: "bg-fg text-ground font-semibold",
  glass: "font-semibold",
};

export type ButtonProps = ButtonLook &
  Omit<ComponentProps<typeof GlassButton>, "material" | "size" | "pull" | "asChild" | "className">;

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
      material={variant === "primary" ? "tinted" : "clear"}
      size={SIZE[size]}
      // A dragged button stays in place: no gel pull on the site's buttons.
      pull={false}
      className={`${LOOK[variant]} ${FOCUS_RING} ${className}`}
    />
  );
}

/** Also importable from here; import it from "./button-link" on pages without action buttons. */
export { ButtonLink, type ButtonLinkProps } from "./button-link";
