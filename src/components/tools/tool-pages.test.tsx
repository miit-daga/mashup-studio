// @vitest-environment happy-dom
import { cleanup, render, screen, within } from "@testing-library/react";
import type { Metadata } from "next";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AudioCutterPage, { metadata as cutterMeta } from "@/app/tools/audio-cutter/page";
import BpmFinderPage, { metadata as bpmMeta } from "@/app/tools/bpm-finder/page";
import JoinSongsPage, { metadata as joinMeta } from "@/app/tools/join-songs/page";
import KeyFinderPage, { metadata as keyMeta } from "@/app/tools/key-finder/page";
import ToolsPage, { metadata as toolsMeta } from "@/app/tools/page";
import { faqFromJsonLd, faqOnPage } from "@/components/landing/test-support/page-checks";
import type { PageData } from "@/content/page-data";
import { audioCutter, bpmFinder, joinSongs, keyFinder, tools } from "@/content/tool-pages";

vi.mock("next/navigation", () => ({ usePathname: () => "/tools/" }));

afterEach(cleanup);

const PAGES: [string, () => ReactElement, Metadata, PageData][] = [
  ["Free audio tools", ToolsPage, toolsMeta, tools],
  ["BPM finder", BpmFinderPage, bpmMeta, bpmFinder],
  ["Key finder", KeyFinderPage, keyMeta, keyFinder],
  ["Audio cutter", AudioCutterPage, cutterMeta, audioCutter],
  ["Join songs", JoinSongsPage, joinMeta, joinSongs],
];

describe.each(PAGES)("%s page", (title, Page, metadata, page) => {
  it("has its title and the old metadata", () => {
    render(<Page />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(title);
    expect(metadata.title).toEqual({ absolute: page.title });
    expect(metadata.description).toBe(page.description);
    expect(metadata.alternates?.canonical).toBe(page.path);
  });

  it("asks the same questions as its FAQPage data, word for word", () => {
    render(<Page />);
    expect(faqOnPage(document)).toEqual(faqFromJsonLd(page.jsonLd));
  });

  it("renders its structured data", () => {
    render(<Page />);
    const blocks = [...document.querySelectorAll('script[type="application/ld+json"]')];
    expect(blocks.map((block) => block.textContent)).toEqual(
      page.jsonLd.map((block) => JSON.stringify(block)),
    );
  });

  it("leads on to the studio", () => {
    render(<Page />);
    const main = within(screen.getByRole("main"));
    expect(main.getByRole("link", { name: "Open the studio" }).getAttribute("href")).toBe(
      "/studio/",
    );
  });
});

describe("tools index", () => {
  it("links each tool", () => {
    render(<ToolsPage />);
    const main = within(screen.getByRole("main"));
    expect(
      main
        .getAllByRole("link")
        .map((link) => link.getAttribute("href"))
        .slice(0, 4),
    ).toEqual([
      "/tools/bpm-finder/",
      "/tools/key-finder/",
      "/tools/audio-cutter/",
      "/tools/join-songs/",
    ]);
  });
});

it.each([
  [BpmFinderPage, "BPM finder"],
  [KeyFinderPage, "Key finder"],
  [AudioCutterPage, "Audio cutter"],
  [JoinSongsPage, "Join songs"],
])("%# puts the tool right under the lead and links back to all tools", (Page, name) => {
  render(<Page />);
  expect(screen.getByRole("region", { name })).toBeTruthy();
  expect(screen.getByRole("link", { name: "All tools" }).getAttribute("href")).toBe("/tools/");
});
