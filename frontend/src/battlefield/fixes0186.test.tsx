// @vitest-environment jsdom

// Spec 0186 (Phase 12 Standard 6 step e; Decisions 49-52) -- the states the
// game now sends, as state sigils, and the blue block clasp.
//
// F-0186-A  can't attack / can't block (both: one "can't attack or block"),
//           must attack, must be blocked: crimson, group 3, from `states`.
// F-0186-B  goaded names who goaded it ("you" for the viewer); detained,
//           doesn't untap (next / always), exerted.
// F-0186-C  borrowed (D8c, sigil only): crimson, its note naming the owner and
//           how long, from the game's words only; "Yours" for the controller,
//           the controller's name for the owner; nothing invented when the
//           game named no duration.
// F-0186-D  monstrous, renowned, suspected, saddled, Class level (its number
//           on the sigil), chosen colour / type, leaves at end of turn: bone,
//           group 5, in the column's fixed order.
// F-0186-E  from the wire to the board: the snapshot's `states` (only known
//           shapes kept) reach the card's left column with the owner's name,
//           through the real snapshot path; a face-down card's public ward.
// F-0186-G  the clasp: replaced by spec 0188's blue tether (F-0188-A/B in
//           Board.test.tsx, fixes0066 / fixes0069).

import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Board } from "./Board";
import { CardBadges } from "./CardBadges";
import { columnSigils } from "./marks";
import { RIM_COLOUR, SIGILS } from "./sigils";
import { borrowedFor, stateMarks, type StatePeople } from "./states";
import { asStates } from "../cardStates";
import { EMPTY_MATCH, reduceMatch, type Snapshot } from "../match";
import { tableCards } from "./fromSnapshot";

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

const people = (viewer: number, owner: number, controller: number): StatePeople => ({
  viewer,
  owner,
  controller,
  names: { 1: "Alice", 2: "Pat" },
});
const ids = (states: Parameters<typeof stateMarks>[0], p?: StatePeople) =>
  stateMarks(states, p).map((m) => m.sigil);
const room = { pile: false, mana: false, state: false, zzz: false };

describe("F-0186-A · can't / must, crimson", () => {
  it("can't attack, can't block, both as one; must attack; lure's kinds", () => {
    expect(ids({ cantAttack: true })).toEqual(["noattack"]);
    expect(ids({ cantBlock: true })).toEqual(["noblock"]);
    expect(ids({ cantAttack: true, cantBlock: true })).toEqual(["noboth"]);
    expect(ids({ mustAttack: true })).toEqual(["mustattack"]);
    const lure = stateMarks({ lure: "all" })[0]!;
    expect(lure.sigil).toBe("lure");
    expect(lure.meaning).toBe("All creatures able to block it do so.");
    expect(stateMarks({ lure: "two" })[0]!.meaning).toBe(
      "It must be blocked by two or more creatures if able.",
    );
    for (const id of ["noattack", "noblock", "noboth", "mustattack", "lure"] as const) {
      expect(SIGILS[id].group).toBe(3);
      expect(RIM_COLOUR[SIGILS[id].rim]).toBe(RIM_COLOUR.crimson);
    }
    expect(stateMarks(undefined)).toEqual([]);
  });
});

describe("F-0186-B · goaded, detained, doesn't untap, exerted", () => {
  it("goaded names who did it, 'you' for the viewer", () => {
    const them = stateMarks({ goadedBy: [2] }, people(1, 1, 1))[0]!;
    expect(them.sigil).toBe("goaded");
    expect(them.words).toBe("Goaded by Pat");
    expect(them.meaning).toBe(
      "It attacks each combat if able, and attacks a player other than Pat if able.",
    );
    expect(stateMarks({ goadedBy: [1] }, people(1, 2, 2))[0]!.words).toBe("Goaded by you");
  });
  it("detained; doesn't untap next or always; exerted", () => {
    expect(ids({ detained: true, exerted: true })).toEqual(["detained", "exerted"]);
    expect(stateMarks({ noUntap: "next" })[0]!.meaning).toBe(
      "It doesn't untap during its controller's next untap step.",
    );
    expect(stateMarks({ noUntap: "always" })[0]!.meaning).toBe(SIGILS.nountap.meaning);
  });
});

describe("F-0186-C · borrowed: the owner and how long, never invented", () => {
  it("the controller reads 'Owned by Pat. Yours until end of turn (Act of Treason).'", () => {
    const m = stateMarks(
      { borrowed: { until: ["EOT"], from: "Act of Treason" } },
      people(1, 2, 1),
    )[0]!;
    expect(m.sigil).toBe("borrowed");
    expect(RIM_COLOUR[SIGILS.borrowed.rim]).toBe(RIM_COLOUR.crimson);
    expect(`${m.words}. ${m.meaning}`).toBe(
      "Owned by Pat. Yours until end of turn (Act of Treason).",
    );
  });
  it("the owner reads whose it is now, and for how long", () => {
    const m = stateMarks(
      { borrowed: { until: ["EOT"], from: "Act of Treason" } },
      people(2, 2, 1),
    )[0]!;
    expect(`${m.words}. ${m.meaning}`).toBe(
      "Owned by you. Alice controls it until end of turn (Act of Treason).",
    );
  });
  it("no duration named: none said; a lasting effect names its card", () => {
    const m = stateMarks({ borrowed: {} }, people(1, 2, 1))[0]!;
    expect(`${m.words}. ${m.meaning}`).toBe("Owned by Pat. You control it.");
    expect(m.meaning).not.toMatch(/until|while/);
    const magic = stateMarks(
      { borrowed: { until: ["Static"], from: "Control Magic" } },
      people(1, 2, 1),
    )[0]!;
    expect(magic.meaning).toBe("Yours while Control Magic gives it.");
    expect(borrowedFor(["LeavesPlay", "LoseControl"], "Old Man of the Sea", "you")).toBe(
      "while Old Man of the Sea is on the battlefield and while you control Old Man of the Sea",
    );
  });
  it("no sigil when the page sees owner and controller are one (never stale)", () => {
    expect(stateMarks({ borrowed: {} }, people(1, 1, 1))).toEqual([]);
    expect(stateMarks({ borrowed: {} })).toEqual([]);
  });
});

