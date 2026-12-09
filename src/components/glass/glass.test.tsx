// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Accordion } from "./accordion";
import { Button } from "./button";
import { ButtonLink } from "./button-link";
import { Select, TextField, Toggle } from "./fields";
import { Surface } from "./surface";

afterEach(cleanup);

describe("Surface", () => {
  it("is a glass host with the card's corners unless it brings its own", () => {
    render(
      <>
        <Surface aria-label="card">Content</Surface>
        <Surface aria-label="pill" className="rounded-pill p-1">
          Pill
        </Surface>
      </>,
    );
    const card = screen.getByLabelText("card");
    expect(card.hasAttribute("data-glass-host")).toBe(true);
    expect(card.className).toContain("rounded-card");
    expect(card.textContent).toBe("Content");
    expect(screen.getByLabelText("pill").className).not.toContain("rounded-card");
  });
});

describe("ButtonLink", () => {
  it("is a real link with the button's look before any glass loads", () => {
    render(
      <ButtonLink href="/studio/" variant="primary" size="sm">
        Open the studio
      </ButtonLink>,
    );
    const link = screen.getByRole("link", { name: "Open the studio" });
    expect(link.getAttribute("href")).toBe("/studio/");
    expect(link.className).toContain("bg-cream");
    expect(link.className).toContain("h-10");
  });

  it("saves a file with a plain download link, never a page navigation", () => {
    render(
      <ButtonLink href="blob:https://mashup.miitdaga.in/1234" download="medley.mp3" size="sm">
        Download MP3
      </ButtonLink>,
    );
    const link = screen.getByRole("link", { name: "Download MP3" });
    expect(link.getAttribute("href")).toBe("blob:https://mashup.miitdaga.in/1234");
    expect(link.getAttribute("download")).toBe("medley.mp3");
    expect(link.hasAttribute("data-glass-host")).toBe(true);
    expect(link.className).toContain("h-10");
  });

  it("navigates without a download attribute by default", () => {
    render(<ButtonLink href="/tools/">Tools</ButtonLink>);
    expect(screen.getByRole("link", { name: "Tools" }).hasAttribute("download")).toBe(false);
  });

  it("defaults to clear glass at 48 px", () => {
    render(<ButtonLink href="/">Home</ButtonLink>);
    const link = screen.getByRole("link", { name: "Home" });
    expect(link.className).toContain("h-12");
    expect(link.className).toContain("backdrop-blur-md");
  });
});

describe("Button", () => {
  it("runs its action, with the amber focus ring", () => {
    const onClick = vi.fn();
    render(
      <Button variant="primary" onClick={onClick}>
        Render mix
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Render mix" });
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
    expect(button.className).toContain("focus-visible:outline-accent!");
    expect(button.className).toContain("bg-cream");
  });

  it("is clear glass by default", () => {
    render(<Button>Preview</Button>);
    expect(screen.getByRole("button", { name: "Preview" }).className).not.toContain("bg-cream");
  });
});

describe("fields", () => {
  it("tie a visible label to the text field", () => {
    render(<TextField id="link" label="YouTube link" />);
    const input = screen.getByLabelText("YouTube link");
    expect(input.id).toBe("link");
  });

  it("name the select by its label", () => {
    render(
      <Select
        label="Snap cuts"
        options={[
          { value: "bar", label: "To the bar" },
          { value: "off", label: "Exact times" },
        ]}
        defaultValue="bar"
      />,
    );
    expect(screen.getByText("Snap cuts")).toBeTruthy();
  });

  it("name the switch by its label", () => {
    render(<Toggle label="Match tempos" />);
    expect(screen.getByRole("switch", { name: "Match tempos" })).toBeTruthy();
  });
});

describe("Accordion", () => {
  it("keeps closed answers in the page and opens one on press", async () => {
    render(
      <Accordion
        items={[
          { value: "add", title: "What can I add?", content: "Any audio file." },
          { value: "install", title: "Do I need to install anything?", content: "Not for files." },
        ]}
      />,
    );
    const trigger = screen.getByRole("button", { name: "What can I add?" });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(trigger);
    await waitFor(() => {
      expect(trigger.getAttribute("aria-expanded")).toBe("true");
    });
    expect(screen.getByText("Any audio file.")).toBeTruthy();
  });
});
