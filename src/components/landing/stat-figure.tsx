"use client";

import dynamic from "next/dynamic";
import { useReducedMotion } from "@/components/site/use-reduced-motion";

export interface StatFigureProps {
  readonly value: number;
  readonly unit: string;
  readonly decimals?: number;
}

const NBSP = String.fromCharCode(160);

/**
 * Magic UI's Number Ticker, with the animation library behind it, loads after the page is
 * interactive; until then the figure shows its final value.
 */
const NumberTicker = dynamic(
  () => import("@/components/magicui/number-ticker").then((module) => module.NumberTicker),
  { ssr: false },
);

/**
 * A figure that counts up from zero when it first comes into view. Screen readers, the first
 * paint and visitors who asked for reduced motion get the final figure straight away.
 */
export function StatFigure({ value, unit, decimals = 0 }: StatFigureProps) {
  const reduced = useReducedMotion();
  const figure = value.toFixed(decimals);
  const text = `${figure}${unit === "%" ? "" : NBSP}${unit}`;
  return (
    <span className="text-[1.875rem] leading-[1.2] font-semibold tracking-[-0.02em] tabular-nums">
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {reduced ? (
          figure
        ) : (
          <NumberTicker
            value={value}
            decimalPlaces={decimals}
            className="tracking-[-0.02em] text-fg"
          />
        )}
        {unit === "%" ? "" : NBSP}
        {unit}
      </span>
    </span>
  );
}
