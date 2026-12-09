import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pollUntil } from "./poll";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("pollUntil", () => {
  it("returns the first value without waiting", async () => {
    const check = vi.fn(() => Promise.resolve(5));
    await expect(pollUntil(check, { intervalMs: 100, timeoutMs: 1000 })).resolves.toBe(5);
    expect(check).toHaveBeenCalledTimes(1);
  });

  it("checks again after each interval until there is a value", async () => {
    const check = vi
      .fn<() => Promise<string | undefined>>()
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValue("done");
    const result = pollUntil(check, { intervalMs: 100, timeoutMs: 1000 });
    await vi.advanceTimersByTimeAsync(100);
    expect(check).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(100);
    await expect(result).resolves.toBe("done");
    expect(check).toHaveBeenCalledTimes(3);
  });

  it("gives up after the timeout", async () => {
    const check = vi.fn(() => Promise.resolve(undefined));
    const result = expect(pollUntil(check, { intervalMs: 100, timeoutMs: 450 })).rejects.toThrow(
      "Timed out waiting for the download.",
    );
    await vi.advanceTimersByTimeAsync(1000);
    await result;
    // Checks at 0, 100, ..., 500 ms; the one at 500 ms is past the deadline.
    expect(check).toHaveBeenCalledTimes(6);
  });
});
