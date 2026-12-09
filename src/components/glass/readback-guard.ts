/**
 * Liquid Glass pictures what lies behind each glass by drawing the page into a canvas and
 * reading it back. Privacy modes such as Brave's strict fingerprinting answer those reads with
 * noise or blanks, and the glass would then paint grey and white slabs over the page. A quick
 * test read with known colours finds out; if it comes back wrong, WebGL2 is reported as missing,
 * which is the library's own "no WebGL2: keep the CSS look" path (frosted fill, hairline, shadow).
 * Brave's default protection only nudges values by a step or two, which the tolerance allows.
 */

/** How far a read-back channel may drift from what was drawn and still count as true. */
const TOLERANCE = 8;
const SAMPLES: readonly (readonly [number, number, number])[] = [
  [200, 100, 50],
  [20, 180, 90],
  [60, 60, 220],
  [250, 250, 250],
];

/** The parts of a canvas the check uses; a real `<canvas>` has them all. */
export interface ReadbackCanvas {
  width: number;
  height: number;
  getContext(
    contextId: "2d",
    options: CanvasRenderingContext2DSettings,
  ): {
    fillStyle: CanvasRenderingContext2D["fillStyle"];
    fillRect(x: number, y: number, width: number, height: number): void;
    getImageData(x: number, y: number, width: number, height: number): { data: ArrayLike<number> };
  } | null;
}

/** Draws known colours and checks they read back (nearly) unchanged. */
export function canvasReadsAreTrue(canvas: ReadbackCanvas): boolean {
  canvas.width = SAMPLES.length;
  canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (context === null) return false;
  for (const [index, [red, green, blue]] of SAMPLES.entries()) {
    context.fillStyle = `rgb(${String(red)} ${String(green)} ${String(blue)})`;
    context.fillRect(index, 0, 1, 1);
  }
  const data = context.getImageData(0, 0, SAMPLES.length, 1).data;
  return SAMPLES.every((colour, index) =>
    colour.every(
      (value, channel) => Math.abs((data[index * 4 + channel] ?? -999) - value) <= TOLERANCE,
    ),
  );
}

type ContextOptions = CanvasRenderingContext2DSettings | WebGLContextAttributes;

/** A canvas's `getContext`, seen as a function that is always called with a canvas as `this`. */
export interface ContextSource {
  readonly getContext: (
    this: HTMLCanvasElement,
    contextId: string,
    options?: ContextOptions,
  ) => RenderingContext | null;
}

/** Makes `getContext("webgl2")` answer null on every canvas; other contexts are untouched. */
export function hideWebGl2(prototype: ContextSource): void {
  const original = prototype.getContext;
  function getContext(
    this: HTMLCanvasElement,
    contextId: string,
    options?: ContextOptions,
  ): RenderingContext | null {
    return contextId === "webgl2" ? null : original.call(this, contextId, options);
  }
  Object.defineProperty(prototype, "getContext", { value: getContext, configurable: true });
}

let checked = false;

/** Runs once in the browser, before the first glass asks for WebGL2. */
export function guardGlassReadback(): void {
  if (checked || typeof document === "undefined") return;
  checked = true;
  if (!canvasReadsAreTrue(document.createElement("canvas")))
    hideWebGl2(HTMLCanvasElement.prototype);
}
