import Link from "next/link";
import type { ReactNode } from "react";
import type { ButtonSize, ButtonVariant, Look } from "./button";
import { LazyGlassLayer } from "./lazy-layer";

export interface ButtonLinkProps extends Look {
  readonly href: string;
  readonly children: ReactNode;
}

/** GlassButton's sizes and its look before the glass draws, for the same button as a link. */
const LINK_SIZE: Record<ButtonSize, string> = {
  sm: "h-10 gap-2 px-5 text-sm",
  md: "h-12 gap-2 px-6 text-[15px]",
};
const LINK_FALLBACK: Record<ButtonVariant, string> = {
  primary: "bg-fg text-ground",
  glass: "border border-white/15 bg-white/10 text-fg backdrop-blur-md",
};

/**
 * A link that looks like a button (Open the studio). It is a plain link in the page's HTML
 * with the button's CSS look; its glass loads after the page is interactive, so pages that
 * only link somewhere carry no glass code in their first load.
 */
export function ButtonLink({
  href,
  children,
  variant = "glass",
  size = "md",
  className = "",
}: Readonly<ButtonLinkProps>) {
  return (
    <Link
      href={href}
      data-glass-host=""
      className={`relative isolate inline-flex shrink-0 items-center justify-center rounded-full font-semibold whitespace-nowrap no-underline select-none ${LINK_SIZE[size]} ${LINK_FALLBACK[variant]} ${className}`}
    >
      <LazyGlassLayer material={variant === "primary" ? "tinted" : "clear"} pull={false} />
      {children}
    </Link>
  );
}
