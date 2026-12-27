// @vitest-environment jsdom

// Spec 0213 (Phase 12 Decision 87, Canvas 36 Q4/Q5) -- six more things the
// game knows, shown:
//
// F-0213-A  the wire: a card's `mustBlock`, `perpetual` and `changed`, a
//           player's `speed` / `extraLand` / `noMaxHand` (with `n`), the
//           board's `skipped` -- kept to their shapes; a source's "how long"
//           never without its card.
// F-0213-B  must block: a violet group 3 state sigil, after "must be
//           blocked"; "Must block Grizzly Bears this turn if able. From Hunt
//           Down." (the attacker by the name this viewer sees).
// F-0213-C  perpetual: a bone group 5 sigil (a card in a circling arrow);
//           each change named ("Perpetually -1/-2. From Davriel's
//           Withering.") and that it stays with the card.
// F-0213-D  Mind Bend: no sigil, a "Changed" line in the close-up --
//           "Protection from green (was white). From Mind Bend, for the rest
//           of the game."
// F-0213-F  a skipped step on the turn bar: hatched; its note shows the card
//           that skipped it and names it; gone when the board stops sending it.
// F-0213-G  no mark over another: the card sigils stand in the left column
//           (never the tap mark's corner, spec 0211).
// (Speed, more lands and no maximum hand size on a plate: plate0250.test.tsx.)

import { readFileSync } from "node:fs";
import { withLookTokens } from "./lookTokens";
import { join } from "node:path";
import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { asStates } from "../cards/cardStates";
import type { Snapshot } from "../match/board";
import { asPlayerStates, asSkipped } from "../match/readBoard";
import { EMPTY_MATCH, reduceMatch } from "../match/state";
import { Board } from "./Board";
import { NoLobby } from "./catalog/stage";
import { changedLines } from "./closeUpLines";
import { tableCards } from "./fromSnapshot";
import { Inspect, Rail, skippedRows } from "./GameScreen";
import { columnSigils } from "./marks";
import { EMBLEMS } from "./sigilEmblems";
import { SIGIL_ORDER, SIGILS } from "./sigils";
import { mustBlockWords, perpetualWords, stateMarks, type StatePeople } from "./states";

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

const css = withLookTokens(
  readFileSync(join(process.cwd(), "src", "battlefield", "battlefield.css"), "utf-8") +
    readFileSync(join(process.cwd(), "src", "battlefield", "game.css"), "utf-8"),
);
/** The body of the first rule whose selector is exactly [selector]. */
function rule(selector: string): string {
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`(?:^|\\n|\\})\\s*${esc}\\s*\\{([^}]*)\\}`).exec(css);
  if (!m) throw new Error(`no rule ${selector}`);
  return m[1]!;
}

const people: StatePeople = {
  viewer: 1,
  owner: 2,
  controller: 2,
  names: { 1: "Alice", 2: "Pat" },
  cards: { "card:7": "Grizzly Bears" },
};

function snapshot(over: Record<string, unknown>): Snapshot {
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
      battlefield: [],
      hand: [],
      graveyard: [],
      exile: [],
      stack: [],
      ...over,
    },
  }).board!;
}
const creature = (
  id: string,
  name: string,
  seat: number,
  over: Record<string, unknown> = {},
): Record<string, unknown> => ({
  id,
  seat,
  owner: seat,
  name,
  kind: "creature",
  types: "Creature",
  power: 2,
  toughness: 2,
  tapped: false,
  faceDown: false,
  known: true,
  ...over,
});

