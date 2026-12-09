import Link from "next/link";
import type { ReactNode } from "react";
import { LazyGlassLayer } from "./lazy-layer";
import {
  BUTTON_LOOK,
  BUTTON_TINT,
  type ButtonLook,
  type ButtonSize,
  type ButtonVariant,
} from "./look";

export interface ButtonLinkProps extends ButtonLook {
  readonly href: string;
  readonly children: ReactNode;
  /**
   * Save the target as a file with this name instead of opening it (a rendered MP3 at a
   * `blob:` URL). The link is then a plain `<a download>`, never a page navigation.
   */
  readonly download?: string | undefined;
}

/** GlassButton's sizes and its look before the glass draws, for the same button as a link. */
const LINK_SIZE: Record<ButtonSize, string> = {
  sm: "h-10 gap-2 px-5 text-sm",
  md: "h-12 gap-2 px-6 text-[15px]",
};
const LINK_FALLBACK: Record<ButtonVariant, string> = {
  primary: "",
  glass: "border border-white/15 bg-white/10 backdrop-blur-md",
};
const BASE =
  "relative isolate inline-flex shrink-0 items-center justify-center rounded-full font-semibold whitespace-nowrap no-underline select-none";

/**
 * A link that looks like a button (Open the studio, Download MP3). It is a plain link in the
 * page's HTML with the button's CSS look; its glass loads after the page is interactive, so
 * pages that only link somewhere carry no glass code in their first load. Focus shows the
 * site's amber ring (the global `:focus-visible` style).
 */
export function ButtonLink({
  href,
  children,
  download,
  variant = "glass",
  size = "md",
  className = "",
}: Readonly<ButtonLinkProps>) {
  const look = `${BASE} ${LINK_SIZE[size]} ${LINK_FALLBACK[variant]} ${BUTTON_LOOK[variant]} ${className}`;
  const glass = <LazyGlassLayer material="clear" tint={BUTTON_TINT[variant]} pull={false} />;
  if (download !== undefined) {
    return (
      <a href={href} download={download} data-glass-host="" className={look}>
        {glass}
        {children}
      </a>
    );
  }
  return (
    <Link href={href} data-glass-host="" className={look}>
      {glass}
      {children}
    </Link>
  );
}
