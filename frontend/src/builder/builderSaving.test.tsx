// @vitest-environment jsdom

// The Deck Builder keeps every card: the real page against a stand-in server
// that saves as the real one does (a save names the revision it saw, an older
// one is refused, Put in Deck Depot takes the server's own list). A request can
// be held on its way there, or lose its answer on its way back.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { json } from "../testing/test-page";
import DeckBuilderPage from "./DeckBuilderPage";
import { DEFAULT_CRITERIA } from "../search/types";
import type { WorkingDeck, WorkingLine } from "./workingDecks";

const GUIDE = {
  id: "p-guide",
  name: "Goblin Guide",
  set: "zen",
  setName: "Zendikar",
  number: "126",
  year: 2009,
  typeLine: "Creature",
  foldedRules: "",
  layout: "normal",
  playable: true,
};
vi.mock("../search/client", () => ({
  SearchClient: class {
    onProgress = null;
    opened = () => Promise.resolve({ formats: [] });
    widest = () => Promise.resolve(null);
    search = () => Promise.resolve(null);
    results = () => Promise.resolve({ id: 1, total: 1, of: 1 });
    rows = () => Promise.resolve([GUIDE]);
    close() {}
  },
}));

const line = (quantity: number, cardName: string): WorkingLine => ({
  quantity,
  cardName,
  setCode: "M10",
  collectorNumber: "1",
  sideboard: false,
});

/** The server: its working decks, and the lists in Deck Depot by deck. */
let decks: Map<string, WorkingDeck>;
let depot: Map<string, WorkingLine[]>;
let calls: string[];
/** On a request's way there, and its answer's way back: waits, or throws as a lost connection does. */
let there: (call: string) => unknown;
let back: (call: string) => unknown;
let noNewDecks: boolean;
/** Every held request's way on. */
const held: (() => void)[] = [];

const copies = (lines: WorkingLine[]) => lines.map((l) => `${l.quantity} ${l.cardName}`);
const changedOf = (deck: WorkingDeck) => {
  const was = deck.origin && depot.get(deck.origin.deckId);
  return was && JSON.stringify(was) !== JSON.stringify(deck.lines) ? 1 : 0;
};

const handle = (url: string, init?: RequestInit): Promise<Response> => {
  const sent = init?.body ? (JSON.parse(init.body as string) as Record<string, unknown>) : {};
  if (url === "/api/working-decks" && init?.method === "POST") {
    if (noNewDecks) return json({}, 500);
    const made = deckOf(`new${decks.size}`, "New Deck", []);
    decks.set(made.workingDeckId, made);
    return json(made);
  }
  if (url === "/api/working-decks")
    return json({
      decks: [...decks.values()].map((d) => ({
        workingDeckId: d.workingDeckId,
        displayName: d.displayName,
        cards: 1,
        updatedAt: "",
        tab: d.workingDeckId.startsWith("new") ? null : 0,
      })),
    });
  if (url.startsWith("/api/cards/printings"))
    return json({
      name: GUIDE.name,
      printings: [{ ...GUIDE, released: "2009-10-02", hasPicture: true, paper: true, lang: "en" }],
    });
  if (url.endsWith("/check"))
    return json({ checked: true, reasons: [], cards: [], sideboardLeftOut: false, brought: [] });
  const [, id, what] = /^\/api\/working-decks\/([^/]+)\/?(.*)$/.exec(url) ?? [];
  const deck = decks.get(id ?? "");
  if (!deck) return json({ errorCode: "DECK_NOT_FOUND" }, 404);
  if (what === "lines") {
    if (sent.revision !== deck.revision) return json({ errorCode: "DECK_CHANGED" }, 409);
    deck.revision += 1;
    deck.lines = sent.lines as WorkingLine[];
    return json({ revision: deck.revision, changed: changedOf(deck), waits: [] });
  }
  if (what === "name") {
    deck.displayName = sent.displayName as string;
    return json({ displayName: deck.displayName });
  }
  if (what === "put") {
    const deckId = sent.update ? deck.origin!.deckId : "d9";
    const same = changedOf(deck) === 0;
    depot.set(deckId, deck.lines);
    deck.origin = {
      deckId,
      displayName: deck.displayName,
      wins: 0,
      losses: 0,
      ...(sent.update && same ? { wins: deck.origin!.wins, losses: deck.origin!.losses } : {}),
    };
    return json({ deckId, displayName: deck.displayName, updated: Boolean(sent.update) });
  }
  return json({ ...deck, changed: changedOf(deck) });
};

