"use client";

import { type ReactNode, useEffect, useRef } from "react";

/**
 * A section's content fades up out of a light blur the first time it scrolls into view
 * (opacity, 12 px and 4 px of blur over 300 ms; the styles are `[data-reveal]` in globals.css).
 * Content already on screen, visitors who asked for reduced motion and browsers without
 * JavaScript get it as it is: only content below the fold is hidden, and only once the page runs.
 */
export function Reveal({
  children,
  className = "",
  delay = 0,
}: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (element === null || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return undefined;
    }
    if (element.getBoundingClientRect().top < innerHeight) return undefined;
    element.style.setProperty("--reveal-delay", `${String(delay)}s`);
    element.dataset["reveal"] = "waiting";
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        element.dataset["reveal"] = "shown";
        observer.disconnect();
      },
      { rootMargin: "0px 0px -50px 0px" },
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [delay]);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