describe("F-0213-A · the wire", () => {
  it("keeps the three card shapes, drops the rest", () => {
    expect(
      asStates({
        mustBlock: { attackers: ["card:7", 3], from: "Hunt Down", extra: 1 },
        perpetual: [
          { kind: "pt", power: -1, toughness: -2, from: "Davriel's Withering" },
          { kind: "nonsense" },
          { kind: "keywords", add: ["Flying"], remove: [] },
        ],
        changed: {
          words: [{ was: "White", now: "Green" }, { was: "" }],
          from: "Mind Bend",
          how: "game",
        },
      }),
    ).toEqual({
      mustBlock: { attackers: ["card:7"], from: "Hunt Down" },
      perpetual: [
        { kind: "pt", power: -1, toughness: -2, from: "Davriel's Withering" },
        { kind: "keywords", add: ["Flying"] },
      ],
      changed: { words: [{ was: "White", now: "Green" }], from: "Mind Bend", how: "game" },
    });
    // No card, no "how long"; no attacker, no source; nothing at all, nothing kept.
    expect(asStates({ changed: { words: [{ was: "White", now: "Green" }], how: "game" } })).toEqual(
      {
        changed: { words: [{ was: "White", now: "Green" }] },
      },
    );
    expect(asStates({ mustBlock: { each: true, from: "Somebody" } })).toEqual({
      mustBlock: { each: true },
    });
    expect(asStates({ mustBlock: {}, perpetual: [], changed: { words: [] } })).toBeUndefined();
  });

  it("player states carry their number; speed never without one", () => {
    expect(
      asPlayerStates([
        { kind: "speed", n: 2 },
        { kind: "speed" },
        { kind: "extraLand", n: 1, from: "Dryad of the Ilysian Grove", how: "while" },
        { kind: "noMaxHand", from: "Reliquary Tower", how: "while" },
      ]),
    ).toEqual([
      { kind: "speed", n: 2 },
      { kind: "extraLand", n: 1, from: "Dryad of the Ilysian Grove", how: "while" },
      { kind: "noMaxHand", from: "Reliquary Tower", how: "while" },
    ]);
  });

  it("skipped steps: a step, the card that did it and its name", () => {
    expect(
      asSkipped([
        { step: "UPKEEP", from: "Eon Hub", card: "card:9" },
        { step: "DRAW", card: "card:9" },
        { from: "Nobody" },
      ]),
    ).toEqual([{ step: "UPKEEP", from: "Eon Hub", card: "card:9" }, { step: "DRAW" }]);
    expect(asSkipped([])).toBeUndefined();
    expect(asSkipped(null)).toBeUndefined();
    expect(snapshot({ skipped: [{ step: "UPKEEP" }] }).skipped).toEqual([{ step: "UPKEEP" }]);
    expect(snapshot({}).skipped).toBeUndefined();
  });
});

describe("F-0213-B · must block", () => {
  it("violet, group 3, a state with its own emblem, after 'must be blocked'", () => {
    expect(SIGILS.mustblock.group).toBe(3);
    expect(SIGILS.mustblock.rim).toBe("violet");
    expect(SIGILS.mustblock.is).toBe("state");
    expect(EMBLEMS.mustblock).toBeTruthy();
    expect(SIGIL_ORDER.indexOf("mustblock")).toBeGreaterThan(SIGIL_ORDER.indexOf("lure"));
  });

  it("names the attacker as this viewer sees it, and the card that did it", () => {
    const [mark] = stateMarks({ mustBlock: { attackers: ["card:7"], from: "Hunt Down" } }, people);
    expect([mark!.sigil, mark!.words, mark!.meaning]).toEqual([
      "mustblock",
      "Must block",
      "Must block Grizzly Bears this turn if able. From Hunt Down.",
    ]);
    expect(mustBlockWords({ attackers: ["card:7"] }, undefined)).toBe(
      "Must block an attacker this turn if able.",
    );
    expect(mustBlockWords({ each: true }, people)).toBe("It blocks each combat if able.");
  });
});

describe("F-0213-C · perpetual", () => {
  it("bone, group 5, a state with its own emblem", () => {
    expect(SIGILS.perpetual.group).toBe(5);
    expect(SIGILS.perpetual.rim).toBe("bone");
    expect(SIGILS.perpetual.is).toBe("state");
    expect(EMBLEMS.perpetual).toBeTruthy();
  });

  it("each change named, its card, and that it stays with the card", () => {
    expect(
      perpetualWords([{ kind: "pt", power: -1, toughness: -2, from: "Davriel's Withering" }]),
      // Spec 0267 item 6 (B-09): the true minus, as the close-up writes it.
    ).toBe("Perpetually −1/−2. From Davriel's Withering. It stays with the card wherever it goes.");
    expect(
      perpetualWords([
        { kind: "keywords", add: ["Flying", "Haste"] },
        { kind: "colors", colors: ["Red"], also: true },
        { kind: "basePt", power: 5, toughness: 5 },
      ]),
    ).toBe(
      "Perpetually gains flying and haste. Perpetually is also red. Perpetually has base power and toughness 5/5. It stays with the card wherever it goes.",
    );
    expect(stateMarks({ perpetual: [{ kind: "pt", power: 1, toughness: 1 }] }).length).toBe(1);
  });
});

