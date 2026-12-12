// @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HomePage, { metadata } from "@/app/page";
import { home } from "@/content/app-pages";
import { faqFromJsonLd, faqOnPage, StillObserver } from "./test-support/page-checks";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
// The example medley loads after a dynamic import, which can outlive a test's stubs and reach
// the network, so the loader itself never answers: the page must read without the data
// (example-stage.test.tsx covers the data).
vi.mock("./medley-data", () => ({ loadMedley: () => new Promise(() => undefined) }));

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", StillObserver);
  vi.stubGlobal("ResizeObserver", StillObserver);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const main = () => within(screen.getByRole("main"));

describe("landing page", () => {
  it("tells the story in the same order as before", () => {
    render(<HomePage />);
    const headings = main()
      .getAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent);
    expect(headings).toEqual([
      "An example medley",
      "Why it sounds finished",
      "How it works",
      "Five ways to change songs",
      "Questions",
      "Make your first medley",
      "Made by Miit Daga",
    ]);
    expect(main().getByRole("heading", { level: 1 }).textContent).toBe(
      "One medley from your songs,cut on the bar",
    );
  });

  it("has a section for every link in the nav", () => {
    render(<HomePage />);
    const ids = ["top", "mix", "benefits", "how", "transitions", "faq"];
    expect(ids.map((id) => document.getElementById(id)?.tagName)).toEqual(ids.map(() => "SECTION"));
  });

  it("opens the studio from the hero and the closing section", () => {
    render(<HomePage />);
    const links = main().getAllByRole("link", { name: "Open the studio" });
    expect(links.map((link) => link.getAttribute("href"))).toEqual(["/studio/", "/studio/"]);
  });

  it("shows the studio screenshot with its description and caption", () => {
    render(<HomePage />);
    expect(main().getByRole("img", { name: /The studio with four example tracks/ })).toBeTruthy();
    expect(main().getByText(/^Example: four freely licensed tracks/)).toBeTruthy();
  });

  it("states each figure in full for screen readers", () => {
    render(<HomePage />);
    const figures = [...document.querySelectorAll("#benefits .sr-only")].map(
      (node) => node.textContent,
    );
    expect(figures).toEqual(
      ["2 ms", "1 s", "0.3 dB", "0%", "320 kbps"].map((text) => text.replace(" ", " ")),
    );
  });

  it("draws five transitions, each with a named diagram", () => {
    render(<HomePage />);
    const diagrams = within(document.getElementById("transitions") ?? document.body).getAllByRole(
      "img",
    );
    expect(diagrams).toHaveLength(5);
    expect(diagrams[0]?.getAttribute("aria-labelledby")).toBe("d1-t d1-d");
  });

  it("asks the same questions as its FAQPage data, word for word", () => {
    render(<HomePage />);
    expect(faqOnPage(document.getElementById("faq") ?? document)).toEqual(
      faqFromJsonLd(home.jsonLd),
    );
  });

  it("links the helper and the tools from the answers", () => {
    render(<HomePage />);
    expect(
      main().getByRole("link", { name: "Set it up with one command" }).getAttribute("href"),
    ).toBe("/helper/");
    expect(main().getByRole("link", { name: "free tools" }).getAttribute("href")).toBe("/tools/");
  });

  it("links to the maker's pages", () => {
    render(<HomePage />);
    const maker = within(screen.getByRole("complementary", { name: "Made by Miit Daga" }));
    expect(maker.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "https://miitdaga.in",
      "https://github.com/miit-daga",
      "https://www.linkedin.com/in/miit-daga/",
    ]);
  });

  it("credits the example's music under the stage", () => {
    render(<HomePage />);
    expect(main().getByRole("link", { name: "CC BY 4.0" }).getAttribute("href")).toBe(
      "https://creativecommons.org/licenses/by/4.0/",
    );
  });

  it("carries the old title, description and structured data", () => {
    render(<HomePage />);
    expect(metadata.title).toEqual({ absolute: home.title });
    expect(metadata.alternates?.canonical).toBe("/");
    const blocks = [...document.querySelectorAll('script[type="application/ld+json"]')];
    expect(blocks.map((block) => block.textContent)).toEqual(
      home.jsonLd.map((block) => JSON.stringify(block)),
    );
  });
});
