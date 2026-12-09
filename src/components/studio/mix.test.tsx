// @vitest-environment happy-dom
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { reportError } from "@/boundary/log";
import {
  choose,
  heldRender,
  inCard,
  openPlanned,
  openStudio,
  part,
  rect,
  rendered,
  settle,
  storedSong,
} from "./test-support/studio-page";

vi.mock("@/boundary/decode");
vi.mock("@/boundary/helper");
vi.mock("@/boundary/log");
vi.mock("@/boundary/store");

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

const renderButton = (): HTMLButtonElement =>
  screen.getByRole<HTMLButtonElement>("button", { name: /^Render (mix|again)$/ });

async function renderMix(): Promise<void> {
  fireEvent.click(renderButton());
  await settle();
}

function editStart(index: number, value: string): void {
  fireEvent.input(inCard(index).getByRole("textbox", { name: "Start" }), { target: { value } });
}

describe("Planning", () => {
  it("plans once, a moment after the last edit", async () => {
    const { engine } = await openPlanned();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    engine.plan.mockClear();
    editStart(0, "0:05");
    await vi.advanceTimersByTimeAsync(200);
    editStart(0, "0:06");
    await vi.advanceTimersByTimeAsync(249);
    expect(engine.plan).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(engine.plan).toHaveBeenCalledTimes(1);
    expect(engine.plan.mock.calls[0]?.[0].songs[0]?.start).toBe(6);
  });

  it("shows the planned mix and offers a render", async () => {
    await openPlanned();
    await waitFor(() => {
      expect(document.querySelectorAll("[data-overview-song]")).toHaveLength(2);
    });
    expect(renderButton().disabled).toBe(false);
    expect(part("[data-mix-state]").textContent).toBe("Not rendered yet");
    expect(inCard(0).getByText("Section").nextElementSibling?.textContent).toMatch(/–/);
  });

  it.each([
    ["a song has no audio", [storedSong("A"), {}], "Song 2 has no audio yet."],
    [
      "a time is not a time",
      [{ ...storedSong("A"), end: "later" }],
      "Song 1 needs a start and an end time.",
    ],
  ])("says what is missing when %s", async (_label, rows, problem) => {
    const { engine } = openStudio(rows);
    await waitFor(() => {
      expect(screen.getAllByText(problem)).toHaveLength(2);
    });
    expect(engine.plan).not.toHaveBeenCalled();
    expect(renderButton().disabled).toBe(true);
  });

  it.each([
    [new Error("Song 1 is too short to keep."), "Song 1 is too short to keep."],
    ["odd", "Could not plan the mix."],
  ])("shows why the engine could not plan (%s)", async (error, message) => {
    const { engine } = openStudio([storedSong("A")]);
    engine.plan.mockRejectedValue(error);
    await waitFor(() => {
      expect(screen.getAllByText(message)).toHaveLength(2);
    });
    expect(renderButton().disabled).toBe(true);
  });
});

describe("Settings", () => {
  it("saves a changed setting and plans with it", async () => {
    const { studio, engine } = await openPlanned();
    engine.plan.mockClear();
    await choose("Snap cuts to", "Beats");
    expect(studio.saved.settings.snap).toBe("beat");
    await waitFor(() => {
      expect(engine.plan.mock.calls[0]?.[0].settings.snap).toBe("beat");
    });
  });

  it.each([
    ["Fade in", "2 bars", { introBars: 2 }],
    ["Ending", "Echo out", { outro: "echo" }],
    ["Length", "8 bars", { outroBars: 8 }],
    ["Loudness", "-9 LUFS, club", { loudness: -9 }],
  ])("saves %s", async (label, option, expected) => {
    const { studio } = openStudio([{}]);
    await choose(label, option, part("#settings-title").parentElement ?? undefined);
    expect(studio.saved.settings).toMatchObject(expected);
  });

  it("turns on tempo matching, then its target and limit", async () => {
    const { studio } = openStudio([{}]);
    const target = screen.getByRole<HTMLInputElement>("spinbutton", {
      name: "Target tempo (BPM)",
    });
    expect(target.disabled).toBe(true);
    fireEvent.click(screen.getByRole("switch", { name: "Match tempos" }));
    expect(studio.saved.settings.tempoMatch).toBe(true);
    const enabled = screen.getByRole<HTMLInputElement>("spinbutton", {
      name: "Target tempo (BPM)",
    });
    fireEvent.input(enabled, { target: { value: "124" } });
    fireEvent.keyDown(enabled, { key: "Enter" });
    expect(studio.saved.settings.targetBpm).toBe(124);
    await choose("Max tempo change", "12%");
    expect(studio.saved.settings.maxStretch).toBeCloseTo(0.12);
  });

  it("forgets the target tempo when matching is turned off", () => {
    const { studio } = openStudio([{}]);
    fireEvent.click(screen.getByRole("switch", { name: "Match tempos" }));
    const target = screen.getByRole("spinbutton", { name: "Target tempo (BPM)" });
    fireEvent.input(target, { target: { value: "128" } });
    fireEvent.blur(target);
    fireEvent.click(screen.getByRole("switch", { name: "Match tempos" }));
    expect(studio.saved.settings).toMatchObject({ tempoMatch: false, targetBpm: null });
  });
});