const deckOf = (id: string, displayName: string, lines: WorkingLine[]): WorkingDeck => ({
  workingDeckId: id,
  displayName,
  revision: 0,
  lines,
  origin: null,
  changed: 0,
  waits: [],
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  window.localStorage.setItem(
    "proxic.deckBuilder.search",
    JSON.stringify({ criteria: DEFAULT_CRITERIA, searched: DEFAULT_CRITERIA }),
  );
  decks = new Map([
    ["w1", deckOf("w1", "Red Burn", [line(4, "Lightning Bolt")])],
    ["w2", deckOf("w2", "Blue Fish", [line(4, "Merfolk")])],
  ]);
  depot = new Map();
  calls = [];
  there = back = () => undefined;
  noNewDecks = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const call = `${init?.method ?? "GET"} ${url.replace("/api/working-decks", "")}`;
      calls.push(call);
      await there(call);
      const answer = await handle(url, init);
      await back(call);
      return answer;
    }),
  );
});
afterEach(async () => {
  // The page saves on after it is left: that ends before the next test.
  there = back = () => undefined;
  for (const go of held.splice(0)) go();
  cleanup();
  await wait(3000);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 6; i++) await new Promise((done) => setImmediate(done));
  });
const wait = async (ms: number) => {
  act(() => void vi.advanceTimersByTime(ms));
  await settle();
};
const open = async (id: string | null = "w1") => {
  const page = render(
    <MemoryRouter initialEntries={[`/deck-builder${id ? `?deck=${id}` : ""}`]}>
      <DeckBuilderPage />
    </MemoryRouter>,
  );
  await settle();
  return page;
};
const text = () => document.body.textContent ?? "";
/** The + of the result on show: one Goblin Guide. */
const plus = async () => {
  fireEvent.click(screen.getByTitle("Add 1 to the deck"));
  await settle();
};
/** One more of a card the deck has. */
const more = (name: string) => {
  fireEvent.mouseEnter(column().querySelector(".pa-builder-line")!);
  expect(column().textContent).toContain(name);
  fireEvent.click(screen.getByText("One more").closest("button")!);
};
const press = async (words: string) => {
  fireEvent.click(screen.getByText(words));
  await settle();
};
/** The gold + beside the tabs: New Deck and the decks put away. */
const plusMenu = async () => {
  fireEvent.click(document.querySelector(".pa-db-tab-plus")!);
  await settle();
};
const column = () => document.querySelector<HTMLElement>(".pa-builder-deck:not([hidden])")!;
/** Holds the next [call] ("PUT /w1/lines") on its way there, or its answer; the function lets it go. */
const hold = (way: "there" | "back", call: string) => {
  let go = () => {};
  const gate = new Promise<void>((done) => (go = done));
  held.push(go);
  let stopped = false;
  const stop = (now: string) => {
    if (stopped || now !== call) return undefined;
    stopped = true;
    return gate;
  };
  if (way === "there") there = stop;
  else back = stop;
  return async () => {
    go();
    await settle();
  };
};
/** The next [times] of [call] fail: they never arrive, or their answer is lost. */
const lose = (way: "there" | "back", call: string, times = 1) => {
  const stop = (now: string) => {
    if (now !== call || times <= 0) return;
    times -= 1;
    throw new TypeError("offline");
  };
  if (way === "there") there = stop;
  else back = stop;
};
const stored = (id = "w1") => copies(decks.get(id)!.lines);

const fromDepot = () => {
  decks.get("w1")!.origin = { deckId: "d1", displayName: "Red Burn", wins: 12, losses: 4 };
  depot.set("d1", decks.get("w1")!.lines);
};

