// @vitest-environment jsdom

// The Deck Builder's page against a stand-in server: the "Saved" line through
// a change, a failed save and its retry; "changed since"; the greyed button and
// its waiting lines; a refusal's lines under the button; the Update window and
// its note; and the deck column (its own block at the end). Read as a
// player reads the page: its words.

import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { json, settle } from "../testing/test-page";
import DeckBuilderPage from "./DeckBuilderPage";

// The page's search runs in a worker the test browser does not
// have; these checks are about the deck column, so the card list stays loading.
vi.mock("../search/client", () => ({
  SearchClient: class {
    onProgress = null;
    opened = () => new Promise(() => {});
    close() {}
  },
}));
import { changedLine, type WorkingDeck } from "./workingDecks";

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
let saveRefused: boolean;
let putAnswer: () => Promise<Response>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  shown = deck();
  saves = [];
  saveFails = 0;
  saveRefused = false;
  checked = NOTHING;
  putAnswer = () =>
    json({
      deckId: "d9",
      displayName: "Red Burn",
      updated: false,
    });
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => {
      if (url === "/api/working-decks")
        return json({
          decks: [{ workingDeckId: "w1", displayName: shown.displayName, cards: 4, updatedAt: "" }],
        });
      if (url.endsWith("/lines")) {
        if (saveRefused) return json({ errorCode: "INVALID_REQUEST", detail: "no" }, 400);
        if (saveFails > 0) {
          saveFails--;
          return Promise.reject(new TypeError("offline"));
        }
        const body = JSON.parse(init?.body as string) as { revision: number; lines: unknown[] };
        saves.push(body);
        return json({ revision: body.revision + 1, changed: shown.changed, waits: shown.waits });
      }
      if (url.endsWith("/put")) return putAnswer();
      // The deck column's check.
      if (url.endsWith("/check")) {
        asked.push(JSON.parse(init?.body as string) as { tokens: unknown[] });
        return json(checked);
      }
      if (url.endsWith("/token")) {
        saves.push(JSON.parse(init?.body as string) as { revision: number; lines: unknown[] });
        return json({}, tokenFails ? 500 : 200);
      }
      if (url.startsWith("/api/cards/printings")) return json(tokenPrintings(url));
      return json(shown);
    }),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

/** The deck checks asked for, and the printings a token has. */
let asked: { tokens: unknown[] }[] = [];
let tokenFails = false;
const tokenPrintings = (url: string) => ({
  name: `${new URL(url, "http://x").searchParams.get("name")}`,
  formats: [],
  printings: url.endsWith("&tokens=true")
    ? ["m10", "m13"].map((set, i) => ({
        id: `t-${set}`,
        set,
        setName: set.toUpperCase(),
        number: `${i + 1}`,
        released: "2012-01-01",
        artist: "Someone",
        lang: "en",
        paper: true,
        hasPicture: true,
        backFace: false,
        layout: "token",
      }))
    : [],
});

const NOTHING = { checked: true, reasons: [], cards: [], sideboardLeftOut: false, brought: [] };
let checked: object = NOTHING;

/** A line's buttons show while it is pointed at. */
const point = (name: string) =>
  fireEvent.mouseEnter(screen.getByText(name).closest(".pa-builder-line")!);

const open = async () => {
  render(
    <MemoryRouter initialEntries={["/deck-builder?deck=w1"]}>
      <DeckBuilderPage />
    </MemoryRouter>,
  );
  await settle();
};
const text = () => document.body.textContent ?? "";

describe("the Saved line", () => {
  it("says Saving… after a change, Saved once the server has the list", async () => {
    await open();
    expect(text()).toContain("Saved");
    point("Lightning Bolt");
    fireEvent.click(screen.getByText("One more").closest("button")!);
    expect(text()).toContain("Saving…");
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
    expect(text()).not.toContain("Saving…");
  });

  it("says Not saved while the connection is gone, and saves when it is back", async () => {
    saveFails = 2;
    await open();
    point("Lightning Bolt");
    fireEvent.click(screen.getAllByText("−")[0]!);
    act(() => void vi.advanceTimersByTime(2000));
    await settle();
    expect(text()).toContain("Not saved, trying again");
    act(() => void vi.advanceTimersByTime(3000));
    await settle();
    expect(text()).toContain("Not saved, trying again");
    act(() => void vi.advanceTimersByTime(3000));
    await settle();
    expect(saves).toEqual([{ revision: 3, lines: [expect.objectContaining({ quantity: 3 })] }]);
    expect(text()).toContain("Saved");
    expect(text()).not.toContain("Not saved");
  });

  it("stops and says so when the server refuses the list, instead of retrying for ever", async () => {
    saveRefused = true;
    await open();
    point("Lightning Bolt");
    fireEvent.click(screen.getAllByText("−")[0]!);
    act(() => void vi.advanceTimersByTime(2000));
    await settle();
    expect(text()).toContain("Your last saved version is kept");
    // It must NOT keep retrying: no "trying again", no further attempts.
    const tries = (globalThis.fetch as unknown as { mock: { calls: unknown[] } }).mock.calls.length;
    act(() => void vi.advanceTimersByTime(9000));
    await settle();
    expect(text()).toContain("Your last saved version is kept");
    expect(text()).not.toContain("Saving…");
    expect((globalThis.fetch as unknown as { mock: { calls: unknown[] } }).mock.calls.length).toBe(
      tries,
    );
  });
});

