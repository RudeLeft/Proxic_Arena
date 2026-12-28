// Spec 0183 (Phase 12 Decision 54, and two fixes) -- the page's pure parts.
//
// F-0183-A  a payment record that takes a step back ("back": n) puts its
//           symbols out again: the step's mana no longer lights a symbol,
//           and what is owed is the take-back's (the symbols count down).
// F-0183-C  a payment's picks (lands tapped for it) have no Done and no gem.
// F-0183-D  a spell's modes are always listed, even one.

import { describe, expect, it } from "vitest";
import type { SnapshotPayment } from "../../match/board";
import type { Decision } from "../../match/decision";
import { EMPTY_MATCH, reduceMatch } from "../../match/state";
import { costPips } from "./CastingCard";
import { doneOf, pickGems } from "./choosing";
import { questionOf } from "../board/interaction";
import { assignBalls, latestPayment, paymentFor } from "./manaBalls";

/** Lightning Strike: Mountain card:4 tapped (step 10), taken back (11), card:5 tapped (12). */
const strike: SnapshotPayment[] = [
  {
    n: 10,
    seat: 1,
    payment: 3,
    for: "card:9",
    kind: "cast",
    cost: "{1}{R}",
    owing: "{1}",
    mana: [{ colour: "R", shard: "R", from: "card:4" }],
  },
  {
    n: 11,
    seat: 1,
    payment: 3,
    for: "card:9",
    kind: "cast",
    cost: "{1}{R}",
    owing: "{1}{R}",
    mana: [],
    back: 10,
  },
];

describe("F-0183-A · a step taken back puts its symbols out", () => {
  it("after the take-back nothing is lit and {1}{R} is owed", () => {
    const group = paymentFor(strike, "card:9")!;
    expect(group.mana).toEqual([]);
    expect(group.owing).toBe("{1}{R}");
    const pips = costPips(group.cost, group.owing === null ? null : ["1", "R"]);
    expect(assignBalls(pips, group.mana).filter((p) => p.paid)).toEqual([]);
  });

  it("before it, the Mountain's red lights {R}", () => {
    const group = paymentFor(strike.slice(0, 1), "card:9")!;
    expect(group.mana.map((m) => m.from)).toEqual(["card:4"]);
  });

  it("a later step still lights its symbol", () => {
    const more: SnapshotPayment[] = [
      ...strike,
      { ...strike[0]!, n: 12, owing: "{1}", mana: [{ colour: "R", shard: "R", from: "card:5" }] },
    ];
    const group = latestPayment(more)!;
    expect(group.mana.map((m) => `${m.n}:${m.from}`)).toEqual(["12:card:5"]);
    expect(group.owing).toBe("{1}");
  });

  it("the snapshot keeps `back`", () => {
    const state = reduceMatch(EMPTY_MATCH, {
      type: "MATCH_SNAPSHOT",
      state: {
        stateRevision: 1,
        seat: 1,
        players: [],
        battlefield: [],
        hand: [],
        payments: strike,
      },
    });
    const payments = state.board?.payments ?? [];
    expect(payments.map((p) => p.back ?? null)).toEqual([null, 10]);
  });
});

const decision = (over: Record<string, unknown>): Decision =>
  ({
    decisionId: 1,
    kind: "applyManaToCost",
    prompt: null,
    mandatory: false,
    options: [],
    unavailable: {},
    ...over,
  }) as unknown as Decision;

describe("F-0183-C · a payment's picks: no Done, no gem", () => {
  const paying = decision({
    options: [{ actionId: "mana:card:5", label: "Mountain", objectId: "card:5" }],
    picking: {
      word: "TAP",
      tone: "tap",
      lean: false,
      picked: [{ objectId: "card:4", actionId: "unpick:card:4", label: "Mountain" }],
    },
  });
  it("no Done", () => {
    expect(doneOf(paying)).toBeNull();
  });
  it("no gem", () => {
    expect(pickGems(paying).size).toBe(0);
  });
});

describe("F-0183-D · every mode is listed", () => {
  it("one legal mode of a spell on the board: listed", () => {
    const q = questionOf(
      decision({
        kind: "chooseModeForAbility",
        options: [{ actionId: "mode:0:card:9", label: "Deal 3 damage.", objectId: "card:9" }],
      }),
      new Set(["card:9"]),
    );
    expect(q.listed.map((o) => o.actionId)).toEqual(["mode:0:card:9"]);
    // The card itself still answers it.
    expect(q.onBoard.get("card:9")?.map((o) => o.actionId)).toEqual(["mode:0:card:9"]);
  });
  it("another question's one option on a card: still the card's, not listed", () => {
    const q = questionOf(
      decision({
        kind: "chooseSingleEntityForEffect",
        options: [{ actionId: "card:9", label: "Grizzly Bears", objectId: "card:9" }],
      }),
      new Set(["card:9"]),
    );
    expect(q.listed).toEqual([]);
  });
});
