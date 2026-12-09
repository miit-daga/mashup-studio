/** The one place the app reports problems it can't show in the page. */
export function reportError(context: string, error: unknown): void {
  console.error(`[mashup] ${context}`, error);
}
