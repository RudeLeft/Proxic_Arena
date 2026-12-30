// @vitest-environment jsdom

// A Commander deck in the Deck Builder: its box over the list, cards that may
// not be in it kept out, and the crown on a line. The deck column against a
// stand-in for the server's check.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { json } from "../testing/test-page";
import { DeckColumn, type Adder } from "./BuilderDeck";
import { deckLines, deckToText, type ReadList } from "./decklists";
import type { WorkingLine } from "./workingDecks";

/** What the server knows of a card: its colors, and who it can lead with. */
const LEADERS: Record<string, { colors: string; beside?: string; rules?: string }> = {
  "Krenko, Mob Boss": { colors: "R" },
  "Lurrus of the Dream-Den": { colors: "WB", rules: "companion — each permanent card" },
  "Tymna the Weaver": { colors: "WB", beside: "Thrasios, Triton Hero" },
  "Thrasios, Triton Hero": { colors: "UG", beside: "Tymna the Weaver" },
};
const BANNED = ["Black Lotus"];

const line = (quantity: number, cardName: string, commander = false): WorkingLine => ({
  quantity,
  cardName,
  setCode: "TST",
  collectorNumber: "1",
  sideboard: false,
  commander,
});

let lines: WorkingLine[];
let format: string | null;
let checked: boolean;
let adder: Adder;

const reasonsOf = (sent: WorkingLine[]) =>
  sent.flatMap((l, i) => {
    if (BANNED.includes(l.cardName))
      return [{ text: `${l.cardName} is banned in Commander.`, stops: true, lines: [i] }];
    return l.quantity > 1 && l.cardName !== "Mountain"
      ? [
          {
            text: `${l.cardName}: ${l.quantity} copies. Commander allows 1.`,
            stops: true,
            lines: [i],
          },
        ]
      : [];
  });
const check = (sent: WorkingLine[]) => {
  const first = sent.filter((l) => l.commander);
  return {
    checked,
    reasons: reasonsOf(sent),
    format: format && {
      ...{ name: "Commander", notes: [], gameChangers: [] },
      problems: reasonsOf(sent).map((r) => r.text),
    },
    cards: sent.map((l) => {
      const lead = LEADERS[l.cardName];
      return {
        ...{ printingId: "p", manaCost: "", cmc: 1, category: "SPELL", typeLine: "", layout: null },
        ...{ foldedRules: lead?.rules ?? "", section: null },
        commander: {
          colors: lead?.colors ?? "",
          leads: !!lead,
          beside: first.length === 1 && lead?.beside === first[0]!.cardName,
          pairs: !!lead?.beside,
        },
      };
    }),
    sideboardLeftOut: false,
    brought: [],
  };
};

const settle = () =>
  act(async () => {
    for (let i = 0; i < 12; i++) await new Promise((done) => setTimeout(done));
  });
const open = async () => {
  adder = { decks: new Map(), waiting: [] };
  render(
    <MemoryRouter>
      <DeckColumn
        id="w1"
        onChanged={() => Promise.resolve()}
        adder={adder}
        compared={new Set()}
        onCompare={() => {}}
        formats={[["commander", "Commander"]]}
      />
    </MemoryRouter>,
  );
  await settle();
};
const add = async (cardName: string) => {
  adder.decks.get("w1")!.add(line(1, cardName));
  await settle();
};
const box = () => document.querySelector(".pa-command-box")?.textContent;
const list = () =>
  [...document.querySelectorAll(".pa-builder-line")].map(
    (l) =>
      `${l.querySelector(".pa-builder-qty")!.textContent} ${l.querySelector(".pa-builder-card")!.textContent}`,
  );
const crown = async (cardName: string) => {
  fireEvent.mouseEnter(
    screen.getByText(cardName, { selector: ".pa-builder-card" }).closest(".pa-builder-line")!,
  );
  fireEvent.click(screen.getByText(/Make it the/).closest("button")!);
  await settle();
};

