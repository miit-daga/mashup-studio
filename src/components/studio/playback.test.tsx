// @vitest-environment happy-dom
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { inCard, openReady, openStudio, rect, settle } from "./test-support/studio-page";

vi.mock("@/boundary/decode");
vi.mock("@/boundary/helper");
vi.mock("@/boundary/log");
vi.mock("@/boundary/store");

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  vi.restoreAllMocks();
});

describe("Waveform", () => {
  async function openWave(pointerType = "mouse") {
    const opened = await openReady(2);
    const canvas = await waitFor(() => inCard(0).getByRole("img", { name: /^Waveform/ }));
    // 40 s song over 400 px: the handles at 0:04 and 0:20 sit at x = 40 and 200.
    vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(rect(0, 400));
    const capture = vi.fn();
    Object.assign(canvas, { setPointerCapture: capture });
    const pointer = (type: "pointerDown" | "pointerMove" | "pointerUp", clientX: number) => {
      fireEvent[type](canvas, { clientX, pointerId: 1, pointerType });
    };
    return { ...opened, canvas, capture, pointer };
  }

  const field = (name: "Start" | "End"): HTMLInputElement =>
    inCard(0).getByRole<HTMLInputElement>("textbox", { name });

  it("moves the start while its handle is dragged and replans when it is let go", async () => {
    const { studio, engine, pointer, capture } = await openWave();
    await waitFor(() => {
      expect(studio.plan).not.toBeNull();
    });
    engine.plan.mockClear();
    pointer("pointerDown", 40);
    expect(capture).toHaveBeenCalledWith(1);
    pointer("pointerMove", 80);
    expect(field("Start").value).toBe("0:08.0");
    expect(studio.saved.rows[0]?.start).toBe("0:08.0");
    await settle(300);
    expect(engine.plan).not.toHaveBeenCalled();
    pointer("pointerUp", 80);
    await waitFor(() => {
      expect(engine.plan).toHaveBeenCalledTimes(1);
    });
  });

  it("moves the end with its own handle", async () => {
    const { pointer } = await openWave();
    pointer("pointerDown", 200);
    pointer("pointerMove", 300);
    expect(field("End").value).toBe("0:30.0");
  });

  it("keeps a dragged handle inside the song", async () => {
    const { pointer } = await openWave();
    pointer("pointerDown", 200);
    pointer("pointerMove", 900);
    expect(field("End").value).toBe("0:40.0");
  });

  it("gives a fingertip more room to grab a handle than a mouse", async () => {
    const { pointer } = await openWave("touch");
    pointer("pointerDown", 55);
    pointer("pointerMove", 100);
    expect(field("Start").value).toBe("0:10.0");
  });

  it("lets go of a handle when the browser takes the pointer", async () => {
    const { canvas, pointer, studio } = await openWave();
    pointer("pointerDown", 40);
    fireEvent.pointerCancel(canvas, { pointerId: 1 });
    pointer("pointerMove", 120);
    expect(studio.saved.rows[0]?.start).toBe("0:04");
  });

  it("shows a grab cursor near a handle and a pointer elsewhere", async () => {
    const { canvas, pointer } = await openWave();
    pointer("pointerMove", 42);
    expect(canvas.style.cursor).toBe("ew-resize");
    pointer("pointerMove", 120);
    expect(canvas.style.cursor).toBe("pointer");
  });

  it("plays the song from a pressed point away from the handles", async () => {
    const { pointer } = await openWave();
    pointer("pointerDown", 120);
    pointer("pointerUp", 120);
    expect(inCard(0).getByRole("button", { name: "Pause" })).toBeTruthy();
  });
});

describe("Section playback", () => {
  it("plays and pauses a song's section", async () => {
    await openReady(2);
    const play = await waitFor(() => inCard(1).getByRole("button", { name: "Play section" }));
    fireEvent.click(play);
    expect(inCard(1).getByRole("button", { name: "Pause" })).toBeTruthy();
    expect(inCard(0).getByRole("button", { name: "Play section" })).toBeTruthy();
    fireEvent.click(inCard(1).getByRole("button", { name: "Pause" }));
    expect(inCard(1).getByRole("button", { name: "Play section" })).toBeTruthy();
  });

  it("starts at the section's start", async () => {
    await openReady(1);
    const time = vi.spyOn(HTMLMediaElement.prototype, "currentTime", "set");
    fireEvent.click(await waitFor(() => inCard(0).getByRole("button", { name: "Play section" })));
    expect(time).toHaveBeenLastCalledWith(4);
  });

  it("stops at the end of the section", async () => {
    await openReady(1);
    fireEvent.click(await waitFor(() => inCard(0).getByRole("button", { name: "Play section" })));
    vi.spyOn(HTMLMediaElement.prototype, "currentTime", "get").mockReturnValue(25);
    expect(
      await waitFor(() => inCard(0).getByRole("button", { name: "Play section" })),
    ).toBeTruthy();
  });

  it("stops one song when another starts", async () => {
    await openReady(2);
    fireEvent.click(await waitFor(() => inCard(0).getByRole("button", { name: "Play section" })));
    fireEvent.click(inCard(1).getByRole("button", { name: "Play section" }));
    expect(inCard(0).getByRole("button", { name: "Play section" })).toBeTruthy();
    expect(inCard(1).getByRole("button", { name: "Pause" })).toBeTruthy();
  });

  it("lets go when the browser refuses to play", async () => {
    await openReady(1);
    vi.spyOn(HTMLMediaElement.prototype, "play").mockRejectedValue(new Error("Not allowed"));
    fireEvent.click(await waitFor(() => inCard(0).getByRole("button", { name: "Play section" })));
    expect(
      await waitFor(() => inCard(0).getByRole("button", { name: "Play section" })),
    ).toBeTruthy();
  });

  it("has nothing to play for a song without audio", () => {
    const { controller, keys } = openStudio([{}]);
    controller.toggleSection(keys[0] ?? "");
    expect(controller.section.playing).toBeNull();
    expect(screen.queryByRole("button", { name: "Pause" })).toBeNull();
  });
});