describe("changed since, waiting and refusals", () => {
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
      json(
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
    expect(screen.getByText("Open in Deck Depot").getAttribute("href")).toBe("/decks?deck=d9");
  });
});

describe("the Update window", () => {
  const fromDepot = { deckId: "d1", displayName: "Red Burn", wins: 12, losses: 4 };

  it("comes first when a changed deck is to be tested", async () => {
    shown = deck({ origin: fromDepot, changed: 2 });
    await open();
    fireEvent.click(screen.getByText("Test This Deck"));
    await settle();
    expect(text()).toContain("Red Burn is already in Deck Depot. 2 cards changed");
  });

  it("shows both choices and the record's note, then says what Update did", async () => {
    shown = deck({ origin: fromDepot, changed: 2 });
    putAnswer = () =>
      json({
        deckId: "d1",
        displayName: "Red Burn",
        updated: true,
      });
    await open();
    expect(text()).toContain("2 cards changed since it was put in Deck Depot");
    fireEvent.click(screen.getByText("Put in Deck Depot"));
    await settle();
    expect(text()).toContain(
      "Red Burn is already in Deck Depot. 2 cards changed since it was put there.",
    );
    expect(text()).toContain('Update "Red Burn"');
    expect(text()).toContain("Add As a New Deck");
    expect(text()).toContain(
      "Updating Red Burn changes the deck itself. Its record (12-4) starts again at 0-0, because it is not the same deck any more. To keep the record, add it as a new deck.",
    );
    fireEvent.click(screen.getByText("Update Red Burn"));
    await settle();
    expect(text()).toContain(
      "Red Burn is updated in Deck Depot. Its record starts again at 0-0. Rooms that have it picked now have the new list.",
    );
  });

  it("says the record stays when the cards are the same", async () => {
    shown = deck({ origin: fromDepot, changed: 0 });
    await open();
    fireEvent.click(screen.getByText("Put in Deck Depot"));
    await settle();
    expect(text()).toContain(
      "The cards are the same, so updating Red Burn keeps its record (12-4).",
    );
    fireEvent.click(screen.getByText("Cancel"));
    expect(text()).not.toContain("is already in Deck Depot");
  });
});

describe("a token's picture", () => {
  const goblin = { name: "Goblin", why: "Token creature, from Krenko", printingId: "t-m10" };
  const pickM13 = async () => {
    checked = { ...NOTHING, brought: [{ ...goblin, token: true }] };
    asked = [];
    await open();
    fireEvent.click(screen.getByText("Brought with the Deck").closest("button")!);
    fireEvent.click(screen.getByText("Change Picture"));
    await settle();
    fireEvent.click(screen.getByText("M13").closest("button")!);
    fireEvent.click(screen.getByText("Use This Picture"));
    await settle();
  };
  const picked = expect.objectContaining({
    cardName: "Goblin",
    setCode: "M13",
    collectorNumber: "2",
  }) as unknown;

  it("is picked from the token's own printings, kept, and shown by the next check", async () => {
    tokenFails = false;
    await pickM13();
    expect(saves).toEqual([picked]);
    expect(asked.at(-1)!.tokens).toEqual([picked]);
    expect(document.querySelector(".pa-db-window")).toBeNull();
  });

  it("goes back to the one before, and says so, when it could not be kept", async () => {
    tokenFails = true;
    await pickM13();
    expect(text()).toContain("The token's picture could not be saved. Try again.");
    expect(asked.at(-1)!.tokens).toEqual([]);
  });

  it("is not offered for a melded card", async () => {
    checked = { ...NOTHING, brought: [{ ...goblin, token: false }] };
    await open();
    fireEvent.click(screen.getByText("Brought with the Deck").closest("button")!);
    expect(screen.queryByText("Change Picture")).toBeNull();
  });
});