describe("nothing added to a deck is lost", () => {
  it("a card added while the deck is being put stays, and is saved", async () => {
    await open();
    const answer = hold("back", "POST /w1/put");
    await press("Put in Deck Depot");
    expect(text()).toContain("Checking…");
    await plus();
    // Still being checked: no second put.
    expect(screen.getByText<HTMLButtonElement>("Checking…").disabled).toBe(true);
    await answer();
    expect(column().textContent).toContain("Goblin Guide");
    expect(text()).toContain("In Deck Depot");
    await wait(2000);
    expect(stored()).toEqual(["4 Lightning Bolt", "1 Goblin Guide"]);
    expect(text()).toContain("1 card changed since it was put in Deck Depot");
    expect(text()).toContain("Saved");
  });

  it("a deck whose last changes could not be saved is not put, and says so", async () => {
    await open();
    await plus();
    lose("there", "PUT /w1/lines");
    await press("Put in Deck Depot");
    expect(calls).not.toContain("POST /w1/put");
    expect(text()).toContain("The deck could not be checked just now. Try again.");
    expect(column().textContent).toContain("Goblin Guide");
    await wait(3000);
    await press("Put in Deck Depot");
    expect(copies(depot.get("d9")!)).toEqual(["4 Lightning Bolt", "1 Goblin Guide"]);
  });

  it("a put pressed during a save waits for the card added since", async () => {
    await open();
    await plus();
    const saved = hold("back", "PUT /w1/lines");
    await wait(2000);
    await plus();
    // The timer's save and the put's both wait for the one under way.
    await wait(2000);
    await press("Put in Deck Depot");
    const second = hold("there", "PUT /w1/lines");
    await saved();
    expect(calls).not.toContain("POST /w1/put");
    await second();
    expect(copies(depot.get("d9")!)).toEqual(["4 Lightning Bolt", "2 Goblin Guide"]);
  });

  it("a save that landed with its answer lost costs none of the cards added after it", async () => {
    await open();
    await plus();
    lose("back", "PUT /w1/lines");
    await wait(2000);
    expect(text()).toContain("Not saved, trying again");
    await plus();
    await wait(3000);
    await wait(2000);
    expect(stored()).toEqual(["4 Lightning Bolt", "2 Goblin Guide"]);
    expect(column().textContent).toContain("2Goblin Guide");
    expect(text()).toContain("Saved");
  });

  it("another tab's later list wins, with no merge, and is shown", async () => {
    await open();
    more("Lightning Bolt");
    decks.get("w1")!.revision += 1;
    decks.get("w1")!.lines = [line(20, "Mountain")];
    const answer = hold("back", "PUT /w1/lines");
    await wait(2000);
    await plus();
    await answer();
    expect(column().textContent).toContain("Mountain");
    expect(column().textContent).not.toContain("Lightning Bolt");
    await wait(2000);
    expect(stored()).toEqual(["20 Mountain"]);
    expect(column().textContent).not.toContain("Goblin Guide");
    expect(text()).toContain("Saved");
  });

  it("the other tab's list not read either: nothing is taken off the page, and it is tried again", async () => {
    await open();
    await plus();
    decks.get("w1")!.revision += 1;
    lose("there", "GET /w1");
    await wait(2000);
    expect(column().textContent).toContain("Goblin Guide");
    expect(text()).toContain("Not saved, trying again");
    await wait(3000);
    expect(text()).toContain("Saved");
  });

  it.each(["lands", "never lands"])(
    "leaving the page during a save that %s keeps the card added since",
    async (way) => {
      await open();
      await plus();
      const saved = hold(way === "lands" ? "back" : "there", "PUT /w1/lines");
      await wait(2000);
      await plus();
      window.dispatchEvent(new Event("pagehide"));
      await settle();
      expect(stored()).toEqual(["4 Lightning Bolt", "2 Goblin Guide"]);
      // Back on the page as it was left: it saves on.
      await saved();
      await wait(2000);
      await plus();
      await wait(2000);
      expect(stored()).toEqual(["4 Lightning Bolt", "3 Goblin Guide"]);
    },
  );

  it("a deck closed after a save whose answer was lost is saved whole, and opens so", async () => {
    await open();
    await plus();
    lose("back", "PUT /w1/lines");
    await wait(2000);
    await plus();
    fireEvent.click(screen.getAllByTitle("Close Deck")[0]!);
    await settle();
    await wait(3000);
    expect(stored()).toEqual(["4 Lightning Bolt", "2 Goblin Guide"]);
  });

  it("a card added while the deck is renamed stays on show", async () => {
    await open();
    await press("Rename");
    fireEvent.change(screen.getByDisplayValue("Red Burn"), { target: { value: "Burn" } });
    const named = hold("back", "PUT /w1/name");
    await press("Save");
    await plus();
    await named();
    expect(column().textContent).toContain("Burn");
    expect(column().textContent).toContain("Goblin Guide");
  });
});

