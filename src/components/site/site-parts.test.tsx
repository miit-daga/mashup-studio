// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Backdrop } from "./backdrop";
import { BackHome, Code, CodeBlock, DocHeading, DocLink, DocPage, DocText } from "./doc-page";
import { JsonLd } from "./json-ld";
import { isCurrent } from "./nav-links";
import { SiteShell } from "./site-shell";
import { SkipLink } from "./skip-link";

vi.mock("next/navigation", () => ({ usePathname: () => "/privacy/" }));

afterEach(cleanup);

/** Where the backdrop's bands of sound cross the page, strings and bars in turn. */
const BAND_TOPS = [-150, 520, 1150, 1900, 2600, 3350, 4050, 4800, 5500, 6250, 6950, 7700];

/** The `d` of every path in the backdrop's `band`-th band. */
function bandPaths(band: number): string[] {
  const { container } = render(<Backdrop />);
  const svg = container.querySelectorAll("svg")[band];
  return [...(svg?.querySelectorAll("path") ?? [])].map((path) => path.getAttribute("d") ?? "");
}

describe("skip link", () => {
  it("jumps to the page's main landmark", () => {
    render(<SkipLink />);
    expect(screen.getByRole("link", { name: "Skip to content" }).getAttribute("href")).toBe(
      "#main",
    );
  });
});

describe("backdrop", () => {
  it("is decoration only: hidden from assistive tech and never takes a press", () => {
    const { container } = render(<Backdrop />);
    const layer = container.firstElementChild;
    expect(layer?.getAttribute("aria-hidden")).toBe("true");
    expect(layer?.className).toContain("pointer-events-none");
  });

  it("scrolls with the page instead of being pinned to the window", () => {
    const { container } = render(<Backdrop />);
    const layer = container.firstElementChild;
    expect(layer?.className).toContain("absolute");
    expect(layer?.className).not.toContain("fixed");
  });

  it("draws one band of sound for every place down the page, strings and bars in turn", () => {
    const { container } = render(<Backdrop />);
    const bands = [...container.querySelectorAll("svg")];
    expect(bands.map((band) => band.style.top)).toEqual(BAND_TOPS.map((top) => `${String(top)}px`));
    expect(bands[0]?.querySelectorAll("path")).toHaveLength(7);
    expect(bands[1]?.querySelectorAll("path")).toHaveLength(1);
  });

  // The first band is a string: amplitude 70, period 760, its first line shifted 120 px.
  it("draws each wave as half-period curves across the full width, from before the left edge", () => {
    const [wave = ""] = bandPaths(0);
    expect(wave.startsWith("M-120 220q190 -70 380 0t380 0t380 0")).toBe(true);
    expect(wave.split(/[qt]/)).toHaveLength(1 + Math.ceil((1600 + 120) / 380));
  });

  it("draws each line of a string a little further along than the one before", () => {
    const lines = bandPaths(0);
    // Line 3 of 7 starts 3 * 760 / 21 px further along.
    expect(lines[3]?.startsWith("M-229 220q190 -70 380 0")).toBe(true);
  });

  // The second band is bars: 150 px tall, seed 1.3.
  it("draws a bar every 9 px, each centred on the band and at least 6 px tall", () => {
    const [path = ""] = bandPaths(1);
    const bars = (path.match(/M\d+ \d+v\d+/g) ?? []).map((bar) =>
      bar.slice(1).split(/[ v]/).map(Number),
    );
    const lengths = bars.map(([, , length = 0]) => length);
    expect(bars).toHaveLength(Math.ceil((1600 - 5) / 9));
    expect(new Set(bars.map(([, top = 0, length = 0]) => Math.round(top + length / 2)))).toEqual(
      new Set([220]),
    );
    expect(Math.min(...lengths)).toBeGreaterThanOrEqual(6);
    expect(Math.max(...lengths)).toBeLessThanOrEqual(150);
  });
});

describe("structured data", () => {
  it("escapes < so a value cannot end the script element", () => {
    const { container } = render(<JsonLd blocks={[{ name: "</script><b>" }]} />);
    expect(container.querySelector("script")?.innerHTML).toBe(
      '{"name":"\\u003c/script>\\u003cb>"}',
    );
  });

  it("renders one JSON-LD script per block", () => {
    const { container } = render(<JsonLd blocks={[{ a: 1 }, { b: 2 }]} />);
    const scripts = [...container.querySelectorAll('script[type="application/ld+json"]')];
    expect(scripts.map((script) => script.textContent)).toEqual(['{"a":1}', '{"b":2}']);
  });
});

describe("nav links", () => {
  it.each([
    ["/tools/", "/tools/key-finder/", true],
    ["/tools/", "/", false],
    ["/#faq", "/", false],
  ])("%s is current on %s: %s", (href, pathname, expected) => {
    expect(isCurrent({ href, label: "x" }, pathname)).toBe(expected);
  });
});

describe("reading page parts", () => {
  it("lay out a titled page with its main landmark", () => {
    render(
      <DocPage title="Terms">
        <DocHeading>Your medleys</DocHeading>
        <DocText>Muted text</DocText>
        <DocText plain>Plain text</DocText>
        <BackHome />
      </DocPage>,
    );
    expect(screen.getByRole("main").id).toBe("main");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Terms");
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Your medleys");
    expect(screen.getByText("Muted text").className).toContain("text-muted");
    expect(screen.getByText("Plain text").className).not.toContain("text-muted");
    expect(screen.getByRole("link", { name: "Back to the home page" }).getAttribute("href")).toBe(
      "/",
    );
  });

  it("link inside the site and out of it", () => {
    render(
      <p>
        <DocLink href="/studio/">studio</DocLink>
        <DocLink href="https://deno.com/">Deno</DocLink>
      </p>,
    );
    expect(screen.getByRole("link", { name: "studio" }).getAttribute("href")).toBe("/studio/");
    expect(screen.getByRole("link", { name: "Deno" }).getAttribute("href")).toBe(
      "https://deno.com/",
    );
  });

  it("show commands in a named, focusable region that scrolls sideways", () => {
    render(
      <>
        <CodeBlock label="Start command">mashup-helper</CodeBlock>
        <Code>uv</Code>
      </>,
    );
    const region = screen.getByRole("region", { name: "Start command" });
    expect(region.tabIndex).toBe(0);
    expect(region.textContent).toBe("mashup-helper");
    expect(screen.getByText("uv").tagName).toBe("CODE");
  });
});

describe("site shell", () => {
  it("puts the nav above the page and the footer below it", () => {
    render(
      <SiteShell>
        <main id="main">Page</main>
      </SiteShell>,
    );
    const landmarks = [...document.querySelectorAll("header, main, footer")].map(
      (el) => el.tagName,
    );
    expect(landmarks).toEqual(["HEADER", "MAIN", "FOOTER"]);
  });
});
