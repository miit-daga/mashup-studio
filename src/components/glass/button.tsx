import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { GlassButton, type GlassButtonSize } from "@/components/liquid-glass/glass-button";
import { FOCUS_RING } from "./look";

/** `primary`: the one main action of a view, cream glass. `glass`: everything else, clear glass. */
export type ButtonVariant = "primary" | "glass";
/** `md`: 48 px, page actions. `sm`: 40 px, toolbars and the nav. */
export type ButtonSize = "sm" | "md";

const SIZE: Record<ButtonSize, GlassButtonSize> = { sm: "md", md: "lg" };
const LOOK: Record<ButtonVariant, string> = {
  primary: "bg-fg text-ground font-semibold",
  glass: "font-semibold",
};

interface Look {
  readonly variant?: ButtonVariant | undefined;
  readonly size?: ButtonSize | undefined;
  readonly className?: string | undefined;
}

function glassProps({ variant = "glass", size = "md", className = "" }: Look) {
  return {
    material: variant === "primary" ? ("tinted" as const) : ("clear" as const),
    size: SIZE[size],
    // A dragged link must stay a link: no gel pull on the site's buttons.
    pull: false,
    className: `${LOOK[variant]} ${FOCUS_RING} ${className}`,
  };
}

export type ButtonProps = Look &
  Omit<ComponentProps<typeof GlassButton>, "material" | "size" | "pull" | "asChild" | "className">;

/**
 * A glass button for actions. Return a Promise from `onClick` and it stays pending (no second
 * press, announced to screen readers) until it settles.
 */
export function Button({ variant, size, className, ...rest }: Readonly<ButtonProps>) {
  return <GlassButton {...rest} {...glassProps({ variant, size, className })} />;
}

export interface ButtonLinkProps extends Look {
  readonly href: string;
  readonly children: ReactNode;
}

/** A link that looks like a button (Open the studio). Internal routes go through next/link. */
export function ButtonLink({ href, children, ...look }: Readonly<ButtonLinkProps>) {
  return (
    <GlassButton asChild {...glassProps(look)}>
      <Link href={href}>{children}</Link>
    </GlassButton>
  );
}