beforeEach(() => {
  lines = [];
  format = "commander";
  checked = true;
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => {
      const sent = init?.body
        ? (JSON.parse(init.body as string) as { lines: WorkingLine[] })
        : null;
      if (url.endsWith("/check")) return json(check(sent!.lines));
      if (url.endsWith("/lines")) return json({ revision: 1, changed: 0, waits: [] });
      if (url.endsWith("/format")) return json({});
      if (url.endsWith("/put"))
        return json(
          { detail: "Not a Commander deck", problems: reasonsOf(lines).map((r) => r.text) },
          422,
        );
      return json({
        ...{ workingDeckId: "w1", displayName: "Mine", revision: 0, lines, origin: null },
        ...{ changed: 0, waits: [], format: format && { key: format, name: "Commander" } },
      });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the commander's box", () => {
  it("is not there for any other deck", async () => {
    format = null;
    lines = [line(4, "Black Lotus")];
    await open();
    expect(box()).toBeUndefined();
  });

  it("empty, it says what to do, and the first card that can lead fills it", async () => {
    await open();
    expect(box()).toContain("Choose Your Commander");
    await add("Mountain");
    await add("Krenko, Mob Boss");
    expect(box()).toContain("Krenko, Mob Boss");
    expect(box()).toContain("2 of 100 cards");
    expect(list()).toEqual(["1 Mountain"]);
  });

  it("a card that may not be in the deck is not added, and the box says why", async () => {
    lines = [line(1, "Krenko, Mob Boss", true), line(1, "Sol Ring")];
    await open();
    await add("Black Lotus");
    expect(box()).toBe("Black Lotus was not addedIt is banned in Commander.");
    await add("Sol Ring");
    expect(box()).toBe("Sol Ring was not added2 copies. Commander allows 1.");
    expect(list()).toEqual(["1 Sol Ring"]);
    await add("Mountain");
    await add("Mountain");
    expect(box()).toContain("4 of 100 cards");
    expect(list()).toEqual(["2 Mountain", "1 Sol Ring"]);
  });

  it("a card that could not be checked is not added", async () => {
    lines = [line(1, "Krenko, Mob Boss", true)];
    checked = false;
    await open();
    await add("Mountain");
    expect(box()).toBe("Mountain was not addedIt could not be checked. Try again.");
    expect(list()).toEqual([]);
  });

  it("a card with the companion ability may lead, or wait in the sideboard", async () => {
    lines = [
      line(1, "Krenko, Mob Boss", true),
      line(1, "Lurrus of the Dream-Den"),
      line(1, "Tymna the Weaver"),
    ];
    await open();
    const offered = (cardName: string) => {
      fireEvent.mouseEnter(
        screen.getByText(cardName, { selector: ".pa-builder-card" }).closest(".pa-builder-line")!,
      );
      return [...document.querySelectorAll(".pa-builder-tip")].map((t) => t.textContent);
    };
    expect(offered("Tymna the Weaver")).not.toContain("Move to sideboard");
    expect(offered("Lurrus of the Dream-Den")).toEqual(
      expect.arrayContaining(["Make it the commander", "Move to sideboard"]),
    );
  });

  it("what is wrong is listed once, in Commander Check, which a refused deck opens", async () => {
    lines = [line(1, "Krenko, Mob Boss", true), line(2, "Sol Ring")];
    await open();
    const times = () => document.body.textContent.split("Commander allows 1.").length - 1;
    expect(screen.getByText(/Commander Check/).closest("button")!.textContent).toContain(
      "1 to fix",
    );
    expect(times()).toBe(0);
    fireEvent.click(screen.getByText("Put in Deck Depot"));
    await settle();
    expect(document.body.textContent).toContain("Mine was not put in Deck Depot.");
    expect(document.querySelector(".pa-builder-drawer")!.textContent).toContain(
      "Sol Ring: 2 copies. Commander allows 1.",
    );
    expect(times()).toBe(1);
  });

  it("the crown puts a second commander beside the first, or takes its place", async () => {
    lines = [
      line(1, "Tymna the Weaver", true),
      line(1, "Thrasios, Triton Hero"),
      line(1, "Krenko, Mob Boss"),
    ];
    await open();
    expect(box()).toContain("A second commander can lead with it.");
    await crown("Thrasios, Triton Hero");
    expect(box()).toContain("Tymna the WeaverThrasios, Triton Hero");
    expect(list()).toEqual(["1 Krenko, Mob Boss"]);
    await crown("Krenko, Mob Boss");
    expect(box()).toContain("Krenko, Mob Boss");
    expect(list()).toEqual(["1 Thrasios, Triton Hero", "1 Tymna the Weaver"]);
    fireEvent.click(screen.getByText("Change"));
    await settle();
    expect(box()).toContain("Choose Your Commander");
    expect(list()).toHaveLength(3);
  });
});

it("a list keeps its commander, in and out", () => {
  const printing = {
    id: "p",
    set: "tst",
    number: "1",
    lang: "en",
    released: null,
    hasPicture: true,
  };
  const read = {
    lines: [
      { line: 1, quantity: 1, board: "commander", printing: { ...printing, name: "Krenko" } },
      { line: 3, quantity: 99, board: "main", printing: { ...printing, name: "Mountain" } },
    ],
  } as unknown as ReadList;
  const made = deckLines(read);
  expect(made.map((l) => Boolean(l.commander))).toEqual([true, false]);
  expect(
    deckToText(
      "Goblins",
      "commander",
      made.map((l) => ({ line: l, section: null })),
    ).split("\r\n"),
  ).toEqual([
    "// Goblins (commander)",
    "",
    "Commander",
    "1 Krenko (TST) 1",
    "",
    "Deck",
    "99 Mountain (TST) 1",
    "",
  ]);
});
