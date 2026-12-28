// @vitest-environment jsdom

// Spec 0137 — the Deck Depot redesign, in a browser-like page without a
// server: fetch answers as the server would.
//
// F-0137-A: a click (or Enter) anywhere on a row opens that deck; arriving
//           opens none, and no card picture or deck is asked for.
// F-0137-B: Delete is only in the open deck's header, apart from the other
//           buttons, and still asks first.
// F-0137-C (page half): the record the deck list brings is the one drawn.
// F-0137-D: the empty library leads to the Deck Builder (spec 0291).
// And: "Find a deck" past eight decks; the colors as words and symbols.

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DecksPage, { FIND_FROM } from "./DecksPage";
import { shownBands } from "./DeckCards";
import type { DeckDetail, DeckEntryView, DeckSummary } from "./decks";
import { EMPTY_LOBBY } from "../lobby/state";
import { forgetKept } from "../early/kept";
import { symbolUrl } from "../battlefield/card/manaPictures";

vi.mock("../shell/LobbyConnection", () => ({ useLobbyConnection: () => ({ lobby: EMPTY_LOBBY }) }));
vi.mock("../account/AuthContext", () => ({
  useAuth: () => ({
    state: {
      status: "authenticated",
      user: { userId: "u-pat", displayName: "Pat" },
    },
  }),
}));

const summary = (deckId: string, name: string, more: Partial<DeckSummary> = {}): DeckSummary => ({
  deckId,
  displayName: name,
  totalCards: 60,
  distinctCards: 10,
  importedAt: "2026-11-28T12:00:00Z",
  ownerDisplayName: "Pat",
  ...more,
});

const entry = (
  lineNumber: number,
  cardName: string,
  quantity: number,
  category: NonNullable<DeckEntryView["category"]>,
): DeckEntryView => ({
  lineNumber,
  quantity,
  cardName,
  resolutionStatus: "RESOLVED",
  artUrl: `/api/pictures/${"a".repeat(63)}${lineNumber}`,
  category,
});

const greenDetail: DeckDetail = {
  access: "OWNER",
  ownerDisplayName: "Pat",
  deckId: "green",
  displayName: "green-deck",
  totalCards: 60,
  distinctCards: 3,
  importedAt: "2026-11-28T12:00:00Z",
  entries: [
    entry(1, "Forest", 24, "LAND"),
    entry(2, "Llanowar Elves", 24, "CREATURE"),
    entry(3, "Giant Growth", 12, "SPELL"),
  ],
};

const json = (body: unknown, status = 200) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }),
  );

let asked: string[] = [];
function serve(routes: Record<string, () => Promise<Response>>) {
  asked = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => {
      asked.push(`${init?.method ?? "GET"} ${url}`);
      return (
        routes[`${init?.method ?? "GET"} ${url}`] ??
        routes[url] ??
        (() => json(null, 404))
      )();
    }),
  );
}

const settle = () =>
  act(async () => {
    for (let i = 0; i < 8; i++) await Promise.resolve();
  });

const Builder = () => <p>Deck Builder at {useLocation().search}</p>;
const page = () =>
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/deck-builder" element={<Builder />} />
        <Route path="*" element={<DecksPage />} />
      </Routes>
    </MemoryRouter>,
  );

/** A library row, found by the deck's name on it. */
const deckRow = async (name: string) =>
  (await screen.findByText(name, { selector: ".pa-deck-name" })).closest("button")!;
/** A panel, found by its title. */
const panel = (title: string | RegExp) =>
  screen.getByRole("heading", { name: title }).closest("section") as HTMLElement;
/** The mana symbols a row or header draws. */
const pips = (where: Element) =>
  [...where.querySelectorAll(".pa-pips img")].map((i) => i.getAttribute("src"));

const library = {
  mine: [
    summary("green", "green-deck", { colors: "G", wins: 7, losses: 2 }),
    summary("ape", "Ape Pictures", { colors: "RG" }),
  ],
  sharedWithMe: [summary("boros", "Boros Rush", { colors: "WR", ownerDisplayName: "Ash" })],
};

beforeEach(() => {
  // "This year" is the year the decks below were added in, whatever year the tests run in.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-01T12:00:00Z"));
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
});