describe("the Deck Depot window tells the truth about the record", () => {
  it("a change just made is counted: the record starts again", async () => {
    fromDepot();
    await open();
    await plus();
    await press("Put in Deck Depot");
    expect(text()).toContain("1 card changed since it was put there.");
    expect(text()).toContain("Its record (12-4) starts again at 0-0");
    await press("Update Red Burn");
    expect(text()).toContain("Its record starts again at 0-0.");
    expect(copies(depot.get("d1")!)).toEqual(["4 Lightning Bolt", "1 Goblin Guide"]);
  });

  it("does not open on a list that could not be saved", async () => {
    fromDepot();
    await open();
    await plus();
    lose("there", "PUT /w1/lines");
    await press("Put in Deck Depot");
    expect(text()).not.toContain("is already in Deck Depot");
    expect(text()).toContain("The deck could not be checked just now. Try again.");
  });
});

describe("a card goes only to the deck it was added to", () => {
  it("cards added while a deck could not be opened wait for that deck", async () => {
    lose("there", "GET /w1");
    await open();
    expect(text()).toContain("That deck could not be opened.");
    await plus();
    await plus();
    await press("Blue Fish");
    await wait(2000);
    expect(stored("w2")).toEqual(["4 Merfolk"]);
    expect(column().textContent).not.toContain("Goblin Guide");
    await press("Red Burn");
    await press("Try Again");
    await wait(2000);
    expect(stored("w1")).toEqual(["4 Lightning Bolt", "2 Goblin Guide"]);
  });

  it("a card still being looked up goes to the deck open when it was pressed", async () => {
    await open();
    const found = hold("back", "GET /api/cards/printings?name=Goblin%20Guide");
    await plus();
    await press("Blue Fish");
    await found();
    await wait(2000);
    expect(stored("w2")).toEqual(["4 Merfolk"]);
    expect(stored("w1")).toEqual(["4 Lightning Bolt", "1 Goblin Guide"]);
  });

  it("a deck that could not be started says so, and its card does not come back with the next", async () => {
    decks.clear();
    noNewDecks = true;
    await open(null);
    await plus();
    expect(text()).toContain("A new deck could not be started. Try again.");
    noNewDecks = false;
    await plus();
    await wait(2000);
    expect(text()).not.toContain("A new deck could not be started");
    expect(stored("new0")).toEqual(["1 Goblin Guide"]);
  });

  it("New Deck and Make a Copy say so too", async () => {
    noNewDecks = true;
    const first = await open();
    await plusMenu();
    await press("New Deck");
    expect(text()).toContain("A new deck could not be started. Try again.");
    first.unmount();

    await open();
    expect(text()).not.toContain("A new deck could not be started.");
    lose("there", "POST /w1/copy");
    fireEvent.click(document.querySelector(".pa-db-tab-more")!);
    await press("Make a Copy");
    expect(calls).toContain("POST /w1/copy");
    expect(text()).toContain("A new deck could not be started. Try again.");
  });
});

describe("a deck that did not answer is not gone", () => {
  it("stays on screen when it could not be read after a put", async () => {
    await open();
    // The read before the put works; the one after it does not.
    const answer = hold("back", "POST /w1/put");
    await press("Put in Deck Depot");
    lose("there", "GET /w1");
    await answer();
    expect(column().textContent).toContain("Lightning Bolt");
    expect(text()).toContain("In Deck Depot");
    expect(text()).not.toContain("could not be opened");
    // The next press knows it is there: it asks, and makes no second deck.
    await press("Put in Deck Depot");
    expect(text()).toContain("Red Burn is already in Deck Depot.");
  });

  it("one that has gone says so, with nothing to try", async () => {
    decks.delete("w1");
    await open();
    expect(text()).toContain("That deck could not be opened.");
    expect(screen.queryByText("Try Again")).toBeNull();
  });

  it("one deleted in another tab while it is open says so, and is not saved again and again", async () => {
    await open();
    decks.delete("w1");
    await plus();
    await wait(2000);
    expect(text()).toContain("That deck could not be opened.");
    const tries = () => calls.filter((c) => c === "PUT /w1/lines").length;
    expect(tries()).toBe(1);
    await wait(10_000);
    expect(tries()).toBe(1);
  });
});

describe("a question about a deck", () => {
  it("Keep Deck gives the keyboard back to the x that asked", async () => {
    decks.set("new9", deckOf("new9", "Green Elves", []));
    await open();
    await plusMenu();
    const x = screen.getAllByTitle("Delete Deck")[0]!;
    fireEvent.click(x);
    fireEvent.click(screen.getByText("Keep Deck"));
    await act(() => new Promise((done) => requestAnimationFrame(() => done(undefined))));
    expect(document.activeElement).toBe(screen.getAllByTitle("Delete Deck")[0]);
  });
});