describe("F-0213-D · Mind Bend's Changed line", () => {
  it("the ability that says the new word, what it was, the card and how long", () => {
    expect(
      changedLines({
        keywords: ["First Strike", "Protection from green"],
        states: {
          changed: { words: [{ was: "White", now: "Green" }], from: "Mind Bend", how: "game" },
        },
      }),
    ).toEqual(["Protection from green (was white). From Mind Bend, for the rest of the game."]);
    expect(
      changedLines({
        keywords: [],
        states: { changed: { words: [{ was: "Swamp", now: "Island" }] } },
      }),
    ).toEqual(["Island (was Swamp) in its text."]);
    expect(changedLines({ keywords: ["Flying"] })).toEqual([]);
  });

  it("drawn in the close-up under Changed, and no sigil for it", () => {
    const snap = snapshot({
      battlefield: [
        creature("card:9", "Black Knight", 1, {
          keywords: ["First Strike", "Protection from green"],
          states: {
            changed: { words: [{ was: "White", now: "Green" }], from: "Mind Bend", how: "game" },
          },
        }),
      ],
    });
    const knight = snap.battlefield[0]!;
    expect(columnSigils(tableCards(snap, null)[0]!).map((m) => m.sigil)).not.toContain("perpetual");
    const c = render(
      <Inspect
        card={knight}
        name="Black Knight"
        costNow={null}
        artUrl={(a) => `/p/${a}`}
        board={snap}
        mySeat={1}
        onClose={vi.fn()}
      />,
    ).container;
    const line = c.querySelector("[data-changed-line]");
    expect(line?.textContent).toBe(
      "Protection from green (was white). From Mind Bend, for the rest of the game.",
    );
    expect(line?.closest("section")?.textContent).toContain("Changed");
  });
});

/** The rail as the game screen draws it (the catalog's RailOf). */
function rail(board: Snapshot) {
  return (
    <NoLobby>
      <Rail
        board={board}
        question={null}
        mySeat={1}
        asking={null}
        busy={false}
        onPick={() => {}}
        onPass={() => {}}
        combat={null}
        cancel={null}
        onAnswer={() => {}}
        countdown={null}
        onResolveAll={() => {}}
        onView={() => {}}
        over={null}
        onLeave={() => {}}
        discard={null}
        onDiscard={() => {}}
      />
    </NoLobby>
  );
}

const PIC = "9".repeat(64);
describe("F-0213-F · a skipped step on the turn bar", () => {
  const eonHub = {
    ...creature("card:9", "Eon Hub", 2, { kind: "other", types: "Artifact", art: PIC }),
  };
  const skipped = (over: Record<string, unknown> = {}) =>
    snapshot({
      phase: "DRAW",
      battlefield: [eonHub],
      skipped: [{ step: "UPKEEP", from: "Eon Hub", card: "card:9" }],
      ...over,
    });

  it("each step by the bar's eight, with the cards the game named and their pictures", () => {
    expect(skippedRows(skipped())).toEqual([
      { label: "Upkeep", cards: [{ name: "Eon Hub", art: PIC }] },
    ]);
    // Two of combat's parts are one piece of the bar: each card once.
    const combat = ["COMBAT_BEGIN", "COMBAT_DAMAGE", "COMBAT_END"].map((step, i) => ({
      step,
      from: i < 2 ? "Eon Hub" : "Fog Bank",
      card: i < 2 ? "card:9" : "card:99",
    }));
    expect(skippedRows(skipped({ skipped: combat }))).toEqual([
      {
        label: "Combat",
        cards: [
          { name: "Eon Hub", art: PIC },
          { name: "Fog Bank", art: undefined },
        ],
      },
    ]);
    expect(skippedRows(skipped({ skipped: [{ step: "NOT_A_STEP" }] }))).toEqual([]);
    expect(skippedRows(skipped({ skipped: undefined }))).toEqual([]);
  });

  it("hatched on the bar; pointing shows the card and its name; gone with the next board", () => {
    const holder = document.body.appendChild(document.createElement("div"));
    holder.className = "gs-popouts";
    const view = render(rail(skipped()));
    const upkeep = () => view.container.querySelectorAll<HTMLElement>(".gs-step-skipped");
    expect(upkeep()).toHaveLength(1);
    expect(rule(".gs-step-skipped")).toContain("repeating-linear-gradient");
    fireEvent.pointerEnter(upkeep()[0]!, { pointerType: "mouse" });
    const note = () => document.querySelector<HTMLElement>(".gs-player-note");
    expect(note()!.textContent).toBe("Upkeep skippedThis card skipped it:Eon Hub");
    expect(note()!.querySelector("img")!.src).toContain(PIC);
    // A card the game could not name: the first line only.
    view.rerender(rail(skipped({ skipped: [{ step: "UPKEEP" }] })));
    expect(note()!.textContent).toBe("Upkeep skipped");
    expect(note()!.querySelector("img")).toBeNull();
    view.rerender(rail(snapshot({ phase: "MAIN1" })));
    expect(upkeep()).toHaveLength(0);
    expect(note()).toBeNull();
  });
});

