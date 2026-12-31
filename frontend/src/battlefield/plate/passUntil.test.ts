// "Pass Until My Turn": when it is offered, and what ends it.

import { describe, expect, it } from "vitest";
import type { Snapshot } from "../../match/board";
import type { Decision } from "../../match/decision";
import { canHold, holdEnds, holdFrom } from "./passUntil";

const board = (over: Partial<Record<keyof Snapshot, unknown>> = {}) =>
  ({
    seat: 1,
    activeSeat: 2,
    turn: 4,
    battlefield: [
      { id: "card:1", seat: 1 },
      { id: "card:2", seat: 2 },
    ],
    graveyard: [{ id: "card:3", seat: 1 }],
    stack: [],
    ...over,
  }) as unknown as Snapshot;
const spell = (id: string, controller: number, ...targets: object[]) => ({
  id,
  controller,
  targets,
});
const asked = (kind: string) => ({ kind }) as Decision;

describe("Pass Until My Turn", () => {
  it("is offered on another player's turn only, and never to a spectator or before the game", () => {
    expect(canHold(board())).toBe(true);
    expect(canHold(board({ activeSeat: 1 }))).toBe(false);
    expect(canHold(board({ turn: 0 }))).toBe(false);
    expect(canHold(board({ spectator: true }))).toBe(false);
  });

  it("goes on past a chance to respond, a discard, and a spell aimed elsewhere", () => {
    const hold = holdFrom(board());
    expect(holdEnds(hold, board(), asked("chooseSpellAbilityToPlay"))).toBe(false);
    expect(holdEnds(hold, board(), asked("chooseDiscard"))).toBe(false);
    const theirs = spell("stack:5", 2, { object: "card:2" });
    expect(holdEnds(hold, board({ stack: [theirs] }), null)).toBe(false);
  });

  it("ends at a block and when the player's own turn begins", () => {
    const hold = holdFrom(board());
    expect(holdEnds(hold, board(), asked("declareBlockers"))).toBe(true);
    expect(holdEnds(hold, board({ activeSeat: 1 }), null)).toBe(true);
  });

  it("ends when something new aims at the player, their permanent, spell or graveyard card", () => {
    const mine = spell("stack:4", 1);
    for (const target of [
      { player: 1 },
      { object: "card:1" },
      { object: "card:3" },
      { object: "stack:4" },
    ]) {
      const now = board({ stack: [spell("stack:5", 2, target), mine] });
      expect(holdEnds(new Set(["stack:4"]), now, null)).toBe(true);
      // Pressed with that spell already in view: seen, and passed on purpose.
      expect(holdEnds(holdFrom(now), now, null)).toBe(false);
    }
  });
});
