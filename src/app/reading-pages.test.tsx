// @vitest-environment happy-dom
import { cleanup, render, screen } from "@testing-library/react";
import type { ComponentType } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import HelperPage, { metadata as helperMeta } from "./helper/page";
import NotFound, { metadata as notFoundMeta } from "./not-found";
import PrivacyPage, { metadata as privacyMeta } from "./privacy/page";
import TermsPage, { metadata as termsMeta } from "./terms/page";

vi.mock("next/navigation", () => ({ usePathname: () => "/privacy/" }));

afterEach(cleanup);

/** Rendered page text with whitespace collapsed, as a reader sees it. */
function textOf(Page: ComponentType): string {
  render(<Page />);
  return screen.getByRole("main").textContent.replaceAll(/\s+/g, " ");
}

describe.each([
  ["privacy", PrivacyPage, "Privacy", "Nothing about your songs or your mix is sent."],
  ["terms", TermsPage, "Terms", "copying or reusing the code needs written permission."],
  ["helper", HelperPage, "Use YouTube links", "that is how the page reaches the helper."],
] as const)("the %s page", (_name, Page, title, lastWords) => {
  it("keeps its title and full text", () => {
    const text = textOf(Page);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(title);
    expect(text).toContain(lastWords);
    expect(text).not.toMatch(/[—!]/);
  });

  it("sits in the site's chrome", () => {
    render(<Page />);
    expect(screen.getByRole("navigation", { name: "Main" })).toBeTruthy();
    expect(screen.getByRole("navigation", { name: "Footer" })).toBeTruthy();
  });
});

describe("page metadata", () => {
  it.each([
    [privacyMeta, "/privacy/", "Privacy · Mashup Studio"],
    [termsMeta, "/terms/", "Terms · Mashup Studio"],
    [helperMeta, "/helper/", "Use YouTube links · Mashup Studio"],
  ])("canonical %s", (meta, canonical, title) => {
    expect(meta.alternates?.canonical).toBe(canonical);
    expect(meta.title).toEqual({ absolute: title });
  });
});

describe("the helper page", () => {
  it("shows the install command for macOS and Linux and the Windows steps", () => {
    render(<HelperPage />);
    expect(screen.getByRole("region", { name: "Install command" }).textContent).toBe(
      "curl -fsSL https://mashup.miitdaga.in/install.sh | sh",
    );
    expect(screen.getByRole("region", { name: "Windows install commands" }).textContent).toContain(
      "uv tool install --python 3.12 git+https://github.com/miit-daga/mashup-studio",
    );
    expect(screen.getByRole("link", { name: "studio" }).getAttribute("href")).toBe("/studio/");
  });
});

describe("not found", () => {
  it("says so, offers the way home and the studio, and is kept out of search", () => {
    render(<NotFound />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("This page does not exist");
    expect(screen.getByRole("link", { name: "Go to the home page" }).getAttribute("href")).toBe(
      "/",
    );
    expect(
      screen.getAllByRole("link", { name: "Open the studio" }).map((a) => a.getAttribute("href")),
    ).toContain("/studio/");
    expect(notFoundMeta.robots).toEqual({ index: false });
  });
});
