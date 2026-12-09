"use client";

import { useEffect, useState } from "react";
import { NAV_LINKS } from "./nav-links";

/** The landing sections the nav links to: "how", "transitions", "faq". */
const SECTION_IDS = NAV_LINKS.flatMap((link) => {
  const hash = link.href.split("#")[1];
  return hash === undefined ? [] : [hash];
});

/**
 * The landing section in the middle of the screen, for the nav to mark. Only on the page that
 * has the sections (`enabled`); null elsewhere and before any of them reaches the middle.
 */
export function useCurrentSection(enabled: boolean): string | null {
  const [current, setCurrent] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return undefined;
    const sections = SECTION_IDS.map((id) => document.getElementById(id)).filter(
      (section): section is HTMLElement => section !== null,
    );
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((entry) => entry.isIntersecting);
        if (visible !== undefined) setCurrent(visible.target.id);
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    for (const section of sections) observer.observe(section);
    return () => {
      observer.disconnect();
      setCurrent(null);
    };
  }, [enabled]);
  return current;
}
