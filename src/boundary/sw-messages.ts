/** A page asking the service worker which deploy it came from. Anything else is not ours. */
export function isBuildRequest(data: unknown): boolean {
  return data === "build";
}
