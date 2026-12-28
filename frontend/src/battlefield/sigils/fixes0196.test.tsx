// @vitest-environment jsdom

// Spec 0196 (Phase 12 Standard 6; the approved sigil sheet's "Chosen colour,
// type or name") -- a card that named a card keeps showing the name, on the
// same bone "chosen" sigil as a chosen colour and type (spec 0186).
//
// F-0196-A  the wire's `chosenNames`: only non-empty strings kept.
// F-0196-B  the chosen sigil's words carry the name(s) after any colour and
//           type ("Chosen: Grim Lavamancer"); bone, group 5; one sigil.
// F-0196-C  through the real snapshot path to the card's left column, with
//           its pointing note.
// F-0196-D  the close-up's "Sigils on this card" (the mark key) lists the
//           game's states with their words: the chosen name, and goaded
//           named for the viewer ("you").

import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board } from "../board/Board";
import { cardSigils } from "../card/closeUpLines";
import { columnSigils } from "./marks";
import { RIM_COLOUR, SIGILS } from "./sigils";
import { stateMarks } from "./states";
import { asStates } from "../../cards/cardStates";
import type { Snapshot } from "../../match/board";
import { EMPTY_MATCH, reduceMatch } from "../../match/state";
import { tableCards } from "../board/tableCards";
import { Inspect } from "../windows/Inspect";

const size = { width: 1920, height: 1080 };
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(size.width);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(size.height);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.querySelectorAll(".gs-popouts").forEach((h) => h.remove());
});

const needle = {
  id: "card:70",
  seat: 2,
  owner: 2,
  name: "Pithing Needle",
  kind: "artifact",
  types: "Artifact",
  power: null,
  toughness: null,
  tapped: false,
  faceDown: false,
  known: true,
  states: { chosenNames: ["Grim Lavamancer"] },
};

function snapshot(battlefield: Record<string, unknown>[]): Snapshot {
  return reduceMatch(EMPTY_MATCH, {
    type: "MATCH_SNAPSHOT",
    state: {
      stateRevision: 1,
      gameEpoch: 1,
      turn: 4,
      phase: "MAIN1",
      activeSeat: 1,
      seat: 1,
      players: [
        { seat: 1, name: "Alice", life: 20, handCount: 0, libraryCount: 50 },
        { seat: 2, name: "Pat", life: 20, handCount: 3, libraryCount: 50 },
      ],
      battlefield,
      hand: [],
      graveyard: [],
      exile: [],
      stack: [],
    },
  }).board!;
}

describe("F-0196-A · the wire's chosen names", () => {
  it("keeps the names, drops anything else", () => {
    expect(asStates({ chosenNames: ["Grim Lavamancer", 3, "", "Lightning Bolt"] })).toEqual({
      chosenNames: ["Grim Lavamancer", "Lightning Bolt"],
    });
    expect(asStates({ chosenNames: [] })).toBeUndefined();
    expect(asStates({ chosenNames: "Grim Lavamancer" })).toBeUndefined();
  });
});

describe("F-0196-B · the chosen sigil says the name", () => {
  it("one bone sigil, group 5, the name after colour and type", () => {
    const one = stateMarks({ chosenNames: ["Grim Lavamancer"] });
    expect(one.map((m) => [m.sigil, m.words, m.meaning])).toEqual([
      ["chosen", "Chosen: Grim Lavamancer", "The choice made for it."],
    ]);
    expect(SIGILS.chosen.group).toBe(5);
    expect(RIM_COLOUR[SIGILS.chosen.rim]).toBe(RIM_COLOUR.bone);
    const all = stateMarks({
      chosenColors: ["Red"],
      chosenType: "Elf",
      chosenNames: ["Counterspell", "Lightning Bolt"],
    });
    expect(all.length).toBe(1);
    expect(all[0]!.words).toBe("Chosen: red, Elf, Counterspell and Lightning Bolt");
    // The name stays as the game spelled it (never lower-cased like a colour).
    expect(stateMarks({ chosenNames: ["Æther Vial"] })[0]!.words).toBe("Chosen: Æther Vial");
  });

  it("in the column's fixed order, with the other what-it-is sigils", () => {
    const marks = columnSigils({
      keywords: [],
      states: { chosenNames: ["Grim Lavamancer"], classLevel: 2 },
    });
    expect(marks.map((m) => m.sigil)).toEqual(["classlevel", "chosen"]);
  });
});

describe("F-0196-C · from the wire to the card", () => {
  it("the snapshot's chosen name reaches the left column and its note", () => {
    const cards = tableCards(snapshot([needle]), null);
    const c = render(
      <Board battlefield={cards} hand={[]} viewerSeat={1} artUrl={(x) => x} />,
    ).container;
    const notes = [
      ...c.querySelectorAll<HTMLElement>('button[data-object-id="card:70"] .bf-badge-at'),
    ].map((e) => e.dataset.note);
    expect(notes).toContain("Chosen: Grim Lavamancer");
  });
});

describe("F-0196-D · the close-up's mark key lists the game's states", () => {
  const snap = snapshot([
    needle,
    {
      id: "card:71",
      seat: 2,
      owner: 2,
      name: "Grizzly Bears",
      kind: "creature",
      types: "Creature — Bear",
      power: 2,
      toughness: 2,
      tapped: false,
      faceDown: false,
      known: true,
      states: { goadedBy: [1] },
    },
  ]);
  const of = (id: string) => snap.battlefield.find((c) => c.id === id)!;

  it("cardSigils: the chosen name, and goaded by you", () => {
    expect(cardSigils(of("card:70"), snap, 1).map((m) => m.words)).toEqual([
      "Chosen: Grim Lavamancer",
    ]);
    expect(cardSigils(of("card:71"), snap, 1).map((m) => m.words)).toEqual(["Goaded by you"]);
    expect(cardSigils(of("card:71"), snap, 2).map((m) => m.words)).toEqual(["Goaded by Alice"]);
  });

  const open = (id: string, name: string) =>
    render(
      <Inspect
        card={of(id)}
        name={name}
        costNow={null}
        artUrl={(a) => `/p/${a}`}
        board={snap}
        mySeat={1}
        onClose={vi.fn()}
      />,
    ).container;

  it("drawn: the line under 'Sigils on this card'", () => {
    const c = open("card:70", "Pithing Needle");
    const line = c.querySelector('[data-sigil-key="state:chosen"]');
    expect(line?.textContent).toContain("Chosen: Grim Lavamancer");
    expect(line?.textContent).toContain("The choice made for it.");
    expect(line?.querySelector('[data-sigil="chosen"]')?.getAttribute("data-rim")).toBe("bone");
    // The close-up's viewer is "you" in a state's words.
    const goaded = open("card:71", "Grizzly Bears").querySelector(
      '[data-sigil-key="state:goaded"]',
    );
    expect(goaded?.textContent).toContain("Goaded by you");
  });
});
