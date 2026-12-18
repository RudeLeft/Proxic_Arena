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
// F-0213-E  the plate's three new sigils: speed (its number in the corner,
//           only once the player has speed), one more land ("+1"), no
//           maximum hand size; bone, never gold, never under 20 px; their
//           notes name the card; left of the three before.
// F-0213-F  a skipped step on the turn bar: struck through with "Skipped",
//           its note "Upkeep skipped / From Eon Hub: players skip their
//           upkeep steps."; gone when the board stops sending it.
// F-0213-G  no mark over another: the card sigils stand in the left column
//           (never the tap mark's corner, spec 0211); the plate's corner
//           number stays inside the row's gap; six plate sigils fit beside
//           one another; the "Skipped" tag stays in its own row.

import { readFileSync } from "node:fs";
import { withLookTokens } from "./lookTokens";
import { join } from "node:path";
import { fireEvent, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { asStates } from "../cardStates";
import { asPlayerStates, asSkipped, EMPTY_MATCH, reduceMatch, type Snapshot } from "../match";
import { Board } from "./Board";
import { NoLobby } from "./catalog/stage";
import { changedLines } from "./closeUpLines";
import { COLOUR } from "./colours";
import { tableCards } from "./fromSnapshot";
import { Inspect, Rail, skippedRows } from "./GameScreen";
import { columnSigils } from "./marks";
import {
  cornerNumber,
  PLATE_ORDER,
  PLAYER_SIGILS,
  plateNote,
  plateSigils,
  type Who,
} from "./PlayerSigils";
import { EMBLEMS } from "./sigilEmblems";
import { RIM_COLOUR, SIGIL_ORDER, SIGILS } from "./sigils";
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
const px = (body: string, prop: string) => {
  const m = new RegExp(`(?:^|[;\\s])${prop}:\\s*(-?[\\d.]+)px`).exec(body);
  if (!m) throw new Error(`no ${prop} in ${body}`);
  return Number(m[1]);
};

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

  it("skipped steps: a step, its card, its words only with its card", () => {
    expect(
      asSkipped([
        { step: "UPKEEP", from: "Eon Hub", says: "Players skip their upkeep steps." },
        { step: "DRAW", says: "Skip your draw step." },
        { from: "Nobody" },
      ]),
    ).toEqual([
      { step: "UPKEEP", from: "Eon Hub", says: "Players skip their upkeep steps." },
      { step: "DRAW" },
    ]);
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
    ).toBe("Perpetually -1/-2. From Davriel's Withering. It stays with the card wherever it goes.");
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

const who: Who = { name: "Alice", you: true, names: { 1: "Alice", 2: "Pat" }, viewer: 1 };
const ALL = [
  { kind: "speed", n: 2 },
  { kind: "extraLand", n: 1, from: "Dryad of the Ilysian Grove", how: "while" },
  { kind: "noMaxHand", from: "Reliquary Tower", how: "while" },
  { kind: "hexproof", from: "Leyline of Sanctity", how: "while" },
  { kind: "cantLose", from: "Platinum Angel", how: "while" },
  { kind: "lifeCantChange", from: "Platinum Emperion", how: "while" },
] as const;

describe("F-0213-E · the plate's three new sigils", () => {
  it("left of the three before, bone, each its own picture", () => {
    expect(plateSigils(asPlayerStates([...ALL])).map((s) => s.id)).toEqual([
      "noMaxHand",
      "extraLand",
      "speed",
      "target",
      "cantLose",
      "lifeCantChange",
    ]);
    // Spec 0220 put dungeons completed first (it comes from player.dungeonsCompleted, not a state).
    expect(PLATE_ORDER.slice(1, 4)).toEqual(["noMaxHand", "extraLand", "speed"]);
    for (const id of ["speed", "extraLand", "noMaxHand"] as const) {
      expect(PLAYER_SIGILS[id].rim).toBe("bone");
      expect(RIM_COLOUR[PLAYER_SIGILS[id].rim]).not.toBe(COLOUR.gold);
      expect(PLAYER_SIGILS[id].picture).toBeTruthy();
    }
    expect(px(rule(".gs-psigil"), "width")).toBeGreaterThanOrEqual(20);
  });

  it("the notes: Speed 2, One more land each turn (its card), No maximum hand size", () => {
    const states = asPlayerStates([...ALL]);
    const note = (id: string) => {
      const s = plateSigils(states).find((x) => x.id === id)!;
      return plateNote(s.id, s.states, who);
    };
    expect(note("speed")).toEqual({
      id: "speed",
      title: "Speed 2",
      lines: ["Goes up once each of your turns when an opponent loses life. Max speed is 4."],
    });
    expect(note("extraLand").title).toBe("One more land each turn");
    expect(note("extraLand").lines[0]).toBe("You may play an extra land on each of your turns.");
    expect(note("extraLand").lines[1]).toMatch(/^From Dryad of the Ilysian Grove/);
    expect(note("noMaxHand").lines[1]).toMatch(/^From Reliquary Tower/);
    expect(cornerNumber(asPlayerStates([{ kind: "speed", n: 4 }])!)).toBe("4");
    expect(cornerNumber(asPlayerStates([{ kind: "extraLand", n: 1 }])!)).toBe("+1");
    expect(cornerNumber(asPlayerStates([{ kind: "noMaxHand" }])!)).toBeNull();
  });

  it("speed only once the player has it", () => {
    expect(plateSigils(asPlayerStates([{ kind: "speed", n: 0 }]))).toEqual([]);
  });
});

describe("F-0213-F · a skipped step on the turn bar", () => {
  it("its label, 'Upkeep skipped', the card and its words", () => {
    expect(
      skippedRows({
        skipped: [{ step: "UPKEEP", from: "Eon Hub", says: "Players skip their upkeep steps." }],
      }),
    ).toEqual([
      {
        label: "Upkeep",
        title: "Upkeep skipped",
        line: "From Eon Hub: players skip their upkeep steps.",
      },
    ]);
    expect(skippedRows({ skipped: [{ step: "NOT_A_STEP" }] })).toEqual([]);
    expect(skippedRows({})).toEqual([]);
  });

  it("struck through with 'Skipped', its note when pointed at; gone with the next board", () => {
    const board = snapshot({
      phase: "DRAW",
      skipped: [{ step: "UPKEEP", from: "Eon Hub", says: "Players skip their upkeep steps." }],
    });
    const holder = document.body.appendChild(document.createElement("div"));
    holder.className = "gs-popouts";
    const view = render(rail(board));
    const rows = [...view.container.querySelectorAll<HTMLElement>(".gs-step")];
    const upkeep = rows.find((r) => r.textContent?.startsWith("Upkeep"))!;
    expect(upkeep.classList.contains("gs-step-skipped")).toBe(true);
    expect(upkeep.querySelector(".gs-step-skip")?.textContent).toBe("Skipped");
    expect(rows.filter((r) => r.dataset.skipped !== undefined)).toHaveLength(1);
    expect(rule(".gs-step-skipped .gs-step-name")).toContain("line-through");
    fireEvent.pointerEnter(upkeep, { pointerType: "mouse" });
    const note = document.querySelector("[data-skip-note]");
    expect(note?.textContent).toBe("Upkeep skippedFrom Eon Hub: players skip their upkeep steps.");
    view.rerender(rail(snapshot({ phase: "MAIN1" })));
    expect(view.container.querySelector("[data-skipped]")).toBeNull();
    expect(document.querySelector("[data-skip-note]")).toBeNull();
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

  it("the plate's corner number stays inside the row's gap; six sigils fit side by side", () => {
    const gap = px(rule(".gs-plate-sigils"), "gap");
    const w = px(rule(".gs-psigil"), "width");
    const n = rule(".gs-psigil-n");
    const right = px(n, "right");
    // A negative right pokes into the gap by -right px: less than the gap.
    expect(-right).toBeLessThan(gap);
    // In the upper corner: it pokes above the plate's edge, never down onto the life shield.
    expect(n).toMatch(/top:\s*-\d+px/);
    expect(n).not.toMatch(/bottom:/);
    // Sized by its own small text (0.6em of the button's), like a card sigil's number.
    expect(n).toMatch(/min-width:\s*1\.4em/);
    expect(n).toMatch(/font-size:\s*0\.6em/);
    // Drawn: six buttons, one corner number each for speed and the lands.
    const holder = document.body.appendChild(document.createElement("div"));
    holder.className = "gs-popouts";
    const board = snapshot({
      players: [
        { seat: 1, name: "Alice", life: 20, handCount: 0, libraryCount: 50, states: [...ALL] },
        { seat: 2, name: "Pat", life: 20, handCount: 3, libraryCount: 50 },
      ],
    });
    const view = render(rail(board));
    const row = view.container.querySelector('.gs-plate-sigils[data-seat="1"]')!;
    const buttons = [...row.querySelectorAll<HTMLElement>("[data-player-sigil]")];
    expect(buttons.map((b) => b.dataset.playerSigil)).toEqual([
      "noMaxHand",
      "extraLand",
      "speed",
      "target",
      "cantLose",
      "lifeCantChange",
    ]);
    expect(buttons.map((b) => b.querySelector(".gs-psigil-n")?.textContent ?? null)).toEqual([
      null,
      "+1",
      "2",
      null,
      null,
      null,
    ]);
    // The row's width at six: well inside the plate (it stands right of the name).
    expect(6 * w + 5 * gap).toBeLessThanOrEqual(160);
  });

  it("the Skipped tag stays in its row: a fixed height under the row's", () => {
    expect(px(rule(".gs-step-skip"), "height")).toBeLessThanOrEqual(px(rule(".gs-step"), "height"));
    expect(rule(".gs-step-skip")).not.toMatch(/position:\s*absolute/);
  });
});
