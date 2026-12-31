// @vitest-environment jsdom

// The owner's choice: the optional sideboard on the page:
// the snapshot's own sideboard and the companions beside the plates, the
// wish's and the companion's windows in their words, and the deck page's
// Sideboard band. The games themselves are the Lab's check-sideboard.py and
// e2e/match-sideboard.spec.ts.

import { geometry as tableSizes } from "../board/geometry";
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Snapshot, SnapshotCard } from "../../match/board";
import type { Decision } from "../../match/decision";
import { EMPTY_MATCH, reduceMatch } from "../../match/state";
import { SIDEBOARD_BAND, bandsOf, type DeckEntryView } from "../../depot/decks";
import { HiddenZoneTray } from "./CardTrays";
import type { Geometry } from "../board/layoutTypes";
import { symbolUrl } from "../card/ManaCost";

const geometry = {
  ...tableSizes({ width: 1920, height: 1080 }),
  play: { x: 0, y: 0, w: 1600, h: 1000 },
  inset: 12,
  height: 1080,
};

function card(id: string, name: string, over: Partial<SnapshotCard> = {}): SnapshotCard {
  return {
    id,
    art: null,
    seat: 1,
    name,
    kind: "spell",
    types: "Sorcery",
    keywords: [],
    tapped: false,
    sick: false,
    ...over,
  } as unknown as SnapshotCard;
}

const board = {
  seat: 1,
  players: [
    { seat: 1, name: "Alice", life: 20, mulligans: 0, counters: [] },
    { seat: 2, name: "Bob", life: 20, mulligans: 0, counters: [] },
  ],
  battlefield: [],
  hand: [],
  stack: [],
} as unknown as Snapshot;

function asking(
  arrange: Record<string, unknown>,
  cards: SnapshotCard[],
  mandatory = false,
): Decision {
  return {
    decisionId: 7,
    kind: "chooseSingleEntityForEffect",
    prompt: "Choose a card",
    mandatory,
    options: cards.map((c) => ({
      actionId: `pick:${c.id}`,
      label: c.name,
      objectId: c.id,
      payable: true,
      cost: null,
    })),
    about: null,
    arrange,
    looking: cards,
  } as unknown as Decision;
}

const tray = (d: Decision) => ({
  decision: d,
  board,
  geometry,
  busy: false,
  artUrl: (a: string) => a,
  onAnswer: vi.fn(),
  onPlan: vi.fn(),
});

const text = (c: Element, sel: string) => c.querySelector(sel)?.textContent ?? null;

describe("the snapshot's sideboard and companions", () => {
  it("keeps your own sideboard and every companion, with the companion flag on a question", () => {
    const state = reduceMatch(EMPTY_MATCH, {
      type: "MATCH_SNAPSHOT",
      state: {
        stateRevision: 1,
        seat: 1,
        players: [],
        battlefield: [],
        hand: [],
        sideboard: [{ id: "card:60", name: "Lava Axe", seat: 1, owner: 1 }],
        companions: [{ id: "card:61", name: "Lurrus of the Dream-Den", seat: 2, owner: 2 }],
      },
    });
    expect(state.board?.sideboard?.map((c) => c.name)).toEqual(["Lava Axe"]);
    expect(state.board?.companions?.map((c) => c.id)).toEqual(["card:61"]);
  });
  it("a board with none has empty lists, not undefined pictures", () => {
    const state = reduceMatch(EMPTY_MATCH, {
      type: "MATCH_SNAPSHOT",
      state: { stateRevision: 1, seat: 1, players: [], battlefield: [], hand: [] },
    });
    expect(state.board?.sideboard).toEqual([]);
    expect(state.board?.companions).toEqual([]);
  });
});

