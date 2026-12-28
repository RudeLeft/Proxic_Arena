// Spec 0239 (Phase 12 Decision 103), G17 and G18 -- words and facts worked out
// wrongly, at their own functions.
import { describe, expect, it } from "vitest";
import type { Snapshot, SnapshotCard } from "../../match/board";
import type { Decision } from "../../match/decision";
import { givenAbilities } from "../card/closeUpLines";
import { dealingOf } from "../casting/dealing";
import { cardMarks, counterLine } from "./marks";
import { SIGILS } from "./sigils";

describe("F-0239-T · G17: a, an and whose", () => {
  it("an indestructible counter, a flying counter", () => {
    expect(counterLine("indestructible", 1)).toBe("From an indestructible counter.");
    expect(counterLine("flying", 1)).toBe("From a flying counter.");
    const card = {
      gained: ["Indestructible"],
      givenBy: [],
      counters: [{ name: "INDESTRUCTIBLE", count: 1 }],
    } as unknown as SnapshotCard;
    expect(givenAbilities(card, { battlefield: [] })[0]!.from).toBe(
      "from an indestructible counter",
    );
  });
  it("artifact landwalk: while the defending player controls an artifact land", () => {
    const marks = cardMarks({ keywords: ["Artifact landwalk"], counters: [] });
    expect(marks.map((m) => m.meaning).join()).toContain("controls an artifact land");
  });
  it("the Ring-bearer's words are so on either side of the table", () => {
    expect(SIGILS.ring.meaning).not.toMatch(/\byour\b/i);
  });
});

describe("F-0239-U · G18: trample over a planeswalker", () => {
  const board = {
    seat: 1,
    players: [{ seat: 1 }, { seat: 2 }],
    battlefield: [
      { id: "card:1", seat: 1 },
      { id: "card:2", seat: 2 },
      { id: "card:9", seat: 2 },
    ],
    combat: { attackers: [{ id: "card:1", target: { object: "card:9" } }], blocks: [] },
  } as unknown as Snapshot;
  it("the extra damage goes where the attacker attacks", () => {
    const decision = {
      kind: "assignCombatDamage",
      arrange: {
        damage: {
          attacker: "card:1",
          damage: 5,
          trample: true,
          divides: false,
          blockers: [{ card: "card:2", lethal: 2 }],
        },
      },
      options: [],
    } as unknown as Decision;
    expect(dealingOf(decision, board)!.player).toBe("card:9");
  });
});
