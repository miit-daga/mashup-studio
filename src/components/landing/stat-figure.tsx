"use client";

import { useReducedMotion } from "motion/react";
import { NumberTicker } from "@/components/magicui/number-ticker";

export interface StatFigureProps {
  readonly value: number;
  readonly unit: string;
  readonly decimals?: number;
}

const NBSP = String.fromCharCode(160);

/**
 * A figure that counts up from zero when it first comes into view. Screen readers and visitors
 * who asked for reduced motion get the final figure straight away.
 */
export function StatFigure({ value, unit, decimals = 0 }: StatFigureProps) {
  const reduced = useReducedMotion() === true;
  const text = `${value.toFixed(decimals)}${unit === "%" ? "" : NBSP}${unit}`;
  return (
    <span className="text-[1.875rem] leading-[1.2] font-semibold tracking-[-0.02em] tabular-nums">
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {reduced ? (
          value.toFixed(decimals)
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
