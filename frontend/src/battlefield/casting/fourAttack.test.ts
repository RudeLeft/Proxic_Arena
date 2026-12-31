// Combat in a game for 4: who a click attacks, who blocks what, and whose turn comes next.

import { describe, expect, it } from "vitest";
import type { Snapshot } from "../../match/board";
import type { Decision } from "../../match/decision";
import { aroundOf } from "../board/around";
import { passWords, unblockedPower } from "../plate/stops";
import { dealingOf } from "./dealing";
import { combatTargets, onlyTarget } from "./combatPlan";
import { combatWords } from "./combatWords";

const player = (seat: number, name: string, more = {}) => ({ seat, name, life: 40, ...more });
const creature = (id: number, seat: number, more = {}) => ({
  id: `card:${id}`,
  seat,
  name: `Bear ${id}`,
  power: 2,
  ...more,
});

/** You are seat 1; Pat 2, Sam 3, Alex 4. */
function table(across: number, more: Partial<Record<keyof Snapshot, unknown>> = {}): Snapshot {
  const board = {
    seat: 1,
    activeSeat: 1,
    phase: "COMBAT_DECLARE_ATTACKERS",
    players: [player(1, "You"), player(2, "Pat"), player(3, "Sam"), player(4, "Alex")],
    battlefield: [],
    stack: [],
    combat: null,
    ...more,
  } as unknown as Snapshot;
  return { ...board, around: aroundOf(board, across) };
}
const attack = (...ids: string[]) =>
  ({ kind: "declareAttackers", options: [], arrange: { attack: ids } }) as unknown as Decision;
const everyone = ["player:2", "player:3", "player:4"];
const coming = [
  creature(20, 2, { attacking: true }),
  creature(21, 2, { attacking: true, power: 5 }),
];
const combat = {
  attackers: [
    { id: "card:20", target: { player: 1 } },
    { id: "card:21", target: { player: 3 } },
  ],
  blocks: [],
};

describe("a clicked creature", () => {
  it("attacks the player across, and the table turned, the next one across", () => {
    expect(onlyTarget(attack(...everyone), table(3))).toBe("player:3");
    expect(onlyTarget(attack(...everyone), table(4))).toBe("player:4");
    expect(combatWords("declareAttackers", table(3), 1, true).note).toBe(
      "Choose a creature and it attacks Sam. Turn the table to attack someone else.",
    );
  });

  it("waits for you to choose when the player across has a planeswalker too", () => {
    const walker = (seat: number) => table(3, { battlefield: [creature(9, seat)] });
    expect(onlyTarget(attack(...everyone, "card:9"), walker(3))).toBeNull();
    // At a side it changes nothing: turn the table to attack it.
    expect(onlyTarget(attack(...everyone, "card:9"), walker(4))).toBe("player:3");
  });

  it("waits too when the player across can't be attacked", () => {
    expect(onlyTarget(attack("player:2", "player:4"), table(3))).toBeNull();
  });
});

describe("when Pat attacks you and Sam", () => {
  const board = table(2, { activeSeat: 2, battlefield: coming, combat });

  it("only what comes at you can be blocked, and is counted", () => {
    const blocks = { kind: "declareBlockers", options: [] } as unknown as Decision;
    expect([...combatTargets(blocks, board)]).toEqual(["card:20"]);
    expect(unblockedPower(board, 1)).toBe(2);
    expect(passWords(board, 1).sub).toBe("One attacker, 2 power");
  });

  it("and nobody comes at you, there is nothing to block", () => {
    const other = { ...board, combat: { ...combat, attackers: [combat.attackers[1]!] } };
    expect(passWords(other, 1)).toEqual({
      word: "Pass",
      sub: "On to combat damage",
      note: "Pat goes on to combat damage",
    });
  });
});

it("damage past the blockers goes to the player attacked", () => {
  const board = table(2, {
    battlefield: [creature(1, 1, { attacking: true })],
    combat: { attackers: [{ id: "card:1", target: { player: 4 } }], blocks: [] },
  });
  const fight = {
    kind: "assignCombatDamage",
    options: [],
    arrange: { damage: { attacker: "card:1", damage: 5, trample: true, blockers: [] } },
  } as unknown as Decision;
  expect(dealingOf(fight, board)!.player).toBe("player:4");
});

it("the button names whose turn is next, past a player who is out", () => {
  const end = (activeSeat: number, players?: unknown) =>
    passWords(table(2, { phase: "END_OF_TURN", activeSeat, ...(players ? { players } : {}) }), 1)
      .sub;
  expect(end(1)).toBe("Pat's turn next");
  expect(end(3)).toBe("Alex's turn next");
  expect(end(4)).toBe("Your turn next");
  const patOut = [
    player(1, "You"),
    player(2, "Pat", { out: true }),
    player(3, "Sam"),
    player(4, "Alex"),
  ];
  expect(end(1, patOut)).toBe("Sam's turn next");
  const again = [
    player(1, "You", { states: [{ kind: "extraTurn" }] }),
    player(2, "Pat"),
    player(3, "Sam"),
  ];
  expect(end(1, again)).toBe("Your turn next");
});
