// @vitest-environment happy-dom
import { act, cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SiteHeader } from "./site-header";

const path = vi.hoisted(() => ({ current: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => path.current }));

type Entries = { isIntersecting: boolean; target: Element }[];

/** IntersectionObservers the test drives, by the element each one watches. */
const watched = new Map<Element, (entries: Entries) => void>();

class DrivenObserver {
  constructor(private readonly callback: (entries: Entries) => void) {}
  observe(target: Element): void {
    watched.set(target, this.callback);
  }
  unobserve(): void {
    return undefined;
  }
  disconnect(): void {
    return undefined;
  }
}

/** Puts a section in the middle of the screen, as the browser reports it. */
function show(id: string): void {
  const target = document.getElementById(id);
  if (target === null) throw new Error(`no #${id}`);
  act(() => {
    watched.get(target)?.([
      { isIntersecting: false, target },
      { isIntersecting: true, target },
    ]);
  });
}

const mainLink = (name: string) =>
  within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  watched.clear();
  path.current = "/";
});

describe("current landing section", () => {
  it("marks the section in the middle of the landing page", () => {
    vi.stubGlobal("IntersectionObserver", DrivenObserver);
    render(
      <>
        <SiteHeader />
        <section id="how" />
        <section id="transitions" />
        <section id="faq" />
      </>,
    );
    show("faq");
    expect(mainLink("Questions").getAttribute("aria-current")).toBe("true");
    expect(mainLink("How it works").hasAttribute("aria-current")).toBe(false);
  });

  it("keeps the mark when a section only leaves the middle", () => {
    vi.stubGlobal("IntersectionObserver", DrivenObserver);
    render(
      <>
        <SiteHeader />
        <section id="how" />
      </>,
    );
    show("how");
    act(() => {
      watched.get(document.getElementById("how") ?? document.body)?.([]);
    });
    expect(mainLink("How it works").getAttribute("aria-current")).toBe("true");
  });

  it("watches no section on other pages", () => {
    path.current = "/privacy/";
    vi.stubGlobal("IntersectionObserver", DrivenObserver);
    render(
      <>
        <SiteHeader />
        <section id="how" />
      </>,
    );
    expect([...watched.keys()].map((element) => element.id)).not.toContain("how");
  });
});
