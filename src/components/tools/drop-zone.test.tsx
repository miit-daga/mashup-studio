// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DropZone } from "./drop-zone";
import { audioFile } from "./test-support/fake-engine";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const zone = (): HTMLElement => screen.getByTestId("drop-zone");

describe("DropZone", () => {
  it("opens the file picker from its button", () => {
    const click = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(() => undefined);
    render(<DropZone multiple onFiles={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Choose audio files" }));
    expect(click).toHaveBeenCalledOnce();
  });

  it("takes dropped audio and ignores the rest", () => {
    const onFiles = vi.fn<(files: File[]) => void>();
    render(<DropZone multiple onFiles={onFiles} />);
    fireEvent.dragOver(zone());
    expect(zone().className).toContain("outline-dashed");
    fireEvent.drop(zone(), {
      dataTransfer: { files: [audioFile("a.mp3"), audioFile("b.txt", "text/plain")] },
    });
    expect(zone().className).not.toContain("outline-dashed");
    expect(onFiles.mock.calls[0]?.[0].map((file) => file.name)).toEqual(["a.mp3"]);
  });

  it("says nothing when no audio was dropped", () => {
    const onFiles = vi.fn();
    render(<DropZone multiple={false} onFiles={onFiles} />);
    fireEvent.drop(zone(), { dataTransfer: { files: [audioFile("b.txt", "text/plain")] } });
    expect(onFiles).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Choose an audio file" })).toBeTruthy();
  });

  it("clears the highlight when a drag leaves", () => {
    render(<DropZone multiple onFiles={vi.fn()} />);
    fireEvent.dragOver(zone());
    fireEvent.dragLeave(zone());
    expect(zone().className).not.toContain("outline-dashed");
  });
});