describe("Rendering", () => {
  it("shows progress, then offers the downloads", async () => {
    const { engine } = await openPlanned();
    const held = heldRender(engine);
    await renderMix();
    expect(engine.render).toHaveBeenCalledWith(expect.anything(), null, expect.any(Function));
    expect(part("[data-mix-state]").textContent).toBe("Starting… 0%");
    act(() => {
      held.progress(0.5, "Mixing");
    });
    expect(part("[data-mix-state]").textContent).toBe("Mixing… 50%");
    expect(renderButton().disabled).toBe(true);
    held.finish();
    await settle();
    expect(part("[data-mix-state]").textContent).toBe("");
    expect(screen.getByRole("link", { name: "Download MP3" }).getAttribute("href")).toMatch(
      /^blob:/,
    );
    expect(screen.getByRole("link", { name: "Download WAV" }).getAttribute("download")).toBe(
      "medley.wav",
    );
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Play mix" }).disabled).toBe(
      false,
    );
    expect(screen.getByText("The mix is rendered and ready to play.")).toBeTruthy();
  });

  it.each([
    [new Error("Out of memory"), "Out of memory"],
    ["odd", "Render failed."],
  ])("shows a failed render (%s)", async (error, message) => {
    const { engine } = await openPlanned();
    engine.render.mockRejectedValueOnce(error);
    await renderMix();
    expect(part("[data-mix-state]").textContent).toBe(message);
    expect(part("[data-mix-state]").className).toMatch(/text-danger/);
    expect(reportError).toHaveBeenCalledWith("render", error);
    expect(renderButton().disabled).toBe(false);
  });

  it("does not render while a song is missing", async () => {
    const { engine, controller } = openStudio([storedSong("A"), {}]);
    await controller.output.render();
    expect(engine.render).not.toHaveBeenCalled();
  });
});