describe("F-0186-D · what it is: bone, group 5, in order", () => {
  it("monstrous, renowned, suspected, saddled, Class level with its number, chosen, leaves", () => {
    const marks = columnSigils({
      keywords: ["Flying"],
      states: {
        monstrous: true,
        renowned: true,
        suspected: true,
        saddled: true,
        classLevel: 2,
        chosenColors: ["red"],
        chosenType: "Elf",
        leaves: { at: "end", to: "sacrifice" },
        cantBlock: true,
      },
    });
    // The fixed order: can't / must, then combat, then what it is.
    expect(marks.map((m) => m.sigil)).toEqual([
      "noblock",
      "flying",
      "leaves",
      "classlevel",
      "chosen",
      "monstrous",
      "renowned",
      "suspected",
      "saddled",
    ]);
    const cls = marks.find((m) => m.sigil === "classlevel")!;
    expect(cls.n).toBe(2);
    expect(cls.words).toBe("Class level 2");
    expect(marks.find((m) => m.sigil === "chosen")!.words).toBe("Chosen: red and Elf");
    expect(marks.find((m) => m.sigil === "leaves")!.meaning).toBe(
      "At the beginning of the next end step, it's sacrificed.",
    );
    for (const id of [
      "leaves",
      "classlevel",
      "chosen",
      "monstrous",
      "renowned",
      "suspected",
      "saddled",
    ] as const)
      expect(SIGILS[id].group).toBe(5);
  });
  it("on a card: the Class level's number drawn on its sigil; pointing names the owner", () => {
    const holder = document.body.appendChild(document.createElement("div"));
    holder.className = "gs-popouts";
    const view = render(
      <CardBadges
        card={{
          keywords: [],
          states: { classLevel: 3, borrowed: { until: ["EOT"], from: "Threaten" } },
          statePeople: people(1, 2, 1),
        }}
        pile={false}
        room={room}
      />,
    );
    expect(view.container.querySelector(".bf-sigil-n")!.textContent).toBe("3");
    const notes = [...view.container.querySelectorAll<HTMLElement>(".bf-badge-at")].map(
      (e) => e.dataset.note,
    );
    expect(notes).toContain("Owned by Pat");
    const at = [...view.container.querySelectorAll<HTMLElement>(".bf-badge-at")].find(
      (e) => e.dataset.note === "Owned by Pat",
    )!;
    fireEvent.pointerEnter(at);
    expect(holder.querySelector(".bf-sigil-note")!.textContent).toContain(
      "Yours until end of turn (Threaten).",
    );
  });
});

describe("F-0186-E · from the wire to the card", () => {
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
  const angel = {
    id: "card:60",
    seat: 1,
    owner: 2,
    name: "Serra Angel",
    kind: "creature",
    types: "Creature — Angel",
    power: 4,
    toughness: 4,
    tapped: false,
    faceDown: false,
    known: true,
    keywords: ["Flying", "Vigilance"],
  };

  it("only the known shapes are kept", () => {
    expect(
      asStates({ cantAttack: true, goadedBy: [2, "x"], noUntap: "sometimes", junk: 1 }),
    ).toEqual({
      cantAttack: true,
      goadedBy: [2],
    });
    expect(asStates({})).toBeUndefined();
    expect(asStates("nope")).toBeUndefined();
  });

  it("the snapshot's states reach the board card with who is who; the board draws the sigils", () => {
    const snap = snapshot([
      { ...angel, states: { borrowed: { until: ["EOT"], from: "Act of Treason" } } },
      {
        id: "card:61",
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
        states: { cantAttack: true, cantBlock: true, goadedBy: [1] },
      },
    ]);
    const cards = tableCards(snap, null);
    const a = cards.find((c) => c.id === "card:60")!;
    expect(a.statePeople).toEqual({
      viewer: 1,
      owner: 2,
      controller: 1,
      names: { 1: "Alice", 2: "Pat" },
    });
    const c = render(
      <Board battlefield={cards} hand={[]} viewerSeat={1} artUrl={(x) => x} />,
    ).container;
    const notes = (id: string) =>
      [...c.querySelectorAll<HTMLElement>(`button[data-object-id="${id}"] .bf-badge-at`)].map(
        (e) => e.dataset.note,
      );
    expect(notes("card:60")).toContain("Owned by Pat");
    expect(notes("card:61")).toEqual(
      expect.arrayContaining(["Can't attack or block", "Goaded by you"]),
    );
    // The spoken label says them too (Gate 7 found a goad unsaid on both seats).
    const label = c.querySelector(`button[data-object-id="card:61"]`)!.getAttribute("aria-label")!;
    expect(label).toContain("goaded by you");
  });

  it("a face-down card's public ward is a sigil; nothing else of it", () => {
    const snap = snapshot([
      {
        id: "card:70",
        seat: 2,
        owner: 2,
        name: "Face-down",
        kind: "creature",
        types: "Creature",
        power: 2,
        toughness: 2,
        tapped: false,
        faceDown: true,
        known: false,
        keywords: ["Ward {2}"],
      },
    ]);
    const card = tableCards(snap, null)[0]!;
    expect(columnSigils(card).map((m) => m.sigil)).toEqual(["ward"]);
  });
});