describe("F-0213-G · no mark over another", () => {
  it("must block and perpetual stand in the left column with the rest, never the tap mark's corner", () => {
    const snap = snapshot({
      battlefield: [
        creature("card:7", "Grizzly Bears", 1, { attacking: true, tapped: true }),
        creature("card:8", "Runeclaw Bear", 2, {
          tapped: true,
          keywords: ["Flying", "Trample"],
          states: {
            mustBlock: { attackers: ["card:7"], from: "Hunt Down" },
            perpetual: [{ kind: "pt", power: -1, toughness: -2, from: "Davriel's Withering" }],
            lure: "all",
            goaded: [1],
          },
        }),
      ],
    });
    const c = render(
      <Board battlefield={tableCards(snap, null)} hand={[]} viewerSeat={1} artUrl={(x) => x} />,
    ).container;
    const card = c.querySelector<HTMLElement>('button[data-object-id="card:8"]')!;
    for (const id of ["mustblock", "perpetual"]) {
      const el = card.querySelector<HTMLElement>(`[data-sigil="${id}"]`);
      // Folded into "+N" is also in the column; drawn, it is a column piece.
      if (!el) continue;
      expect(el.closest(".bf-badge-col, .bf-col, .bf-badges"), id).not.toBeNull();
      expect(el.closest('[data-sigil="tapped"]')).toBeNull();
      expect(el.dataset.rim).toBe(id === "mustblock" ? "violet" : "bone");
    }
    const tap = card.querySelectorAll('[data-sigil="tapped"]');
    expect(tap.length).toBeLessThanOrEqual(1);
    // The column's order: group 3 before group 5, the new ones in their groups.
    expect(columnSigils(tableCards(snap, null)[1]!).map((m) => m.sigil)).toEqual(
      expect.arrayContaining(["mustblock", "perpetual"]),
    );
    const order = columnSigils(tableCards(snap, null)[1]!).map((m) => m.sigil);
    expect(order.indexOf("mustblock")).toBeLessThan(order.indexOf("perpetual"));
  });

  it("the note names the attacker on the board", () => {
    const snap = snapshot({
      battlefield: [
        creature("card:7", "Grizzly Bears", 1, { attacking: true }),
        creature("card:8", "Runeclaw Bear", 2, {
          states: { mustBlock: { attackers: ["card:7"], from: "Hunt Down" } },
        }),
      ],
    });
    const c = render(
      <Board battlefield={tableCards(snap, null)} hand={[]} viewerSeat={1} artUrl={(x) => x} />,
    ).container;
    const el = c.querySelector<HTMLElement>(
      'button[data-object-id="card:8"] [data-sigil="mustblock"]',
    );
    expect(el?.closest<HTMLElement>(".bf-badge-at")?.dataset.note).toBe("Must block");
    document.body.appendChild(document.createElement("div")).className = "gs-popouts";
    fireEvent.pointerEnter(el!.closest(".bf-badge-at")!, { pointerType: "mouse" });
    expect(document.querySelector(".bf-sigil-note")?.textContent ?? "").toContain(
      "Must block Grizzly Bears this turn if able. From Hunt Down.",
    );
  });

  it("an attacker this viewer may not identify is named a face-down creature in the note", () => {
    const snap = snapshot({
      battlefield: [
        creature("card:7", "Face-down", 2, { attacking: true, faceDown: true, known: false }),
        creature("card:8", "Runeclaw Bear", 1, {
          states: { mustBlock: { attackers: ["card:7"], from: "Hunt Down" } },
        }),
      ],
    });
    const c = render(
      <Board battlefield={tableCards(snap, null)} hand={[]} viewerSeat={1} artUrl={(x) => x} />,
    ).container;
    const at = c
      .querySelector('button[data-object-id="card:8"] [data-sigil="mustblock"]')!
      .closest(".bf-badge-at")!;
    document.body.appendChild(document.createElement("div")).className = "gs-popouts";
    fireEvent.pointerEnter(at, { pointerType: "mouse" });
    expect(document.querySelector(".bf-sigil-note")?.textContent ?? "").toContain(
      "Must block a face-down creature this turn if able.",
    );
  });
});