describe("After a render", () => {
  it("plays and pauses the mix it rendered", async () => {
    await openPlanned();
    await renderMix();
    fireEvent.click(screen.getByRole("button", { name: "Play mix" }));
    expect(screen.getByRole("button", { name: "Pause mix" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Pause mix" }));
    expect(screen.getByRole("button", { name: "Play mix" })).toBeTruthy();
  });

  it("jumps to the pressed point of the overview", async () => {
    await openPlanned();
    await renderMix();
    const overview = screen.getByRole("slider", { name: "Mix position" });
    vi.spyOn(overview, "getBoundingClientRect").mockReturnValue(rect(100, 800));
    fireEvent.click(overview, { clientX: 500 });
    // Half way along a 30 s render.
    await waitFor(() => {
      expect(part("[data-mix-time]").textContent).toBe("0:15 / 0:30");
    });
    expect(screen.getByRole("button", { name: "Pause mix" })).toBeTruthy();
  });

  it.each([
    ["End", "0:30 / 0:30"],
    ["Home", "0:00 / 0:30"],
    ["ArrowRight", "0:05 / 0:30"],
  ])("moves through the mix with %s", async (key, time) => {
    await openPlanned();
    await renderMix();
    fireEvent.keyDown(screen.getByRole("slider", { name: "Mix position" }), { key });
    await waitFor(() => {
      expect(part("[data-mix-time]").textContent).toBe(time);
    });
  });

  it("does not seek a mix that has not been rendered", async () => {
    await openPlanned();
    expect(screen.queryByRole("slider")).toBeNull();
    fireEvent.click(part("[data-overview]"), { clientX: 500 });
    expect(part("[data-mix-time]").textContent).toMatch(/^0:00 \//);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Play mix" }).disabled).toBe(true);
  });

  it("says when the songs changed since the render", async () => {
    await openPlanned();
    await renderMix();
    editStart(0, "0:06");
    expect(part("[data-mix-state]").textContent).toBe("Changed since the last render");
    expect(screen.getByRole("button", { name: "Render again" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Download MP3" })).toBeNull();
  });

  it("lets go of the previous render's files", async () => {
    const revoke = vi.spyOn(URL, "revokeObjectURL");
    await openPlanned();
    await renderMix();
    const old = ["Download WAV", "Download MP3"].map((name) =>
      screen.getByRole("link", { name }).getAttribute("href"),
    );
    await renderMix();
    expect(revoke).toHaveBeenCalledWith(old[0]);
    expect(revoke).toHaveBeenCalledWith(old[1]);
  });

  it("offers only the WAV when there is no MP3", async () => {
    const { engine } = await openPlanned();
    engine.render.mockImplementationOnce((project) => Promise.resolve(rendered(project, null)));
    await renderMix();
    expect(screen.queryByRole("link", { name: "Download MP3" })).toBeNull();
    expect(screen.getByRole("link", { name: "Download WAV" })).toBeTruthy();
  });
});

describe("Transition preview", () => {
  const preview = (): HTMLButtonElement =>
    screen.getByRole<HTMLButtonElement>("button", { name: "Preview" });

  it("renders and plays the window around the transition", async () => {
    const play = vi.spyOn(HTMLMediaElement.prototype, "play");
    const { engine } = await openPlanned();
    const held = heldRender(engine);
    fireEvent.click(preview());
    await settle();
    expect(engine.render).toHaveBeenCalledWith(expect.anything(), 0);
    expect(preview().disabled).toBe(true);
    held.finish();
    await settle();
    expect(play).toHaveBeenCalledTimes(1);
    expect(preview().disabled).toBe(false);
  });

  it.each([
    [new Error("Song 2 is too short"), "Song 2 is too short"],
    ["odd", "Preview failed."],
  ])("shows a failed preview (%s)", async (error, message) => {
    const { engine } = await openPlanned();
    engine.render.mockRejectedValueOnce(error);
    fireEvent.click(preview());
    expect(await screen.findByText(message)).toBeTruthy();
    expect(preview().disabled).toBe(false);
  });

  it("ignores a second preview while one renders", async () => {
    const { engine, controller } = await openPlanned();
    heldRender(engine);
    fireEvent.click(preview());
    await settle();
    await act(() => controller.output.preview(0));
    expect(engine.render).toHaveBeenCalledTimes(1);
  });
});

describe("Start over", () => {
  it("asks for a second press, then forgets every song and reloads", async () => {
    const { keys, reload } = await openPlanned();
    const { deleteSongFile } = await import("@/boundary/store");
    fireEvent.click(screen.getByRole("button", { name: "Start over" }));
    expect(reload).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Press again to remove all songs" }));
    expect(deleteSongFile).toHaveBeenCalledWith(keys[0]);
    expect(deleteSongFile).toHaveBeenCalledWith(keys[1]);
    expect(localStorage.getItem("mashup-studio-v3")).toBeNull();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("calms down again after four seconds", async () => {
    const { reload } = await openPlanned();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    fireEvent.click(screen.getByRole("button", { name: "Start over" }));
    await act(() => vi.advanceTimersByTimeAsync(4000));
    expect(screen.getByRole("button", { name: "Start over" })).toBeTruthy();
    expect(reload).not.toHaveBeenCalled();
  });
});
