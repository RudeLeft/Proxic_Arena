// @vitest-environment jsdom

// Spec 0197 (Phase 12 Decision 69, Canvas 23) -- five more card statuses as
// bone sigils in the left column, each with its close-up line:
//
// F-0197-A  the wire: `solved`, `harnessed`, `protector` (a seat) and
//           `onceOnly` ({kind, text, used}) kept to their shapes.
// F-0197-B  the four new sigils: group 5, bone, a state, their own emblem
//           (Canvas 23's pictures), after saddled in the column's order.
// F-0197-C  exhaust / power-up used: one sigil per card, its title naming
//           the kind, its line naming the spent ability (and any still
//           ready), a number when two are spent; none while none is spent.
// F-0197-D  a battle's protector: "Protected by you" / "Protected by Pat",
//           the other player's name in their words' colour, in the note and
//           the close-up.
// F-0197-E  from the wire to the board and the close-up: each drawn, with
//           its words.

import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board } from "../board/Board";
import { cardSigils } from "../card/closeUpLines";
import { columnSigils } from "./marks";
import { EMBLEMS } from "./sigilEmblems";
import { RIM_COLOUR, SIGIL_ORDER, SIGILS } from "./sigils";
import { stateMarks, type StatePeople } from "./states";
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

const people = (viewer: number): StatePeople => ({
  viewer,
  owner: 1,
  controller: 1,
  names: { 1: "Alice", 2: "Pat" },
});
const RACER = "{3}{R}: Put two +1/+1 counters on this creature.";

describe("F-0197-A · the wire", () => {
  it("keeps the five shapes, drops anything else", () => {
    expect(
      asStates({
        solved: true,
        harnessed: true,
        protector: 2,
        onceOnly: [
          { kind: "exhaust", text: RACER, used: true },
          { kind: "powerUp", text: "{2}: Scry 1.", used: false },
          { kind: "boast", text: "x", used: true },
          { kind: "exhaust", text: 3, used: true },
          { kind: "exhaust", text: "y" },
        ],
      }),
    ).toEqual({
      solved: true,
      harnessed: true,
      protector: 2,
      onceOnly: [
        { kind: "exhaust", text: RACER, used: true },
        { kind: "powerUp", text: "{2}: Scry 1.", used: false },
      ],
    });
    expect(asStates({ solved: "yes", protector: "Pat", onceOnly: [] })).toBeUndefined();
  });
});

describe("F-0197-B · four bone sigils with Canvas 23's emblems", () => {
  it("group 5, bone, a state, drawn, after saddled", () => {
    for (const id of ["casesolved", "harnessed", "used", "protector"] as const) {
      expect(SIGILS[id].group).toBe(5);
      expect(RIM_COLOUR[SIGILS[id].rim]).toBe(RIM_COLOUR.bone);
      expect(SIGILS[id].is).toBe("state");
      expect(EMBLEMS[id]).toBeTruthy();
      expect(SIGIL_ORDER.indexOf(id)).toBeGreaterThan(SIGIL_ORDER.indexOf("saddled"));
    }
    const marks = columnSigils({
      keywords: ["Trample"],
      states: {
        protector: 2,
        onceOnly: [{ kind: "exhaust", text: RACER, used: true }],
        harnessed: true,
        solved: true,
        chosenType: "Elf",
      },
    });
    expect(marks.map((m) => m.sigil)).toEqual([
      "trample",
      "chosen",
      "casesolved",
      "harnessed",
      "used",
      "protector",
    ]);
  });

  it("Case solved and harnessed say what they turn on", () => {
    expect(stateMarks({ solved: true }).map((m) => [m.words, m.meaning])).toEqual([
      ["Case solved", 'Its "Solved" ability works for the rest of the game.'],
    ]);
    expect(stateMarks({ harnessed: true }).map((m) => [m.words, m.meaning])).toEqual([
      ["Harnessed", "Its ∞ ability works for the rest of the game."],
    ]);
  });
});

