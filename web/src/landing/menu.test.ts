// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { find } from "../ui/dom";
import { loadPage, manualFrames } from "../ui/test-support/page";
import { bindMenu, markCurrentSection } from "./menu";

const menu = (): HTMLElement => find(document, "#menu", HTMLElement);
const toggle = (): HTMLButtonElement => find(document, ".menu-toggle", HTMLButtonElement);
const press = (key: string): void => {
  document.dispatchEvent(new KeyboardEvent("keydown", { key }));
};

describe("bindMenu", () => {
  let frames: ReturnType<typeof manualFrames>;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    loadPage("static/index.html");
    frames = manualFrames();
    bindMenu();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("opens the menu, fades it in and focuses its first link", () => {
    toggle().click();
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    expect(toggle().getAttribute("aria-label")).toBe("Close menu");
    expect(document.body.classList.contains("menu-open")).toBe(true);
    expect(document.documentElement.style.overflow).toBe("hidden");
    expect(menu().hidden).toBe(false);
    expect(menu().classList.contains("open")).toBe(false);
    frames.run();
    expect(menu().classList.contains("open")).toBe(true);
    expect(document.activeElement?.getAttribute("href")).toBe("#how");
  });

  it("closes the menu and hides it once the fade is over", () => {
    toggle().click();
    frames.run();
    toggle().click();
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(toggle().getAttribute("aria-label")).toBe("Open menu");
    expect(document.body.classList.contains("menu-open")).toBe(false);
    expect(document.documentElement.style.overflow).toBe("");
    expect(menu().classList.contains("open")).toBe(false);
    vi.advanceTimersByTime(199);
    expect(menu().hidden).toBe(false);
    vi.advanceTimersByTime(1);
    expect(menu().hidden).toBe(true);
  });

  it("stays visible when it is opened again during the fade out", () => {
    toggle().click();
    frames.run();
    toggle().click();
    toggle().click();
    frames.run();
    vi.advanceTimersByTime(200);
    expect(menu().hidden).toBe(false);
  });

  it("closes on Escape and gives focus back to the button", () => {
    toggle().click();
    press("Escape");
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(toggle());
  });

  it("ignores Escape while the menu is closed", () => {
    const focus = vi.spyOn(toggle(), "focus");
    press("Escape");
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(focus).not.toHaveBeenCalled();
  });

  it("ignores other keys", () => {
    toggle().click();
    press("Enter");
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
  });

  it("closes after a link in it is chosen", () => {
    toggle().click();
    find(menu(), "a[href='#faq']", HTMLAnchorElement).click();
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
  });

  it("stays open for a click between its links", () => {
    toggle().click();
    find(menu(), "ul", HTMLElement).click();
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
  });
});

describe("markCurrentSection", () => {
  interface Entry {
    readonly isIntersecting: boolean;
    readonly target: Element;
  }
  let report: ((entries: Entry[]) => void) | undefined;
  const observed: Element[] = [];

  beforeEach(() => {
    loadPage("static/index.html");
    observed.length = 0;
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor(callback: (entries: Entry[]) => void) {
          report = callback;
        }
        observe(target: Element): void {
          observed.push(target);
        }
      },
    );
    markCurrentSection(["how", "faq", "nowhere"]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const current = (): (string | null)[] =>
    [...document.querySelectorAll(".nav-links a[aria-current]")].map((a) => a.getAttribute("href"));
  const section = (id: string): Element => find(document, `#${id}`, HTMLElement);

  it("watches the sections that exist", () => {
    expect(observed.map((node) => node.id)).toEqual(["how", "faq"]);
  });

  it("marks the link of the section in view", () => {
    report?.([{ isIntersecting: true, target: section("how") }]);
    expect(current()).toEqual(["#how"]);
    report?.([
      { isIntersecting: false, target: section("how") },
      { isIntersecting: true, target: section("faq") },
    ]);
    expect(current()).toEqual(["#faq"]);
  });

  it("keeps the mark while no section enters", () => {
    report?.([{ isIntersecting: true, target: section("how") }]);
    report?.([{ isIntersecting: false, target: section("faq") }]);
    expect(current()).toEqual(["#how"]);
  });
});