afterEach(() => {
  forgetKept();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("spec 0137: arriving", () => {
  it("F-0137-A opens no deck by itself: one read of the list, no deck, no card picture", async () => {
    serve({ "/api/decks": () => json(library) });
    page();
    expect(await deckRow("green-deck")).toBeTruthy();
    await settle();
    expect(asked).toEqual(["GET /api/decks"]);
    expect(screen.getByText("Choose a Deck from Your Library")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Cards" })).toBeNull();
    // No card picture is in the page: only deck icons and mana symbols.
    const pictures = [...document.querySelectorAll("img")].map((i) => i.getAttribute("src") ?? "");
    expect(pictures.filter((src) => src.includes("/api/"))).toEqual([]);
  });

  it("titles the page, and groups the library (spec 0140: no counts beside the titles)", async () => {
    serve({ "/api/decks": () => json(library) });
    page();
    expect(await deckRow("green-deck")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Deck Depot", level: 1 })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Library" })).toBeTruthy();
    expect(screen.queryByText("2 decks of yours · one shared with you")).toBeNull();
    const mine = panel(/^My Decks/);
    expect(within(mine).getAllByRole("listitem")).toHaveLength(2);
    // Spec 0145 (4, 5): the count only on yours (the deck is shared, but the row
    // no longer says so); the count first, then whose, on one shared with you.
    expect(within(mine).getAllByText("60 cards")).toHaveLength(2);
    expect(within(mine).queryByText(/shared with/)).toBeNull();
    const shared = panel(/^Shared with Me/);
    expect(within(shared).getByText("60 cards · shared by Ash")).toBeTruthy();
    expect(within(shared).queryByText(/^from /)).toBeNull();
    // The colors as the board's symbols.
    expect(pips(await deckRow("green-deck"))).toEqual([symbolUrl("G")]);
    expect(pips(await deckRow("Boros Rush"))).toEqual([symbolUrl("W"), symbolUrl("R")]);
    // No View or Delete in the list.
    expect(screen.queryByRole("button", { name: /^View/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Delete/ })).toBeNull();
  });
});

describe("spec 0140: the Choose a deck view and Build a New Deck", () => {
  it("F-0140-D: the owner's picture, no deck's icon, before a click; the lead line is gone", async () => {
    serve({ "/api/decks": () => json(library) });
    page();
    expect(await deckRow("green-deck")).toBeTruthy();
    const pick = panel("Choose a Deck from Your Library");
    const picture = within(pick).getByTestId("deck-default-picture");
    expect(picture.getAttribute("src")).toMatch(/deck-default\.webp$/);
    expect(picture.getAttribute("width")).toBe("160");
    expect(picture.getAttribute("height")).toBe("160");
    expect(picture.getAttribute("decoding")).toBe("async");
    // Only the picture: no deck icon in the view, and no line under the title.
    expect(pick.querySelectorAll("img")).toHaveLength(1);
    expect(pick.querySelector(".pa-depot-empty-lead")).toBeNull();
    expect(screen.queryByText(/will show here/)).toBeNull();
    // Not preloaded.
    expect(document.querySelector('link[rel="preload"][href*="deck-default"]')).toBeNull();
  });

  it("F-0140-D: a failed open still says why, without the picture", async () => {
    serve({
      "/api/decks": () => json(library),
      "/api/decks/green": () => Promise.resolve(new Response(null, { status: 500 })),
    });
    page();
    fireEvent.click(await deckRow("green-deck"));
    expect(await screen.findByText("That Deck Could Not Be Opened")).toBeTruthy();
    expect(screen.getByText(/It may have been deleted/)).toBeTruthy();
    expect(screen.queryByTestId("deck-default-picture")).toBeNull();
  });

  it("F-0291-A: Build a New Deck is first in the library, and opens the Deck Builder with a new deck", async () => {
    serve({
      "/api/decks": () => json(library),
      "/api/working-decks": () => json({ workingDeckId: "w1" }),
    });
    page();
    expect(await deckRow("green-deck")).toBeTruthy();
    const build = within(panel("Library")).getByRole("button", { name: "Build a New Deck" });
    const box = build.parentElement!;
    expect(box.previousElementSibling!.classList.contains("pa-panel-head")).toBe(true);
    expect(box.nextElementSibling!.classList.contains("pa-library-groups")).toBe(true);
    expect(build.className).toBe("pa-btn pa-btn-main");
    expect(asked).not.toContain("POST /api/working-decks");
    fireEvent.click(build);
    expect(await screen.findByText("Deck Builder at ?deck=w1")).toBeTruthy();
    expect(asked).toContain("POST /api/working-decks");
  });

  it("F-0291-A: a new deck the server did not make says so, and can be asked for again", async () => {
    serve({
      "/api/decks": () => json(library),
      "/api/working-decks": () => Promise.resolve(new Response(null, { status: 500 })),
    });
    page();
    expect(await deckRow("green-deck")).toBeTruthy();
    const build = screen.getByRole("button", { name: "Build a New Deck" });
    fireEvent.click(build);
    expect(await screen.findByText("A new deck could not be started. Try again.")).toBeTruthy();
    expect(build).toHaveProperty("disabled", false);
  });
});

describe("spec 0137: opening a deck", () => {
  it("F-0137-A a click on the row opens it, with the gold edge; Enter works as a click", async () => {
    serve({
      "/api/decks": () => json(library),
      "/api/decks/green": () => json(greenDetail),
      "/api/decks/green/shares": () => json({ shares: [], candidates: [] }),
    });
    page();
    const row = await deckRow("green-deck");
    // A real button: the keyboard reaches it and Enter or Space presses it.
    expect(row.tagName).toBe("BUTTON");
    expect(row.getAttribute("type")).toBe("button");
    // A click on the row's name (not a button inside it) opens it too.
    fireEvent.click(within(row).getByText("green-deck"));
    expect(await screen.findByRole("heading", { name: "green-deck", level: 2 })).toBeTruthy();
    expect(row.className).toContain("pa-deck-row-open");
    expect(asked).toContain("GET /api/decks/green");
  });

  it("draws the header: colors, the stats bar with the type strip and the record", async () => {
    serve({
      "/api/decks": () => json(library),
      "/api/decks/green": () => json(greenDetail),
      "/api/decks/green/shares": () => json({ shares: [], candidates: [] }),
    });
    page();
    fireEvent.click(await deckRow("green-deck"));
    await screen.findByRole("heading", { name: "green-deck", level: 2 });
    const hero = panel("green-deck");
    // Spec 0145 (3): the mana symbols only.
    expect(within(hero).queryByText(/Open Format/)).toBeNull();
    expect(within(hero).queryByText("Mono-green")).toBeNull();
    expect(pips(hero.querySelector(".pa-deck-head-colors")!)).toEqual([symbolUrl("G")]);
    // Spec 0140 (1): "Your deck" is gone; the date stays.
    expect(within(hero).getByText("Added Nov 28")).toBeTruthy();
    expect(within(hero).queryByText(/Your deck/)).toBeNull();
    expect(within(hero).getByText("Lands 24 · Creatures 24 · Spells 12")).toBeTruthy();
    expect(within(hero).getByText("Different")).toBeTruthy();
    // F-0137-C, the page's half: the record the list brought.
    expect(hero.querySelector(".pa-deck-record")!.textContent).toBe("72");
    // Sharing on one line, under the header.
    expect(await within(hero).findByRole("heading", { name: "Shared with" })).toBeTruthy();
    // Sections: creatures first (canvas 3), each with its count and the coin.
    const cards = panel("Cards");
    const heads = [...cards.querySelectorAll(".pa-band-head")].map((h) => [
      h.querySelector(".pa-band-title")!.textContent,
      h.querySelector(".pa-band-count")!.textContent,
    ]);
    expect(heads).toEqual([
      ["Creatures", "24"],
      ["Spells", "12"],
      ["Lands", "24"],
    ]);
    const coins = [...cards.querySelectorAll(".pa-card-qty")].map((c) => c.textContent);
    expect(coins.filter((n) => n === "24")).toHaveLength(2);
  });

  it("a deck never played shows 0 and 0", async () => {
    serve({
      "/api/decks": () => json(library),
      "/api/decks/ape": () => json({ ...greenDetail, deckId: "ape", displayName: "Ape Pictures" }),
      "/api/decks/ape/shares": () => json({ shares: [], candidates: [] }),
    });
    page();
    fireEvent.click(await deckRow("Ape Pictures"));
    await screen.findByRole("heading", { name: "Ape Pictures", level: 2 });
    expect(document.querySelector(".pa-deck-record")!.textContent).toBe("00");
  });
});

describe("spec 0137: Delete moves into the open deck's header", () => {
  it("F-0137-B is in the header only, set apart, asks first, and Keep keeps", async () => {
    serve({
      "/api/decks": () => json(library),
      "/api/decks/green": () => json(greenDetail),
      "/api/decks/green/shares": () => json({ shares: [], candidates: [] }),
      "DELETE /api/decks/green": () => Promise.resolve(new Response(null, { status: 204 })),
    });
    page();
    fireEvent.click(await deckRow("green-deck"));
    await screen.findByRole("heading", { name: "green-deck", level: 2 });
    const remove = screen.getByRole("button", { name: "Delete Deck" });
    // Not in the library.
    expect(
      within(panel(/^My Decks/)).queryByRole("button", {
        name: /Delete/,
      }),
    ).toBeNull();
    // Last of the header's buttons, apart from Rename and Change icon.
    const actions = remove.parentElement!;
    const labels = [...actions.querySelectorAll("button")].map((b) => b.textContent);
    // Edit and Print proxies first: every player's since Gate A (spec 0282).
    expect(labels).toEqual(["Edit", "Print Proxies", "Rename", "Change Icon", "Delete Deck"]);
    expect(remove.className).toContain("pa-btn-danger");
    expect(remove.className).toContain("pa-deck-delete");

    fireEvent.click(remove);
    const ask = document.querySelector<HTMLElement>(".pa-ask")!;
    expect(ask.textContent).toContain("Delete green-deck?");
    expect(ask.textContent).toContain("can't be undone");
    fireEvent.click(within(ask).getByRole("button", { name: "Keep Deck" }));
    expect(asked.some((a) => a.startsWith("DELETE"))).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Delete Deck" }));
    serve({
      "/api/decks": () => json({ ...library, mine: library.mine.slice(1) }),
      "DELETE /api/decks/green": () => Promise.resolve(new Response(null, { status: 204 })),
    });
    const askAgain = document.querySelector<HTMLElement>(".pa-ask")!;
    fireEvent.click(within(askAgain).getByRole("button", { name: "Delete Deck" }));
    expect(await screen.findByText("Choose a Deck from Your Library")).toBeTruthy();
    expect(asked).toContain("DELETE /api/decks/green");
  });

  it("is not offered on a deck shared with you", async () => {
    serve({
      "/api/decks": () => json(library),
      "/api/decks/boros": () =>
        json({
          ...greenDetail,
          deckId: "boros",
          displayName: "Boros Rush",
          access: "SHARED",
          ownerDisplayName: "Ash",
        }),
    });
    page();
    fireEvent.click(await deckRow("Boros Rush"));
    await screen.findByRole("heading", { name: "Boros Rush", level: 2 });
    // Spec 0140 (1): no "From Ash" beside the title (the row still says it).
    expect(screen.getByText("Added Nov 28")).toBeTruthy();
    expect(screen.queryByText(/^From Ash/)).toBeNull();
    expect(screen.queryByRole("button", { name: /Delete|Rename|Change icon/ })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Shared with" })).toBeNull();
    expect(asked).not.toContain("GET /api/decks/boros/shares");
  });
});

describe("spec 0137: an empty library, and many decks", () => {
  it("F-0291-B no decks at all: Build a New Deck, and nothing about the Windows app", async () => {
    serve({ "/api/decks": () => json({ mine: [], sharedWithMe: [] }) });
    page();
    expect(await screen.findByRole("heading", { name: "Your Library Is Empty" })).toBeTruthy();
    expect(screen.getByText("Build your first deck and put it in Deck Depot.")).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Build a New Deck" })).toHaveLength(1);
    expect(screen.queryByText(/Link a computer|Get the newest Deck Builder/)).toBeNull();
    expect(screen.getByText("Nobody has shared a deck with you.")).toBeTruthy();
  });

  it(`shows "Find a deck" only past ${FIND_FROM} decks, and it narrows both groups`, async () => {
    const eight = Array.from({ length: FIND_FROM }, (_, i) => summary(`d${i}`, `Deck ${i}`));
    serve({ "/api/decks": () => json({ mine: eight, sharedWithMe: [] }) });
    const first = page();
    await deckRow("Deck 0");
    expect(screen.queryByPlaceholderText("Find a deck…")).toBeNull();
    first.unmount();
    forgetKept();

    serve({
      "/api/decks": () =>
        json({
          mine: [...eight, summary("mill", "Mill Town")],
          sharedWithMe: [summary("boros", "Boros Rush", { ownerDisplayName: "Ash" })],
        }),
    });
    page();
    const find = await screen.findByPlaceholderText("Find a deck…");
    fireEvent.change(find, { target: { value: "mill" } });
    expect([...document.querySelectorAll(".pa-deck-row")].map((b) => b.textContent)).toEqual([
      expect.stringContaining("Mill Town"),
    ]);
    expect(screen.getByText("None shared with you by that name.")).toBeTruthy();
  });
});

describe("spec 0137: words", () => {
  it("orders the sections creatures, spells, lands, then anything not sorted", () => {
    const mystery: DeckEntryView = { ...entry(2, "Mystery", 1, "LAND") };
    delete mystery.category;
    const bands = shownBands([
      entry(1, "Forest", 20, "LAND"),
      mystery,
      entry(3, "Bolt", 4, "SPELL"),
      entry(4, "Elf", 4, "CREATURE"),
    ]);
    expect(bands.map((b) => b.label)).toEqual(["Creatures", "Spells", "Lands", "Not sorted yet"]);
  });
});
