// P11-D3 -- history sent once: the page rebuilds the whole board from the
// entries it is sent and the lists it holds, so every board it takes has
// the worker's lists exactly; a connection's first board (no `kept`) and an
// older server's boards carry their lists whole.

import { describe, expect, it } from "vitest";
import { EMPTY_MATCH, reduceMatch, type MatchState } from "./state";
import { withHistory, type HeldHistory } from "./history";
import { trimHistory, WholeBoards } from "../testing/test-boards";

type Raw = Record<string, unknown>;

/** The server's rule (BoardHistory.kt `trim`), as test-boards.ts copies it. */
const trim = (state: Raw, held: HeldHistory) => trimHistory(held, state);

const pay = (n: number, from = `card:${100 + n}`) => ({
  n,
  seat: 1,
  payment: n,
  for: "card:7",
  kind: "cast",
  mana: [{ colour: "G", from }],
});

/** A die roll as the worker keeps it (the last six). */
const roll = (n: number) => ({
  n,
  seat: 1,
  source: "card:5",
  name: "Chaos Dice",
  sides: 6,
  results: [n % 6],
});

const board = (rev: number, payments: unknown[], rolls: unknown[] = []): Raw => ({
  stateRevision: rev,
  gameEpoch: 1,
  turn: 1,
  phase: "MAIN1",
  activeSeat: 1,
  seat: 1,
  players: [],
  battlefield: [],
  hand: [],
  notices: [],
  rolls,
  payments,
});

const snap = (state: Raw) => ({ type: "MATCH_SNAPSHOT", state });

describe("history sent once (P11-D3)", () => {
  it("a board without kept is taken whole, as an older server's", () => {
    const whole = board(1, [pay(1), pay(2)], [roll(1)]);
    const { state, history } = withHistory(undefined, whole);
    expect(state).toEqual(whole);
    expect(history?.["payments"]).toEqual([pay(1), pay(2)]);
    expect(history?.["rolls"]).toEqual([roll(1)]);
    // Spec 0124's trigger, met 2026-12-07: `notices` is no history list now.
    expect(history && "notices" in history).toBe(false);
  });

  it("keeps the last m of its own and adds the rest", () => {
    const held = { payments: [pay(1), pay(2), pay(3)], rolls: [roll(1), roll(2)] };
    const { state } = withHistory(held, {
      ...board(2, [pay(4)], [roll(3)]),
      kept: { payments: 2, rolls: 2 },
    });
    const s = state as Raw;
    expect(s["payments"]).toEqual([pay(2), pay(3), pay(4)]);
    expect(s["rolls"]).toEqual([roll(1), roll(2), roll(3)]);
    expect(s["kept"]).toBeUndefined();
    // A kept list with nothing new: the key is absent from what was sent.
    const same = withHistory(held, { stateRevision: 3, kept: { payments: 3 } }).state as Raw;
    expect(same["payments"]).toEqual([pay(1), pay(2), pay(3)]);
  });

  it("the reducer's boards have the worker's lists, board after board, and an old board changes nothing", () => {
    let page: MatchState = { ...EMPTY_MATCH };
    let held: HeldHistory = {};
    let payments: unknown[] = [];
    let rolls: ReturnType<typeof roll>[] = [];
    for (let rev = 1; rev <= 80; rev++) {
      if (rev % 2 === 0) payments = [...payments, pay(rev)].slice(-24);
      if (rev % 7 === 0) rolls = [...rolls, roll(rev % 3)].slice(-6);
      // An id stripped mid-list (its card went into a hand): the list goes whole.
      if (rev === 41) payments = payments.map((p, i) => (i === 3 ? pay(999, "unseen") : p));
      const full = board(rev, payments, rolls);
      const t = trim(full, held);
      held = t.held;
      page = reduceMatch(page, snap(t.sent));
      expect(page.board?.payments?.map((p) => p.n)).toEqual(
        (payments as { n: number }[]).map((p) => p.n),
      );
      expect(page.board?.rolls?.map((r) => r.results)).toEqual(rolls.map((r) => r.results));
      if (rev >= 41 && rev <= 50) expect(page.board?.payments?.some((p) => p.n === 999)).toBe(true);
    }
    // A stored board overtaken by a live one (a reconnect): dropped, and the history with it.
    const before = page.history;
    page = reduceMatch(page, snap(board(5, [pay(5)])));
    expect(page.history).toBe(before);
    expect(page.board?.stateRevision).toBe(80);
  });

  it("only the trimmed board crosses: about one entry a board once the list is full", () => {
    let held: HeldHistory = {};
    let payments: unknown[] = [];
    let sentEntries = 0;
    for (let rev = 1; rev <= 100; rev++) {
      payments = [...payments, pay(rev)].slice(-24);
      const t = trim(board(rev, payments), held);
      held = t.held;
      sentEntries += Array.isArray(t.sent["payments"])
        ? (t.sent["payments"] as unknown[]).length
        : 0;
    }
    expect(sentEntries).toBe(100);
  });

  it("WholeBoards gives a test back the whole board, idempotent for a re-sent clone", () => {
    const whole = new WholeBoards();
    const one = board(1, [pay(1), pay(2)]);
    expect((JSON.parse(whole.take(JSON.stringify(snap(one)))) as { state: Raw }).state).toEqual(
      one,
    );
    const two = JSON.parse(
      whole.take(JSON.stringify(snap({ ...board(2, [pay(3)]), kept: { payments: 2 } }))),
    ) as { state: Raw };
    expect(two.state["payments"]).toEqual([pay(1), pay(2), pay(3)]);
    expect(two.state["kept"]).toBeUndefined();
  });
});
