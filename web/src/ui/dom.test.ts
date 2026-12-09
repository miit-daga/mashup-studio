// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cloneTemplate, find, findAll, make, toast } from "./dom";

beforeEach(() => {
  document.body.innerHTML = `
    <p class="a">one</p><span class="a">two</span>
    <template id="tpl-ok"><div class="card">card</div></template>
    <template id="tpl-empty"></template>`;
});

afterEach(() => {
  vi.useRealTimers();
});

describe("find", () => {
  it("returns the element of the asked type", () => {
    expect(find(document, ".a", HTMLParagraphElement).textContent).toBe("one");
  });

  it.each([
    ["missing", ".nothing"],
    ["of another type", "span.a"],
  ])("throws when the element is %s", (_label, selector) => {
    expect(() => find(document, selector, HTMLParagraphElement)).toThrow(
      `Missing element ${selector}`,
    );
  });
});

describe("findAll", () => {
  it("keeps only elements of the asked type", () => {
    expect(findAll(document, ".a", HTMLSpanElement).map((node) => node.textContent)).toEqual([
      "two",
    ]);
  });
});

describe("make", () => {
  it("creates a bare element by default", () => {
    const node = make("div");
    expect(node.className).toBe("");
    expect(node.textContent).toBe("");
  });

  it("sets the class and text when given", () => {
    const node = make("span", "status error", "Failed");
    expect(node.className).toBe("status error");
    expect(node.textContent).toBe("Failed");
  });
});

describe("cloneTemplate", () => {
  it("returns a fresh copy of the template's element each time", () => {
    const first = cloneTemplate("tpl-ok");
    const second = cloneTemplate("tpl-ok");
    expect(first.className).toBe("card");
    expect(first).not.toBe(second);
  });

  it("throws for an empty template", () => {
    expect(() => cloneTemplate("tpl-empty")).toThrow("Empty template tpl-empty");
  });
});

describe("toast", () => {
  it("shows one alert at a time and removes it after six seconds", () => {
    vi.useFakeTimers();
    toast("First");
    toast("Second");
    const shown = [...document.querySelectorAll(".toast")];
    expect(shown.map((node) => node.textContent)).toEqual(["Second"]);
    expect(shown[0]?.getAttribute("role")).toBe("alert");
    vi.advanceTimersByTime(5999);
    expect(document.querySelector(".toast")).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(document.querySelector(".toast")).toBeNull();
  });
});