describe("F-0197-C · exhaust and power-up used", () => {
  it("one spent: its kind and its ability", () => {
    const [m] = stateMarks({ onceOnly: [{ kind: "exhaust", text: RACER, used: true }] });
    expect([m!.sigil, m!.words, m!.meaning, m!.n]).toEqual([
      "used",
      "Exhaust used",
      `${RACER} It can't be used again.`,
      undefined,
    ]);
    const [p] = stateMarks({ onceOnly: [{ kind: "powerUp", text: "{5}{U}: Grow", used: true }] });
    expect([p!.words, p!.meaning]).toEqual([
      "Power-up used",
      "{5}{U}: Grow. It can't be used again.",
    ]);
  });

  it("one per card: the one still ready named, two spent counted", () => {
    const hauler = (a: boolean, b: boolean) =>
      stateMarks({
        onceOnly: [
          { kind: "exhaust", text: "{2}: Draw a card.", used: a },
          { kind: "exhaust", text: "{4}: It gets +3/+3 until end of turn.", used: b },
        ],
      });
    expect(hauler(true, false).map((m) => m.meaning)).toEqual([
      "{2}: Draw a card. It can't be used again. The {4} one is not used yet.",
    ]);
    const both = hauler(true, true);
    expect(both.length).toBe(1);
    expect(both[0]!.n).toBe(2);
    expect(both[0]!.meaning).toBe(
      "{2}: Draw a card. {4}: It gets +3/+3 until end of turn. They can't be used again.",
    );
    expect(hauler(false, false)).toEqual([]);
    expect(
      stateMarks({
        onceOnly: [
          { kind: "exhaust", text: "{1}: A.", used: true },
          { kind: "powerUp", text: "{2}: B.", used: true },
        ],
      })[0]!.words,
    ).toBe("Exhaust and power-up used");
  });
});

describe("F-0197-D · a battle's protector", () => {
  it("you, or the other player's name in their colour", () => {
    const mine = stateMarks({ protector: 1 }, people(1))[0]!;
    expect([mine.sigil, mine.words, mine.meaning, mine.theirs]).toEqual([
      "protector",
      "Protected by you",
      "You defend it.",
      undefined,
    ]);
    const theirs = stateMarks({ protector: 2 }, people(1))[0]!;
    expect([theirs.words, theirs.meaning, theirs.theirs]).toEqual([
      "Protected by Pat",
      "Pat defends it.",
      "Pat",
    ]);
  });
});

describe("F-0197-E · from the wire to the board and the close-up", () => {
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
  const permanent = (id: string, name: string, states: Record<string, unknown>) => ({
    id,
    seat: 1,
    owner: 1,
    name,
    kind: "enchantment",
    types: "Enchantment",
    power: null,
    toughness: null,
    tapped: false,
    faceDown: false,
    known: true,
    states,
  });
  const snap = snapshot([
    permanent("card:80", "Case of the Locked Hothouse", { solved: true }),
    permanent("card:81", "The Mind Stone", { harnessed: true }),
    permanent("card:82", "Greasewrench Goblin", {
      onceOnly: [{ kind: "exhaust", text: "{2}{R}: Discard up to two cards.", used: true }],
    }),
    permanent("card:83", "Invasion of Ravnica", { protector: 2 }),
  ]);

  it("each sigil drawn on its card, bone, with its note", () => {
    const c = render(
      <Board battlefield={tableCards(snap, null)} hand={[]} viewerSeat={1} artUrl={(x) => x} />,
    ).container;
    const at = (id: string, sigil: string) =>
      c.querySelector<HTMLElement>(`button[data-object-id="${id}"] [data-sigil="${sigil}"]`);
    for (const [id, sigil, note] of [
      ["card:80", "casesolved", "Case solved"],
      ["card:81", "harnessed", "Harnessed"],
      ["card:82", "used", "Exhaust used"],
      ["card:83", "protector", "Protected by Pat"],
    ] as const) {
      const el = at(id, sigil);
      expect(el, sigil).not.toBeNull();
      expect(el!.dataset.rim).toBe("bone");
      expect(el!.closest<HTMLElement>(".bf-badge-at")?.dataset.note).toBe(note);
    }
  });

  it("the close-up line for each, the protector's name in their colour", () => {
    const of = (id: string) => snap.battlefield.find((c) => c.id === id)!;
    expect(cardSigils(of("card:82"), snap, 1).map((m) => `${m.words}. ${m.meaning}`)).toEqual([
      "Exhaust used. {2}{R}: Discard up to two cards. It can't be used again.",
    ]);
    const c = render(
      <Inspect
        card={of("card:83")}
        name="Invasion of Ravnica"
        costNow={null}
        artUrl={(a) => `/p/${a}`}
        board={snap}
        mySeat={1}
        onClose={vi.fn()}
      />,
    ).container;
    const line = c.querySelector('[data-sigil-key="state:protector"]');
    expect(line?.textContent).toContain("Protected by Pat. Pat defends it.");
    expect([...line!.querySelectorAll(".bf-said-theirs")].map((e) => e.textContent)).toEqual([
      "Pat",
      "Pat",
    ]);
    expect(line?.querySelector('[data-sigil="protector"]')?.getAttribute("data-rim")).toBe("bone");
    for (const [id, words] of [
      ["card:80", 'Case solved. Its "Solved" ability works for the rest of the game.'],
      ["card:81", "Harnessed. Its ∞ ability works for the rest of the game."],
    ] as const)
      expect(cardSigils(of(id), snap, 1).map((m) => `${m.words}. ${m.meaning}`)).toEqual([words]);
  });
});
