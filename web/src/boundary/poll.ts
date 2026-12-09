const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

export interface PollOptions {
  readonly intervalMs: number;
  readonly timeoutMs: number;
}

/**
 * Call `check` until it returns a value (not undefined), waiting `intervalMs` between calls.
 * The one sanctioned way to wait for a server job.
 */
export async function pollUntil<T>(
  check: () => Promise<T | undefined>,
  options: PollOptions,
): Promise<T> {
  const deadline = Date.now() + options.timeoutMs;
  let result = await check();
  while (result === undefined) {
    if (Date.now() > deadline) throw new Error("Timed out waiting for the download.");
    await sleep(options.intervalMs);
    result = await check();
  }
  return result;
}
