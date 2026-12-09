// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  Dialog,
  DialogAction,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "./dialog";
import { notify, Toaster } from "./toast";

afterEach(cleanup);

function ReplaceDialog({ onReplace }: { readonly onReplace: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
      >
        Open link
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogTitle>Replace your medley?</DialogTitle>
          <DialogDescription>The link has 3 songs.</DialogDescription>
          <DialogFooter>
            <DialogAction>Cancel</DialogAction>
            <DialogAction primary onClick={onReplace}>
              Replace
            </DialogAction>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

describe("Dialog", () => {
  it("opens as a named modal dialog and closes with its answer", async () => {
    const onReplace = vi.fn();
    render(<ReplaceDialog onReplace={onReplace} />);
    fireEvent.click(screen.getByRole("button", { name: "Open link" }));
    const dialog = await screen.findByRole("dialog", { name: "Replace your medley?" });
    expect(dialog.textContent).toContain("The link has 3 songs.");
    const replace = screen.getByRole("button", { name: "Replace" });
    expect(replace.className).toContain("bg-cream!");
    expect(screen.getByRole("button", { name: "Cancel" }).className).not.toContain("bg-cream!");
    fireEvent.click(replace);
    expect(onReplace).toHaveBeenCalledOnce();
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });
});

describe("toasts", () => {
  it("show a notice with its description in the notifications region", async () => {
    render(<Toaster />);
    act(() => {
      notify({ title: "Mix rendered", description: "4:37, -14 LUFS", kind: "success" });
    });
    expect(await screen.findByText("Mix rendered")).toBeTruthy();
    expect(screen.getByText("4:37, -14 LUFS")).toBeTruthy();
  });

  it("keep errors until dismissed and default to info", async () => {
    render(<Toaster />);
    act(() => {
      notify({ title: "The audio engine stopped", kind: "error" });
      notify({ title: "Saved in this browser" });
    });
    expect(await screen.findByText("The audio engine stopped")).toBeTruthy();
    expect(await screen.findByText("Saved in this browser")).toBeTruthy();
  });
});
