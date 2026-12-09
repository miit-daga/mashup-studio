"use client";

import { useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { BlurFade } from "@/components/magicui/blur-fade";

/**
 * A section's content fades up out of a light blur the first time it scrolls into view. Visitors
 * who asked for reduced motion get the content as it is, with no movement and no blur.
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
  const reduced = useReducedMotion() === true;
  if (reduced) return <div className={className}>{children}</div>;
  return (
    <BlurFade
      inView
      direction="up"
      offset={12}
      blur="4px"
      duration={0.3}
      delay={delay}
      className={className}
    >
      {children}
    </BlurFade>
  );
}
