// @vitest-environment jsdom

// Spec 0137 — the Deck Depot redesign, in a browser-like page without a
// server: fetch answers as the server would.
//
// F-0137-A: a click (or Enter) anywhere on a row opens that deck; arriving
//           opens none, and no card picture or deck is asked for.
// F-0137-B: Delete is only in the open deck's header, apart from the other
//           buttons, and still asks first.
// F-0137-C (page half): the record the deck list brings is the one drawn.
// F-0137-D: the empty library shows the whole explanation and Link a computer.
// And: "Find a deck" past eight decks; the colors as words and symbols.

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import DecksPage, { FIND_FROM, colorWords, shownBands } from "./DecksPage";
import type { DeckDetail, DeckEntryView, DeckSummary } from "./decks";
import { EMPTY_LOBBY } from "./lobby";
import { forgetKept } from "./kept";

vi.mock("./shell/LobbyConnection", () => ({ useLobbyConnection: () => ({ lobby: EMPTY_LOBBY }) }));
vi.mock("./AuthContext", () => ({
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

const page = () =>
  render(
    <MemoryRouter>
      <DecksPage />
    </MemoryRouter>,
  );

const library = {
  mine: [
    summary("green", "green-deck", { colors: "G", shareCount: 1, wins: 7, losses: 2 }),
    summary("ape", "Ape Pictures", { colors: "RG" }),
  ],
  sharedWithMe: [summary("boros", "Boros Rush", { colors: "WR", ownerDisplayName: "Ash" })],
};

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
});

afterEach(() => {
  forgetKept();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("spec 0137: arriving", () => {
  it("F-0137-A opens no deck by itself: one read of the list, no deck, no card picture", async () => {
    serve({ "/api/decks": () => json(library) });
    page();
    expect(await screen.findByRole("button", { name: "Open green-deck" })).toBeTruthy();
    await settle();
    expect(asked).toEqual(["GET /api/decks"]);
    expect(screen.getByText("Pick a deck from your library")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Cards" })).toBeNull();
    // No card picture is in the page: only deck icons and mana symbols.
    const pictures = [...document.querySelectorAll("img")].map((i) => i.getAttribute("src") ?? "");
    expect(pictures.filter((src) => src.includes("/api/"))).toEqual([]);
  });

  it("titles the page, and groups the library (spec 0140: no counts beside the titles)", async () => {
    serve({ "/api/decks": () => json(library) });
    page();
    expect(await screen.findByRole("button", { name: "Open green-deck" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Deck Depot", level: 1 })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Library" })).toBeTruthy();
    expect(document.querySelector(".pa-page-sub")).toBeNull();
    expect(screen.queryByText("Two decks of yours · one shared with you")).toBeNull();
    expect(screen.queryByLabelText("Three decks")).toBeNull();
    const mine = screen.getByRole("region", { name: "My Decks" });
    expect(within(mine).getAllByRole("listitem")).toHaveLength(2);
    // Spec 0145 (4, 5): the count only on yours (the deck is shared, but the row
    // no longer says so); the count first, then whose, on one shared with you.
    expect(within(mine).getAllByText("60 cards")).toHaveLength(2);
    expect(within(mine).queryByText(/shared with/)).toBeNull();
    const shared = screen.getByRole("region", { name: "Shared with Me" });
    expect(within(shared).getByText("60 cards · shared by Ash")).toBeTruthy();
    expect(within(shared).queryByText(/^from /)).toBeNull();
    // The colors as the board's symbols, said in words.
    expect(within(mine).getByRole("img", { name: "Mono-green" })).toBeTruthy();
    expect(within(shared).getByRole("img", { name: "White and red" })).toBeTruthy();
    // No View or Delete in the list.
    expect(screen.queryByRole("button", { name: /^View/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Delete/ })).toBeNull();
    // "Add a deck": spec 0140 moved it to the top of the library, with How
    // (spec 0145: "How to upload decks").
    expect(
      screen.getByText("New decks come from the Proxic Deck Builder on a linked computer."),
    ).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Link a computer" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "How to upload decks" }));
    expect(screen.getByRole("link", { name: "Link a computer" }).getAttribute("href")).toBe(
      "/account",
    );
  });
});

describe("spec 0140: the Pick a deck view and the Deck Builder box", () => {
  it("F-0140-D: the owner's picture, no deck's icon, before a click; the lead line is gone", async () => {
    serve({ "/api/decks": () => json(library) });
    page();
    expect(await screen.findByRole("button", { name: "Open green-deck" })).toBeTruthy();
    const pick = screen.getByRole("region", { name: "Pick a deck from your library" });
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
    fireEvent.click(await screen.findByRole("button", { name: "Open green-deck" }));
    expect(await screen.findByText("That deck could not be opened")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("It may have been deleted");
    expect(screen.queryByTestId("deck-default-picture")).toBeNull();
  });

  it("F-0140-E: the Deck Builder box is first in the library, with the download link and How to upload decks", async () => {
    serve({ "/api/decks": () => json(library) });
    page();
    expect(await screen.findByRole("button", { name: "Open green-deck" })).toBeTruthy();
    const libraryPanel = screen.getByRole("region", { name: "Library" });
    const box = within(libraryPanel).getByTestId("deck-builder-box");
    // Right under the title row, before the groups.
    expect(box.previousElementSibling!.classList.contains("pa-panel-head")).toBe(true);
    expect(box.nextElementSibling!.classList.contains("pa-library-groups")).toBe(true);
    const get = within(box).getByRole("link", { name: "Get the newest Deck Builder" });
    expect(get.getAttribute("href")).toBe(
      "https://github.com/RudeLeft/Proxic_Deck_Builder/releases/latest",
    );
    expect(get.getAttribute("target")).toBe("_blank");
    expect(get.getAttribute("rel")).toBe("noopener noreferrer");
    expect(get.className).toBe("pa-btn pa-btn-sm pa-btn-second");
    // The sentence on its own line; spec 0145 (6): then two numbered buttons,
    // one under the other, 1 Get the newest Deck Builder, 2 How to upload decks.
    within(box).getByText("New decks come from the Proxic Deck Builder on a linked computer.");
    const steps = [...box.querySelectorAll(".pa-depot-add-step")];
    expect(steps.map((s) => s.querySelector(".pa-depot-step-n")!.textContent)).toEqual(["1", "2"]);
    expect(steps[0]!.contains(get)).toBe(true);
    const how = within(box).getByRole("button", { name: "How to upload decks" });
    expect(steps[1]!.contains(how)).toBe(true);
    expect(within(box).queryByRole("button", { name: "How" })).toBeNull();
    expect(how.getAttribute("aria-expanded")).toBe("false");
    expect(how.textContent).toBe("How to upload decks▾");
    fireEvent.click(how);
    expect(how.getAttribute("aria-expanded")).toBe("true");
    expect(how.textContent).toBe("How to upload decks▴");
    // Opened: three numbered steps, then Link a computer.
    const opened = [...box.querySelectorAll(".pa-depot-steps > li")].map((li) => li.textContent);
    expect(opened).toEqual([
      "Install the Deck Builder on your computer with button 1.",
      "Link your computer, once. On your Account page press Link a computer, then type the code it shows into the Deck Builder’s Proxic Arena Export window.",
      "Send a deck. In the Deck Builder press Proxic Arena Export. The deck lands here, card pictures and tokens included.",
    ]);
    expect(within(box).getByRole("link", { name: "Link a computer" }).getAttribute("href")).toBe(
      "/account",
    );
    expect(within(box).queryByText(/Link your computer once on your Account page/)).toBeNull();
  });
});

describe("spec 0137: opening a deck", () => {
  it("F-0137-A a click on the row opens it, with the gold edge; Enter works as a click", async () => {
    serve({
      "/api/decks": () => json(library),
      "/api/decks/green": () => json(greenDetail),
      "/api/decks/green/shares": () => json({ shares: [], shareCount: 0, candidates: [] }),
    });
    page();
    const row = await screen.findByRole("button", { name: "Open green-deck" });
    // A real button: the keyboard reaches it and Enter or Space presses it.
    expect(row.tagName).toBe("BUTTON");
    expect(row.getAttribute("type")).toBe("button");
    // A click on the row's name (not a button inside it) opens it too.
    fireEvent.click(within(row).getByText("green-deck"));
    expect(await screen.findByRole("heading", { name: "green-deck", level: 2 })).toBeTruthy();
    expect(row.getAttribute("aria-pressed")).toBe("true");
    expect(row.className).toContain("pa-deck-row-open");
    expect(asked).toContain("GET /api/decks/green");
  });

  it("draws the header: colors, the stats bar with the type strip and the record", async () => {
    serve({
      "/api/decks": () => json(library),
      "/api/decks/green": () => json(greenDetail),
      "/api/decks/green/shares": () => json({ shares: [], shareCount: 0, candidates: [] }),
    });
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Open green-deck" }));
    const hero = await screen.findByRole("region", { name: "green-deck" });
    // Spec 0145 (3): the mana symbols only, said in words to a screen reader.
    expect(within(hero).queryByText(/Open Format/)).toBeNull();
    expect(within(hero).queryByText("Mono-green")).toBeNull();
    expect(within(hero).getByRole("img", { name: "Mono-green" })).toBeTruthy();
    // Spec 0140 (1): "Your deck" is gone; the date stays.
    expect(within(hero).getByText("Sent Nov 28")).toBeTruthy();
    expect(within(hero).queryByText(/Your deck/)).toBeNull();
    expect(within(hero).getByText("Lands 24 · Creatures 24 · Spells 12")).toBeTruthy();
    expect(within(hero).getByText("Different")).toBeTruthy();
    // F-0137-C, the page's half: the record the list brought.
    expect(within(hero).getByLabelText("Seven wins, two losses").textContent).toBe("72");
    // Sharing on one line, under the header.
    expect(await within(hero).findByRole("heading", { name: "Shared with" })).toBeTruthy();
    // Sections: creatures first (canvas 3), each with its count and the coin.
    const cards = screen.getByRole("region", { name: "Cards" });
    const groups = within(cards).getAllByRole("group", { name: / cards$/ });
    expect(groups.map((g) => g.getAttribute("aria-label"))).toEqual([
      "Creatures, 24 cards",
      "Spells, 12 cards",
      "Lands, 24 cards",
    ]);
    expect(within(cards).getAllByLabelText("24 copies")).toHaveLength(2);
  });

  it("a deck never played shows 0 and 0", async () => {
    serve({
      "/api/decks": () => json(library),
      "/api/decks/ape": () => json({ ...greenDetail, deckId: "ape", displayName: "Ape Pictures" }),
      "/api/decks/ape/shares": () => json({ shares: [], shareCount: 0, candidates: [] }),
    });
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Open Ape Pictures" }));
    expect(await screen.findByLabelText("No wins, no losses")).toBeTruthy();
  });
});

describe("spec 0137: Delete moves into the open deck's header", () => {
  it("F-0137-B is in the header only, set apart, asks first, and Keep keeps", async () => {
    serve({
      "/api/decks": () => json(library),
      "/api/decks/green": () => json(greenDetail),
      "/api/decks/green/shares": () => json({ shares: [], shareCount: 0, candidates: [] }),
      "DELETE /api/decks/green": () => Promise.resolve(new Response(null, { status: 204 })),
    });
    page();
    fireEvent.click(await screen.findByRole("button", { name: "Open green-deck" }));
    await screen.findByRole("heading", { name: "green-deck", level: 2 });
    const remove = screen.getByRole("button", { name: "Delete deck" });
    // Not in the library.
    expect(
      within(screen.getByRole("region", { name: "My Decks" })).queryByRole("button", {
        name: /Delete/,
      }),
    ).toBeNull();
    // Last of the header's buttons, apart from Rename and Change icon.
    const actions = remove.parentElement!;
    const labels = [...actions.querySelectorAll("button")].map((b) => b.textContent);
    expect(labels).toEqual(["Rename", "Change icon", "Delete deck"]);
    expect(remove.className).toContain("pa-btn-danger");
    expect(remove.className).toContain("pa-deck-delete");

    fireEvent.click(remove);
    const ask = screen.getByRole("alert");
    expect(ask.textContent).toContain("Delete green-deck?");
    expect(ask.textContent).toContain("can’t be undone");
    fireEvent.click(within(ask).getByRole("button", { name: "Keep" }));
    expect(asked.some((a) => a.startsWith("DELETE"))).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Delete deck" }));
    serve({
      "/api/decks": () => json({ ...library, mine: library.mine.slice(1) }),
      "DELETE /api/decks/green": () => Promise.resolve(new Response(null, { status: 204 })),
    });
    fireEvent.click(within(screen.getByRole("alert")).getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("Pick a deck from your library")).toBeTruthy();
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
    fireEvent.click(await screen.findByRole("button", { name: "Open Boros Rush" }));
    await screen.findByRole("heading", { name: "Boros Rush", level: 2 });
    // Spec 0140 (1): no "From Ash" beside the title (the row still says it).
    expect(screen.getByText("Sent Nov 28")).toBeTruthy();
    expect(screen.queryByText(/^From Ash/)).toBeNull();
    expect(screen.queryByRole("button", { name: /Delete|Rename|Change icon/ })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Shared with" })).toBeNull();
    expect(asked).not.toContain("GET /api/decks/boros/shares");
  });
});

describe("spec 0137: an empty library, and many decks", () => {
  it("F-0137-D no decks at all: the whole explanation and Link a computer", async () => {
    serve({ "/api/decks": () => json({ mine: [], sharedWithMe: [] }) });
    page();
    expect(await screen.findByRole("heading", { name: "Your library is empty" })).toBeTruthy();
    expect(screen.getByText("Decks come from the Proxic Deck Builder.")).toBeTruthy();
    // The Deck Builder's button is "Proxic Arena Export" (owner 2026-12-06).
    expect(screen.getByText(/Link your computer once on your Account page/).textContent).toBe(
      "Link your computer once on your Account page. After that, the Deck Builder’s Proxic Arena Export button sends a deck here with its card pictures and tokens.",
    );
    expect(screen.getByRole("link", { name: "Link a computer" }).getAttribute("href")).toBe(
      "/account",
    );
    // Spec 0140 (1, 6): no count line; the download link as well.
    expect(screen.queryByText("No decks yet")).toBeNull();
    const get = screen.getByRole("link", { name: "Get the newest Deck Builder" });
    expect(get.getAttribute("href")).toBe(
      "https://github.com/RudeLeft/Proxic_Deck_Builder/releases/latest",
    );
    expect(get.getAttribute("target")).toBe("_blank");
    expect(get.getAttribute("rel")).toBe("noopener noreferrer");
    // Not the one-line form as well.
    expect(screen.queryByRole("button", { name: "How to upload decks" })).toBeNull();
    expect(screen.getByText("Nobody has shared a deck with you.")).toBeTruthy();
  });

  it(`shows "Find a deck" only past ${FIND_FROM} decks, and it narrows both groups`, async () => {
    const eight = Array.from({ length: FIND_FROM }, (_, i) => summary(`d${i}`, `Deck ${i}`));
    serve({ "/api/decks": () => json({ mine: eight, sharedWithMe: [] }) });
    const first = page();
    await screen.findByRole("button", { name: "Open Deck 0" });
    expect(screen.queryByLabelText("Find a deck")).toBeNull();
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
    const find = await screen.findByLabelText("Find a deck");
    fireEvent.change(find, { target: { value: "mill" } });
    expect(screen.getAllByRole("button", { name: /^Open / }).map((b) => b.textContent)).toEqual([
      expect.stringContaining("Mill Town"),
    ]);
    expect(screen.getByText("None shared with you by that name.")).toBeTruthy();
  });
});

describe("spec 0137: words", () => {
  it("names a deck's colors", () => {
    expect(colorWords("G")).toBe("Mono-green");
    expect(colorWords("WU")).toBe("White and blue");
    expect(colorWords("BRG")).toBe("Three colors");
    expect(colorWords("WUBRG")).toBe("Five colors");
    expect(colorWords("")).toBe("Colorless");
    expect(colorWords(null)).toBeNull();
  });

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
