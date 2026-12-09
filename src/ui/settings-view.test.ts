// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MixSettings } from "../engine/types";
import { find } from "./dom";
import { DEFAULT_SETTINGS } from "./model";
import { bindSettings } from "./settings-view";
import { loadPage } from "./test-support/page";

const input = (id: string): HTMLInputElement => find(document, id, HTMLInputElement);
const select = (id: string): HTMLSelectElement => find(document, id, HTMLSelectElement);

function change(control: HTMLInputElement | HTMLSelectElement, value: string | boolean): void {
  if (typeof value === "boolean" && control instanceof HTMLInputElement) control.checked = value;
  else control.value = String(value);
  control.dispatchEvent(new Event("change"));
}

beforeEach(() => {
  loadPage("legacy/studio/index.html");
});

describe("bindSettings", () => {
  it("shows the given settings", () => {
    bindSettings({ ...DEFAULT_SETTINGS, snap: "phrase", outro: "echo", outroBars: 8 }, vi.fn());
    expect(input("#s-match").checked).toBe(false);
    expect(input("#s-target").disabled).toBe(true);
    expect(select("#s-stretch").disabled).toBe(true);
    expect(select("#s-snap").value).toBe("phrase");
    expect(select("#s-outro").value).toBe("echo");
    expect(select("#s-outro-bars").value).toBe("8");
    expect(select("#s-loud").value).toBe("-14");
  });

  it("turns on tempo matching and its fields", () => {
    const onChange = vi.fn<(next: MixSettings) => void>();
    bindSettings(DEFAULT_SETTINGS, onChange);
    change(input("#s-match"), true);
    expect(onChange).toHaveBeenLastCalledWith({ ...DEFAULT_SETTINGS, tempoMatch: true });
    expect(input("#s-target").disabled).toBe(false);
    expect(select("#s-stretch").disabled).toBe(false);
  });

  it("uses a target tempo only while tempo matching is on", () => {
    const onChange = vi.fn<(next: MixSettings) => void>();
    bindSettings({ ...DEFAULT_SETTINGS, tempoMatch: true }, onChange);
    change(input("#s-target"), "124");
    expect(onChange.mock.lastCall?.[0].targetBpm).toBe(124);
    change(input("#s-match"), false);
    expect(onChange.mock.lastCall?.[0].targetBpm).toBeNull();
    expect(input("#s-target").value).toBe("");
  });

  it.each([
    ["#s-stretch", "0.12", { maxStretch: 0.12 }],
    ["#s-snap", "beat", { snap: "beat" }],
    ["#s-intro", "2", { introBars: 2 }],
    ["#s-outro", "cut", { outro: "cut" }],
    ["#s-outro-bars", "2", { outroBars: 2 }],
    ["#s-loud", "-9", { loudness: -9 }],
  ])("reads %s = %s", (id, value, patch) => {
    const onChange = vi.fn<(next: MixSettings) => void>();
    bindSettings(DEFAULT_SETTINGS, onChange);
    change(select(id), value);
    expect(onChange).toHaveBeenCalledWith({ ...DEFAULT_SETTINGS, ...patch });
  });

  it.each([
    ["#s-snap", "snap", "bar"],
    ["#s-outro", "outro", "fade"],
  ])("falls back to the default for an unknown %s option", (id, key, fallback) => {
    const onChange = vi.fn<(next: MixSettings) => void>();
    bindSettings({ ...DEFAULT_SETTINGS, snap: "beat", outro: "echo" }, onChange);
    const control = select(id);
    control.append(new Option("Odd", "odd"));
    change(control, "odd");
    expect(onChange.mock.lastCall?.[0]).toHaveProperty(key, fallback);
  });

  it("returns a function that shows new settings", () => {
    const show = bindSettings(DEFAULT_SETTINGS, vi.fn());
    show({ ...DEFAULT_SETTINGS, tempoMatch: true, targetBpm: 100, introBars: 4 });
    expect(input("#s-match").checked).toBe(true);
    expect(input("#s-target").value).toBe("100");
    expect(select("#s-intro").value).toBe("4");
  });
});
