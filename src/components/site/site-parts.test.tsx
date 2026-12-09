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
    expect(container.querySelectorAll("path")).toHaveLength(4);
  });

  it("draws each wave as half-period curves across the full width", () => {
    const { container } = render(<Backdrop />);
    const first = container.querySelector("path")?.getAttribute("d") ?? "";
    expect(first.startsWith("M0 120 Q65 94 130 120 Q195 146 260 120")).toBe(true);
    expect(first.split("Q")).toHaveLength(1 + Math.ceil(1600 / 130));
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
