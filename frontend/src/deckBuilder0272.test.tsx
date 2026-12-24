// @vitest-environment jsdom

// Spec 0272 (Phase 13 step 3, Decision 149) -- the Deck Builder's placeholder
// page against a stand-in server: the "Saved" line through a change, a failed
// save and its retry; "changed since"; the greyed button and its waiting
// lines; a refusal's lines under the button; the Update window and its note.
// Read as a player reads the page: its words.

import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DeckBuilderPage from "./DeckBuilderPage";

// Spec 0274 -- the page's search runs in a worker the test browser does not
// have; these checks are about the deck column, so the card list stays loading.
vi.mock("./search/client", () => ({
  SearchClient: class {
    onProgress = null;
    opened = () => new Promise(() => {});
    close() {}
  },
}));
import { changedLine, type WorkingDeck } from "./workingDecks";

const reply = (body: unknown, status = 200) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }),
  );
const settle = () =>
  act(async () => {
    for (let i = 0; i < 10; i++) await Promise.resolve();
  });

const deck = (more: Partial<WorkingDeck> = {}): WorkingDeck => ({
  workingDeckId: "w1",
  displayName: "Red Burn",
  revision: 3,
  lines: [
    {
      quantity: 4,
      cardName: "Lightning Bolt",
      setCode: "M10",
      collectorNumber: "146",
      sideboard: false,
    },
  ],
  origin: null,
  changed: 0,
  waits: [],
  ...more,
});

let shown: WorkingDeck;
let saves: { revision: number; lines: unknown[] }[];
let saveFails: number;
let putAnswer: () => Promise<Response>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  shown = deck();
  saves = [];
  saveFails = 0;
  putAnswer = () =>
    reply({
      deckId: "d9",
      displayName: "Red Burn",
      updated: false,
      recordRestarted: false,
      notes: [],
    });
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => {
      if (url === "/api/working-decks")
        return reply({
          decks: [{ workingDeckId: "w1", displayName: shown.displayName, cards: 4, updatedAt: "" }],
        });
      if (url.endsWith("/lines")) {
        if (saveFails > 0) {
          saveFails--;
          return Promise.reject(new TypeError("offline"));
        }
        const body = JSON.parse(init?.body as string) as { revision: number; lines: unknown[] };
        saves.push(body);
        return reply({ revision: body.revision + 1, changed: shown.changed, waits: shown.waits });
      }
      if (url.endsWith("/put")) return putAnswer();
      return reply(shown);
    }),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

const open = async () => {
  render(
    <MemoryRouter initialEntries={["/deck-builder?deck=w1"]}>
      <DeckBuilderPage />
    </MemoryRouter>,
  );
  await settle();
};
const text = () => document.body.textContent ?? "";

describe("spec 0272: the Saved line", () => {
  it("says Saving... after a change, Saved once the server has the list", async () => {
    await open();
    expect(text()).toContain("Saved");
    fireEvent.click(screen.getAllByText("+")[0]!);
    expect(text()).toContain("Saving...");
    expect(saves).toEqual([]);
    act(() => void vi.advanceTimersByTime(2000));
    await settle();
    expect(saves).toEqual([
      {
        revision: 3,
        lines: [expect.objectContaining({ quantity: 5, cardName: "Lightning Bolt" })],
      },
    ]);
    expect(text()).toContain("Saved");
    expect(text()).not.toContain("Saving...");
  });

  it("says Not saved while the connection is gone, and saves when it is back", async () => {
    saveFails = 2;
    await open();
    fireEvent.click(screen.getAllByText("−")[0]!);
    act(() => void vi.advanceTimersByTime(2000));
    await settle();
    expect(text()).toContain("Not saved: no connection, trying again");
    act(() => void vi.advanceTimersByTime(3000));
    await settle();
    expect(text()).toContain("Not saved: no connection, trying again");
    act(() => void vi.advanceTimersByTime(3000));
    await settle();
    expect(saves).toEqual([{ revision: 3, lines: [expect.objectContaining({ quantity: 3 })] }]);
    expect(text()).toContain("Saved");
    expect(text()).not.toContain("Not saved");
  });
});

describe("spec 0272: changed since, waiting and refusals", () => {
  it("counts the cards changed in words, none when nothing differs", () => {
    expect(changedLine(2)).toBe("2 cards changed since it was put in Deck Depot");
    expect(changedLine(1)).toBe("1 card changed since it was put in Deck Depot");
    expect(changedLine(0)).toBeNull();
  });

  it("greys Put in Deck Depot and names each card waiting for its picture", async () => {
    shown = deck({ waits: ["Ember Courier"] });
    await open();
    expect(screen.getByText("Put in Deck Depot").closest("button")?.disabled).toBe(true);
    expect(text()).toContain("Waits for the picture of Ember Courier");
  });

  it("puts each reason it was refused on its own line under the button", async () => {
    putAnswer = () =>
      reply(
        {
          errorCode: "DECK_NOT_LEGAL",
          detail: "This deck can't be played in Open Format.",
          problems: ["Open Format requires at least 60 cards. This deck has 41."],
          waits: [],
        },
        422,
      );
    await open();
    fireEvent.click(screen.getByText("Put in Deck Depot"));
    await settle();
    expect(text()).toContain("Red Burn was not put in Deck Depot. It stays here, saved.");
    expect(
      screen.getByText("Open Format requires at least 60 cards. This deck has 41."),
    ).toBeTruthy();
  });

  it("a new deck goes straight in and links to Deck Depot", async () => {
    await open();
    fireEvent.click(screen.getByText("Put in Deck Depot"));
    await settle();
    expect(screen.getByText("Open it in Deck Depot").getAttribute("href")).toBe("/decks?deck=d9");
  });
});

describe("spec 0272: the Update window", () => {
  const fromDepot = { deckId: "d1", displayName: "Red Burn", wins: 12, losses: 4 };

  it("shows both choices and the record's note, then says what Update did", async () => {
    shown = deck({ origin: fromDepot, changed: 2 });
    putAnswer = () =>
      reply({
        deckId: "d1",
        displayName: "Red Burn",
        updated: true,
        recordRestarted: true,
        notes: [],
      });
    await open();
    expect(text()).toContain("2 cards changed since it was put in Deck Depot");
    fireEvent.click(screen.getByText("Put in Deck Depot"));
    expect(text()).toContain(
      "Red Burn is already in Deck Depot. 2 cards changed since it was put there.",
    );
    expect(text()).toContain("Update “Red Burn”");
    expect(text()).toContain("Add as a new deck");
    expect(text()).toContain(
      "Updating Red Burn changes the deck itself. Its record (12-4) starts again at 0-0, because it is not the same deck any more. To keep the record, add it as a new deck.",
    );
    fireEvent.click(screen.getByText("Update Red Burn"));
    await settle();
    expect(text()).toContain(
      "Red Burn is updated in Deck Depot. Its record starts again at 0-0. Rooms that have it picked now have the new list.",
    );
  });

  it("says the record stays when only the name changed", async () => {
    shown = deck({ origin: fromDepot, changed: 0 });
    await open();
    fireEvent.click(screen.getByText("Put in Deck Depot"));
    expect(text()).toContain(
      "Only its name or icon changed, so updating Red Burn keeps its record (12-4).",
    );
    fireEvent.click(screen.getByText("Cancel"));
    expect(text()).not.toContain("is already in Deck Depot");
  });
});
