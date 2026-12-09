// @vitest-environment happy-dom
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { decodeAudio } from "@/boundary/decode";
import { makePlan } from "@/engine/plan";
import type { Plan, ProjectInput } from "@/engine/types";
import {
  analysisFixture,
  card,
  choose,
  fakeEngine,
  inCard,
  openReady,
  openStudio,
  storedSong,
  titles,
} from "./test-support/studio-page";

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

const fact = (index: number, term: string): string | null | undefined =>
  inCard(index).getByText(term, { selector: "dt" }).nextElementSibling?.textContent;

/** An engine whose plans are changed by `edit` before the studio sees them. */
function engineWithPlan(edit: (plan: Plan) => Plan) {
  const engine = fakeEngine();
  engine.plan.mockImplementation((project: ProjectInput) =>
    Promise.resolve(
      edit(makePlan(project, new Map(project.songs.map((s) => [s.id, analysisFixture()])))),
    ),
  );
  return engine;
}

describe("Song card", () => {
  it("shows decoding progress while a song loads", async () => {
    vi.mocked(decodeAudio).mockReturnValue(new Promise(() => undefined));
    const { studio, keys } = openStudio([storedSong("A")]);
    vi.mocked(decodeAudio).mockReturnValue(new Promise(() => undefined));
    await waitFor(() => {
      expect(studio.runtimeOf(keys[0] ?? "").status).toBe("loading");
    });
    expect(titles()).toEqual(["Decoding… 0%"]);
    expect(screen.getByText("Loading song 1.")).toBeTruthy();
  });

  it("describes a ready song from its analysis before there is a plan", async () => {
    const engine = fakeEngine();
    engine.plan.mockReturnValue(new Promise(() => undefined));
    await openReady(1, { engine });
    expect(fact(0, "Tempo")).toBe("120.0 BPM");
    expect(fact(0, "Key")).toBe("C major (8B)");
    expect(fact(0, "Section")).toBe("");
    expect(screen.getByText("Song 1 is ready: Song 1.")).toBeTruthy();
  });

  it("describes a planned song from its plan", async () => {
    const { studio } = await openReady(2);
    await waitFor(() => {
      expect(studio.plan).not.toBeNull();
    });
    expect(fact(0, "Section")).toMatch(/^0:\d\d\.\d\d–0:\d\d\.\d\d$/);
    expect(fact(0, "In the mix")).toMatch(/^0:\d\d–0:\d\d$/);
  });

  it("flags a tempo too far from the others and lists the plan's warnings", async () => {
    const warning = "Song 1 is too far from the shared tempo.";
    const engine = engineWithPlan((plan) => ({
      ...plan,
      songs: plan.songs.map((song) => ({ ...song, warnings: [warning] })),
    }));
    await openReady(1, { engine });
    const tempo = await waitFor(() => inCard(0).getByText(warning));
    expect(tempo).toBeTruthy();
    expect(inCard(0).getByText("Tempo", { selector: "dt" }).nextElementSibling?.className).toMatch(
      /text-danger/,
    );
  });

  it("shows the tempo change of a stretched song", async () => {
    const engine = engineWithPlan((plan) => ({
      ...plan,
      songs: plan.songs.map((song) => ({ ...song, matched: true, rate: 1.05, effectiveBpm: 126 })),
    }));
    await openReady(1, { engine });
    await waitFor(() => {
      expect(fact(0, "Tempo")).toBe("120.0 → 126.0 BPM");
    });
  });

  it("warns when the beat grid is unsure", async () => {
    const engine = fakeEngine();
    engine.load.mockResolvedValue(analysisFixture({ beatQuality: 0.3 }));
    await openReady(1, { engine });
    expect(
      await screen.findByText(
        "The beat grid is unsure for this song, so cuts may land off the bar.",
      ),
    ).toBeTruthy();
  });

  it("cannot suggest a part before the song has audio", () => {
    openStudio([{}]);
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Suggest a part" }).disabled).toBe(
      true,
    );
    expect(within(card(0)).queryByRole("img")).toBeNull();
  });
});

describe("Tempo, key and bar start", () => {
  async function openAdjust() {
    const opened = await openReady(1);
    fireEvent.click(await screen.findByText("Tempo, key and bar start"));
    return opened;
  }

  it.each([
    ["Tempo reading", "Half-time", { tempoMult: 0.5 }],
    ["Tempo reading", "As detected", { tempoMult: 1 }],
    ["Tempo reading", "Double-time", { tempoMult: 2 }],
    ["Key shift", "+1 semitone", { pitch: 1 }],
    ["Key shift", "+2 semitones", { pitch: 2 }],
    ["Key shift", "−6 semitones", { pitch: -6 }],
    ["Bar starts on", "Beat 2", { barPhase: 1 }],
  ])("saves %s: %s", async (label, option, expected) => {
    const { studio } = await openAdjust();
    await choose(label, option);
    expect(studio.saved.rows[0]).toMatchObject(expected);
  });

  it("goes back to the analysis's own readings with Auto", async () => {
    const { studio } = await openAdjust();
    await choose("Bar starts on", "Beat 3");
    await choose("Bar starts on", "Auto");
    await choose("Tempo reading", "Double-time");
    await choose("Tempo reading", "Auto");
    expect(studio.saved.rows[0]).toMatchObject({ barPhase: null, tempoMult: null });
  });

  it("keeps a song's own tempo when asked", async () => {
    const { studio } = await openAdjust();
    fireEvent.click(screen.getByRole("switch", { name: "Keep its own tempo" }));
    expect(studio.saved.rows[0]?.keepTempo).toBe(true);
  });

  it("takes a key shift back to none", async () => {
    const { studio } = await openAdjust();
    await choose("Key shift", "+2 semitones");
    await choose("Key shift", "None");
    expect(studio.saved.rows[0]?.pitch).toBe(0);
  });
});

describe("Transition row", () => {
  const group = (): HTMLElement =>
    screen.getByRole("group", { name: "Transition from song 1 to song 2" });

  it("shows the saved transition", () => {
    openStudio([{}, {}], { transitions: [{ type: "echo", bars: 8, riser: true }] });
    expect(within(group()).getByRole("combobox", { name: "Transition" }).textContent).toMatch(
      /Echo out/,
    );
    expect(within(group()).getByRole("combobox", { name: "Length" }).textContent).toMatch(/8 bars/);
    expect(
      within(group()).getByRole("switch", { name: "Riser" }).getAttribute("aria-checked"),
    ).toBe("true");
  });

  it("saves a changed type, length and riser", async () => {
    const { studio } = openStudio([{}, {}]);
    await choose("Transition", "Filter sweep", group());
    await choose("Length", "16 bars", group());
    fireEvent.click(within(group()).getByRole("switch", { name: "Riser" }));
    expect(studio.saved.transitions[0]).toEqual({ type: "filter", bars: 16, riser: true });
  });

  it("says which transition Auto picked once planned", async () => {
    await openReady(2);
    await waitFor(() => {
      expect(within(group()).getByRole("combobox", { name: "Transition" }).textContent).toMatch(
        /^Auto \(/,
      );
    });
  });

  it("says when the keys clash", async () => {
    const engine = engineWithPlan((plan) => ({
      ...plan,
      transitions: plan.transitions.map((t) => ({
        ...t,
        type: "blend" as const,
        keyOk: false,
        keyFrom: "8B",
        keyTo: "3A",
      })),
    }));
    await openReady(2, { engine });
    expect(await screen.findByText("Keys clash (8B and 3A).")).toBeTruthy();
  });
});