describe("the wish's window (S1 A) and the companion's (S2)", () => {
  it("a wish: choose a card from your sideboard, only you can see these", () => {
    const d = asking({ zone: "sideboard" }, [
      card("card:5", "Lava Axe"),
      card("card:6", "Flame Slash"),
    ]);
    const c = render(<HiddenZoneTray {...tray(d)} />).container;
    expect(text(c, ".gs-win-title")).toBe("Choose a Card from Your Sideboard");
    expect(c.textContent).toContain("Only you can see these");
    expect([...c.querySelectorAll("button")].map((b) => b.textContent)).toContain(
      "Don't Take a Card",
    );
  });
  it("cards from several places: each a picture to click, and never called a library or private", () => {
    const onAnswer = vi.fn();
    const many = Array.from({ length: 9 }, (_, i) => card(`card:${i + 1}`, `Card ${i + 1}`));
    for (const cards of [many.slice(0, 2), many]) {
      const d = asking({ zone: "other" }, cards);
      const c = render(<HiddenZoneTray {...tray(d)} onAnswer={onAnswer} />).container;
      expect(text(c, ".gs-win-title")).not.toMatch(/library/i);
      expect(c.textContent).not.toMatch(/only you can see/i);
      expect(c.querySelectorAll("[data-object-id]").length).toBe(cards.length);
      c.querySelector<HTMLElement>('[data-object-id="card:2"]')!.click();
      expect(onAnswer).toHaveBeenLastCalledWith("pick:card:2");
    }
  });
  it("a companion: Use Lurrus as your companion?, Use Lurrus or Not this game", () => {
    const onAnswer = vi.fn();
    const d = asking({ zone: "sideboard", companion: true }, [
      card("card:61", "Lurrus of the Dream-Den", { kind: "creature" }),
    ]);
    const c = render(<HiddenZoneTray {...tray(d)} onAnswer={onAnswer} />).container;
    expect(text(c, ".gs-win-title")).toBe("Use Lurrus of the Dream-Den As Your Companion?");
    expect(text(c, ".gs-win-from")).toBe("Before the opening hands");
    expect(text(c, ".gs-win-prompt")).toBe(
      "Your deck meets Lurrus of the Dream-Den's condition. It starts outside the game, shown to both players; once per game, pay  any time you could cast a sorcery to put it into your hand.",
    );
    expect(c.querySelector(".gs-win-prompt .bf-pip")!.getAttribute("src")).toBe(symbolUrl("3"));
    const buttons = [...c.querySelectorAll("button")].map((b) => b.textContent);
    expect(buttons).toContain("Not This Game");
    expect(buttons).toContain("Use Lurrus of the Dream-Den");
    c.querySelector<HTMLButtonElement>("[data-companion-use]")!.click();
    expect(onAnswer).toHaveBeenCalledWith("pick:card:61");
  });
  it("never the word for the engine", () => {
    const d = asking({ zone: "sideboard", companion: true }, [
      card("card:61", "Lurrus of the Dream-Den"),
    ]);
    const c = render(<HiddenZoneTray {...tray(d)} />).container;
    expect(c.textContent?.toLowerCase()).not.toContain("forge");
  });
});

describe("the deck page's Sideboard band", () => {
  const entry = (
    lineNumber: number,
    cardName: string,
    over: Partial<DeckEntryView> = {},
  ): DeckEntryView => ({
    lineNumber,
    quantity: 1,
    cardName,
    resolutionStatus: "RESOLVED",
    category: "SPELL",
    ...over,
  });
  it("sideboard cards are their own band, never the deck's", () => {
    const bands = bandsOf([
      entry(1, "Burning Wish"),
      entry(2, "Mountain", { category: "LAND", quantity: 56 }),
      entry(4, "Lava Axe", { sideboard: true, quantity: 2 }),
    ]);
    const side = bands.find((b) => b.label === SIDEBOARD_BAND)!;
    expect(side.count).toBe(2);
    expect(side.entries.map((e) => e.cardName)).toEqual(["Lava Axe"]);
    const spells = bands.find((b) => b.label === "Spells")!;
    expect(spells.entries.map((e) => e.cardName)).toEqual(["Burning Wish"]);
  });
  it("no sideboard, no band", () => {
    expect(bandsOf([entry(1, "Shock")]).some((b) => b.label === SIDEBOARD_BAND)).toBe(false);
  });
});
