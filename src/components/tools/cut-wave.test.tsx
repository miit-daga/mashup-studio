// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CutWave } from "./cut-wave";
import { toolAnalysis } from "./test-support/fake-engine";

/** A 300 px wide waveform of the 30 s test song: 10 px per second. */
function renderWave() {
  const onMove = vi.fn();
  const onListen = vi.fn();
  render(
    <CutWave analysis={toolAnalysis()} start={10} end={20} onMove={onMove} onListen={onListen} />,
  );
  const canvas = screen.getByRole("img", { name: /Waveform/ });
  vi.spyOn(canvas, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 300, 100));
  canvas.setPointerCapture = vi.fn();
  return { canvas, onMove, onListen };
}

const at = (clientX: number) => ({ clientX, pointerId: 1 });

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("CutWave", () => {
  it("moves the handle it was grabbed by", () => {
    const { canvas, onMove, onListen } = renderWave();
    fireEvent.pointerDown(canvas, at(101));
    fireEvent.pointerMove(canvas, at(150));
    fireEvent.pointerUp(canvas, at(150));
    expect(onMove).toHaveBeenCalledWith("start", 15);
    expect(onListen).not.toHaveBeenCalled();
  });

  it("listens from a tap away from the handles", () => {
    const { canvas, onMove, onListen } = renderWave();
    fireEvent.pointerDown(canvas, at(250));
    fireEvent.pointerUp(canvas, at(250));
    expect(onListen).toHaveBeenCalledWith(25);
    expect(onMove).not.toHaveBeenCalled();
  });

  it("keeps a drag inside the song", () => {
    const { canvas, onMove } = renderWave();
    fireEvent.pointerDown(canvas, at(199));
    fireEvent.pointerMove(canvas, at(900));
    expect(onMove).toHaveBeenLastCalledWith("end", 30);
  });

  it("shows which cursor a hover would get", () => {
    const { canvas } = renderWave();
    fireEvent.pointerMove(canvas, at(100));
    expect(canvas.style.cursor).toBe("ew-resize");
    fireEvent.pointerMove(canvas, at(50));
    expect(canvas.style.cursor).toBe("pointer");
  });

  it("drops a drag the browser cancels", () => {
    const { canvas, onMove, onListen } = renderWave();
    fireEvent.pointerDown(canvas, at(101));
    fireEvent.pointerCancel(canvas, at(101));
    fireEvent.pointerMove(canvas, at(150));
    expect(onMove).not.toHaveBeenCalled();
    expect(onListen).not.toHaveBeenCalled();
  });
});
