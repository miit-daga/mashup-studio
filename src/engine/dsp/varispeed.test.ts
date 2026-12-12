import { describe, expect, it } from "vitest";
import { SR } from "../test-support/signals";
import { varispeed } from "./varispeed";

describe("varispeed", () => {
  it("reads faster or slower with cubic interpolation", () => {
    const ramp = {
      left: Float32Array.from([0, 1, 2, 3, 4, 5, 6, 7]),
      right: new Float32Array(8),
      sampleRate: SR,
    };
    expect([...varispeed(ramp, 2, 3).left]).toEqual([0, 2, 4]);
    expect([...varispeed(ramp, 0.5, 8).left.slice(2, 6)]).toEqual([1, 1.5, 2, 2.5]);
  });
});
