export interface NavLink {
  readonly href: string;
  readonly label: string;
}

/** The main navigation, in the order the landing page tells its story. */
export const NAV_LINKS: readonly NavLink[] = [
  { href: "/#how", label: "How it works" },
  { href: "/#transitions", label: "Transitions" },
  { href: "/#faq", label: "Questions" },
  { href: "/tools/", label: "Tools" },
];

/** The footer's links; the copyright line follows them. */
export const FOOTER_LINKS: readonly NavLink[] = [
  { href: "/studio/", label: "Studio" },
  { href: "/tools/", label: "Tools" },
  { href: "/privacy/", label: "Privacy" },
  { href: "/terms/", label: "Terms" },
];

/** A section link ("/#faq") is never "current"; a page link is current on that page and below. */
export function isCurrent(link: NavLink, pathname: string): boolean {
  return !link.href.includes("#") && pathname.startsWith(link.href);
}
