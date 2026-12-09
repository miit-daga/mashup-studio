// @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SiteFooter } from "./site-footer";

afterEach(cleanup);

describe("SiteFooter", () => {
  it("links to the studio, the tools and the two reading pages at their new URLs", () => {
    render(<SiteFooter />);
    const nav = screen.getByRole("navigation", { name: "Footer" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Studio", "/studio/"],
      ["Tools", "/tools/"],
      ["Privacy", "/privacy/"],
      ["Terms", "/terms/"],
    ]);
  });

  it("carries the copyright line linking to the author's site", () => {
    render(<SiteFooter />);
    expect(screen.getByText(/All rights reserved\./).textContent).toBe(
      "© 2026 Miit Daga. All rights reserved.",
    );
    expect(screen.getByRole("link", { name: "Miit Daga" }).getAttribute("href")).toBe(
      "https://miitdaga.in",
    );
  });

  it("links the brand home", () => {
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name: "Mashup Studio" }).getAttribute("href")).toBe("/");
  });
});
