// @vitest-environment happy-dom
import { cleanup, render } from "@testing-library/react";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { Reveal } from "./reveal";
import { StatFigure } from "./stat-figure";
import { StillObserver } from "./test-support/page-checks";

beforeAll(() => {
  vi.stubGlobal("IntersectionObserver", StillObserver);
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduce"),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }));
});

afterAll(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("shows revealed content as it is, without fading it in", () => {
  const { container } = render(
    <Reveal className="block">
      <p>Hello</p>
    </Reveal>,
  );
  expect(container.firstElementChild?.getAttribute("style")).toBeNull();
});

it("shows the final figure straight away", () => {
  const { container } = render(<StatFigure value={320} unit="kbps" />);
  expect(container.querySelector("[aria-hidden]")?.textContent).toBe("320 kbps");
});
