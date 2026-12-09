import type { ReactNode } from "react";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

/**
 * The site's chrome around a page: the glass nav pill on top, the footer below. Every page but
 * the studio uses it (the landing page, the tools, the reading pages, not found). The page
 * brings its own `<main id="main">`, with room at the top for the fixed nav (about 6rem).
 */
export function SiteShell({ children }: { readonly children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      {children}
      <SiteFooter />
    </>
  );
}
