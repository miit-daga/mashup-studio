import { CONTAINER } from "./container";

/** The example's music credits, under the pinned panel so they never crowd it on a phone. */
export function Credits() {
  return (
    <div className={`${CONTAINER} pt-4 pb-12`}>
      <p className="max-w-[72ch] text-caption-2 text-muted">
        Music: “Funkorama”, “Local Forecast – Elevator”, “Monkeys Spinning Monkeys” and “Hustle” by
        Kevin MacLeod (
        <a href="https://incompetech.com" className="prose-link">
          incompetech.com
        </a>
        ), licensed under{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/" className="prose-link">
          CC BY 4.0
        </a>
        .
      </p>
    </div>
  );
}