// The owner's choice: the deck column: Deck Depot's groups
// in the builder's order, each by mana value then name; the warnings under
// Put in Deck Depot with their marks, and the same mark on the line; Main
// count "N of 60"; a line moved to the sideboard joining the same printing there.
describe("the deck column", () => {
  const card = (category: string, cmc: number) => ({
    printingId: `p-${cmc}`,
    manaCost: "",
    cmc,
    category,
    typeLine: "",
    layout: "normal",
    foldedRules: "",
    section: null,
  });
  const line = (quantity: number, cardName: string, sideboard = false) => ({
    quantity,
    cardName,
    setCode: "M10",
    collectorNumber: "1",
    sideboard,
  });

  it("groups Creatures, Spells, Lands, by mana value then name, and marks the warned lines", async () => {
    shown = deck({
      lines: [
        line(20, "Mountain"),
        line(5, "Lightning Bolt"),
        line(4, "Fireball"),
        line(2, "Krenko, Mob Boss"),
        line(4, "Goblin Guide"),
        line(4, "Ash Zealot"),
      ],
    });
    checked = {
      checked: true,
      reasons: [
        {
          text: "Open Format requires at least 60 cards. This deck has 39.",
          stops: true,
          limit: 60,
          lines: [],
        },
        {
          text: 'Open Format allows at most 4 copies of "Lightning Bolt". This deck has 5.',
          stops: true,
          lines: [1],
        },
        {
          text: "Krenko, Mob Boss: 2 copies. Allowed, but it's legendary.",
          stops: false,
          lines: [3],
        },
      ],
      cards: [
        card("LAND", 0),
        card("SPELL", 1),
        card("SPELL", 1),
        card("CREATURE", 4),
        card("CREATURE", 1),
        card("CREATURE", 2),
      ],
      sideboardLeftOut: false,
      brought: [],
    };
    await open();
    const all = (selector: string) =>
      [...document.querySelectorAll(selector)].map((el) => el.textContent);
    expect(all(".pa-builder-group-head")).toEqual(["Creatures10", "Spells9", "Lands20"]);
    expect(all(".pa-builder-card")).toEqual([
      "Goblin Guide",
      "Ash Zealot",
      "Krenko, Mob Boss",
      "Fireball",
      "Lightning Bolt",
      "Mountain",
    ]);
    expect(all(".pa-builder-head")).toEqual(["Main Deck39 of 60"]);
    const marks = (name: string) =>
      [
        ...screen.getByText(name).closest(".pa-builder-line")!.querySelectorAll(".pa-builder-mark"),
      ].map((m) => (m.className.includes("stop") ? "stop" : "warn"));
    expect(marks("Lightning Bolt")).toEqual(["stop"]);
    expect(marks("Krenko, Mob Boss")).toEqual(["warn"]);
    expect(marks("Fireball")).toEqual([]);
    expect(
      [...document.querySelectorAll(".pa-builder-reasons li")].map((li) =>
        li.className.includes("stop") ? "stop" : "warn",
      ),
    ).toEqual(["stop", "stop", "warn"]);
  });

  it("a line moved to the sideboard joins the same printing there, and the sideboard bar opens and closes", async () => {
    shown = deck({ lines: [line(4, "Lightning Bolt"), line(2, "Lightning Bolt", true)] });
    await open();
    point("Lightning Bolt");
    fireEvent.click(screen.getByText("Move to sideboard").closest("button")!);
    act(() => void vi.advanceTimersByTime(2000));
    await settle();
    expect(saves.at(-1)?.lines).toEqual([
      expect.objectContaining({ quantity: 6, sideboard: true }),
    ]);
    expect(text()).toContain("Main Deck0");
    fireEvent.click(screen.getByText(/Sideboard/).closest("button")!);
    expect(document.querySelector(".pa-builder-drawer")?.textContent).toContain("Lightning Bolt");
    fireEvent.click(screen.getByText(/Sideboard/).closest("button")!);
    expect(document.querySelector(".pa-builder-drawer")).toBeNull();
  });

  it("a deck's format has its own bar, with what to fix and Commander's Game Changers", async () => {
    shown = deck({ format: { key: "commander", name: "Commander" } });
    checked = {
      ...NOTHING,
      format: {
        name: "Commander",
        problems: ["Lightning Bolt: 4 copies. Commander allows 1."],
        notes: [],
        gameChangers: ["Rhystic Study", "Cyclonic Rift"],
      },
    };
    await open();
    expect(text()).toContain("For Commander");
    const bar = screen.getByText(/Commander Check/).closest("button")!;
    expect(bar.textContent).toContain("Commander Check1 to fix");
    fireEvent.click(bar);
    const drawer = document.querySelector(".pa-builder-drawer")!.textContent;
    expect(drawer).toContain("Lightning Bolt: 4 copies. Commander allows 1.");
    expect(drawer).toContain("2 Game Changers: Rhystic Study, Cyclonic Rift.");
    // It stops nothing in Arena.
    expect(screen.getByText("Put in Deck Depot").closest("button")!.disabled).toBe(false);
  });

  it("a deck for any format has no such bar", async () => {
    await open();
    expect(text()).toContain("For Any Format");
    expect(document.querySelectorAll(".pa-builder-fold")).toHaveLength(1);
  });
});
