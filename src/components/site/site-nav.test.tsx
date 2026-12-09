// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SiteHeader } from "./site-header";

const path = vi.hoisted(() => ({ current: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => path.current }));

const toggle = () => screen.getByRole("button", { name: /menu/ });
const menu = () => document.getElementById("site-menu");

beforeEach(() => {
  path.current = "/";
});
afterEach(cleanup);

describe("site nav", () => {
  it("lists the landing sections, the tools and the studio as today", () => {
    render(<SiteHeader />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Mashup Studio", "/"],
      ["How it works", "/#how"],
      ["Transitions", "/#transitions"],
      ["Questions", "/#faq"],
      ["Tools", "/tools/"],
    ]);
    expect(screen.getByRole("link", { name: "Open the studio" }).getAttribute("href")).toBe(
      "/studio/",
    );
  });

  it("marks Tools as the current page on any tool page, and no section link", () => {
    path.current = "/tools/bpm-finder/";
    render(<SiteHeader />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    const current = within(nav)
      .getAllByRole("link")
      .filter((link) => link.getAttribute("aria-current") === "page");
    expect(current.map((link) => link.textContent)).toEqual(["Tools"]);
  });

  it("keeps the menu out of the page while it is closed", () => {
    render(<SiteHeader />);
    expect(menu()).toBeNull();
    expect(toggle().getAttribute("aria-expanded")).toBe("false");
    expect(toggle().getAttribute("aria-controls")).toBe("site-menu");
    expect(toggle().getAttribute("aria-label")).toBe("Open menu");
  });

  it("opens the menu with focus on its first link", () => {
    render(<SiteHeader />);
    fireEvent.click(toggle());
    expect(toggle().getAttribute("aria-expanded")).toBe("true");
    expect(toggle().getAttribute("aria-label")).toBe("Close menu");
    const links = within(screen.getByRole("navigation", { name: "Menu" })).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual([
      "How it works",
      "Transitions",
      "Questions",
      "Tools",
    ]);
    expect(document.activeElement).toBe(links[0]);
  });

  it("closes on Escape and gives focus back to the menu button", () => {
    render(<SiteHeader />);
    fireEvent.click(toggle());
    fireEvent.keyDown(document, { key: "Escape" });
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(toggle());
  });

  it("ignores other keys while open", () => {
    render(<SiteHeader />);
    fireEvent.click(toggle());
    fireEvent.keyDown(document, { key: "Tab" });
    expect(menu()).not.toBeNull();
  });

  it("closes when a menu link is chosen", () => {
    render(<SiteHeader />);
    fireEvent.click(toggle());
    const inMenu = within(screen.getByRole("navigation", { name: "Menu" }));
    fireEvent.click(inMenu.getByRole("link", { name: "Questions" }));
    expect(menu()).toBeNull();
  });

  it("closes on a press outside it, not on a press inside it", () => {
    render(
      <>
        <SiteHeader />
        <p>Page text</p>
      </>,
    );
    fireEvent.click(toggle());
    fireEvent.pointerDown(screen.getByRole("navigation", { name: "Menu" }));
    expect(menu()).not.toBeNull();
    fireEvent.pointerDown(screen.getByText("Page text"));
    expect(menu()).toBeNull();
  });

  it("closes again from its button", () => {
    render(<SiteHeader />);
    fireEvent.click(toggle());
    fireEvent.pointerDown(toggle());
    fireEvent.click(toggle());
    expect(menu()).toBeNull();
  });
});
