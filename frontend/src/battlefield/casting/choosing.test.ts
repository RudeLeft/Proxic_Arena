// Spec 0175 (Phase 12 Standard 4 step 2; Decisions 36, 37 and 39) -- the
// choosing rules, pure (choosing.ts). The real game screen: fixes0175screen;
// a real game: e2e/match-choosing.spec.ts.

import { describe, expect, it } from "vitest";
import type { Decision } from "../../match/decision";
import {
  actCancel,
  countLine,
  declineOf,
  doneOf,
  doneWords,
  gemNumbers,
  NO_GEMS,
  pickCount,
  pickGems,
} from "./choosing";
import { questionOf } from "../board/interaction";

function decision(over: Record<string, unknown> = {}): Decision {
  return {
    decisionId: 1,
    actedForSeat: 1,
    authorisedSeat: 1,
    kind: "chooseTargetsFor",
    options: [],
    mandatory: false,
    prompt: null,
    ...over,
  } as unknown as Decision;
}
const targets = (over: Record<string, unknown> = {}) => ({
  targets: { chosen: [] as string[], enough: false, more: 1, cancel: "target:cancel", ...over },
});
const picking = (picked: string[], over: Record<string, unknown> = {}) => ({
  word: "SACRIFICE",
  tone: "sacrifice",
  lean: false,
  picked: picked.map((objectId) => ({ objectId, actionId: `unpick:${objectId}`, label: objectId })),
  ...over,
});

describe("F-0175-A · one choosing look: the gold gem, numbered in the order chosen (Decision 36)", () => {
  it("numbers targets, then picks, then discards, 1 first", () => {
    const d = decision({ arrange: targets({ chosen: ["card:9", "player:2"], enough: true }) });
    expect([...pickGems(d)]).toEqual([
      ["card:9", 1],
      ["player:2", 2],
    ]);
    const cost = decision({ kind: "CostSacrifice", picking: picking(["card:3", "card:1"]) });
    expect([...pickGems(cost)]).toEqual([
      ["card:3", 1],
      ["card:1", 2],
    ]);
    expect([...pickGems(null, ["card:5", "card:4"])]).toEqual([
      ["card:5", 1],
      ["card:4", 2],
    ]);
  });

  it("nothing chosen is the one empty map, and a repeat keeps its first number", () => {
    expect(pickGems(decision())).toBe(NO_GEMS);
    expect(pickGems(null)).toBe(NO_GEMS);
    expect(gemNumbers([])).toBe(NO_GEMS);
    expect([...gemNumbers(["a", "b", "a"])]).toEqual([
      ["a", 1],
      ["b", 2],
    ]);
  });

  it("a target question's gems come only from its chosen list (never another kind's targets)", () => {
    const other = decision({
      kind: "chooseCardsForEffect",
      arrange: targets({ chosen: ["card:9"] }),
    });
    expect(pickGems(other)).toBe(NO_GEMS);
  });
});

describe('F-0175-B · "1 of 2" in the window (Decision 36)', () => {
  it("targets: chosen of chosen + more, only when several", () => {
    const one = decision({ arrange: targets() });
    expect(pickCount(one)).toBeNull();
    const two = decision({ arrange: targets({ chosen: ["card:9"], enough: true, more: 1 }) });
    expect(pickCount(two)).toEqual({ n: 1, of: 2 });
    expect(countLine(pickCount(two)!)).toBe("1 of 2");
  });

  it("picks: the game's own count (most), never worked out from the words", () => {
    const cost = decision({
      kind: "CostTapType",
      picking: picking(["card:3"], { least: 2, most: 2 }),
    });
    expect(pickCount(cost)).toEqual({ n: 1, of: 2 });
    const noCount = decision({ kind: "CostTapType", picking: picking(["card:3"]) });
    expect(pickCount(noCount)).toBeNull();
    const single = decision({ kind: "CostTapType", picking: picking([], { least: 1, most: 1 }) });
    expect(pickCount(single)).toBeNull();
  });
});

describe("F-0175-C · one pick is its click; several wait for a gold Done with the count (Decision 37)", () => {
  it("one target needed: no Done, and a click on the card is the answer", () => {
    const d = decision({
      arrange: targets(),
      options: [
        { actionId: "target:card:9", label: "Hill Giant", objectId: "card:9" },
        { actionId: "target:cancel", label: "Cancel", objectId: null },
      ],
    });
    expect(doneOf(d)).toBeNull();
    const q = questionOf(d, new Set(["card:9"]));
    expect(q.onBoard.get("card:9")?.map((o) => o.actionId)).toEqual(["target:card:9"]);
  });

  it("the count reached: the game's Done, with the count, and never a listed choice", () => {
    const d = decision({
      arrange: targets({ chosen: ["card:9", "card:8"], enough: true, more: 0 }),
      options: [
        { actionId: "picks:done", label: "Done", objectId: null },
        { actionId: "target:cancel", label: "Cancel", objectId: null },
      ],
    });
    expect(doneOf(d)).toEqual({ actionId: "picks:done", n: 2, noun: "target" });
    expect(doneWords(doneOf(d)!)).toBe("Done with 2 targets");
    const q = questionOf(d, new Set());
    expect(q.listed).toEqual([]);
    expect(q.cancel).toBe("target:cancel");
  });

  it("a cost's Done at the count sends cost:done; before it, a cost has no Done (its pass backs out)", () => {
    const at = decision({
      kind: "CostSacrifice",
      picking: picking(["card:3", "card:1"], { least: 2, most: 2 }),
      options: [{ actionId: "cost:done", label: "Done", objectId: null }],
    });
    expect(doneOf(at)).toEqual({ actionId: "cost:done", n: 2, noun: "card" });
    expect(doneWords(doneOf(at)!)).toBe("Done with 2 cards");
    const before = decision({ kind: "CostSacrifice", picking: picking(["card:3"], { most: 2 }) });
    expect(doneOf(before)).toBeNull();
  });

  it('"up to" with some chosen: Done goes on (a pass, which then means no more)', () => {
    const targetsUpTo = decision({
      arrange: targets({ chosen: ["card:9"], enough: true, more: 1 }),
    });
    expect(doneOf(targetsUpTo)).toEqual({ actionId: null, n: 1, noun: "target" });
    const window = decision({
      kind: "chooseEntitiesForEffect",
      picking: picking(["card:3"], { most: 3 }),
    });
    expect(doneOf(window)).toEqual({ actionId: null, n: 1, noun: "card" });
    expect(doneWords(doneOf(window)!)).toBe("Done with one card");
    // A required pick still owed: no Done.
    expect(doneOf({ ...window, mandatory: true })).toBeNull();
  });
});

describe('F-0175-D · one "no"; Cancel only where legal (Decision 37)', () => {
  const may = decision({
    about: { name: "Boggart Shenanigans", kind: "trigger" },
    arrange: targets({ may: true, enough: true }),
  });
  it("a may trigger: its decline is the one no -- no Done with no target, no act-button Cancel", () => {
    expect(declineOf(may)).toBe("target:cancel");
    expect(doneOf(may)).toBeNull();
    expect(actCancel(may, true)).toBe(false);
  });

  it("a trigger that must happen: no decline, no Cancel (the game sends no cancel answer)", () => {
    const must = decision({
      about: { name: "Flametongue Kavu", kind: "trigger" },
      arrange: { targets: { chosen: [], enough: false, more: 1, cancel: null } },
      mandatory: true,
    });
    expect(declineOf(must)).toBeNull();
    expect(actCancel(must, true)).toBe(false);
  });

  it("a spell you started: Cancel on the act button, no decline", () => {
    const spell = decision({ about: { name: "Shock", kind: "spell" }, arrange: targets() });
    expect(declineOf(spell)).toBeNull();
    expect(actCancel(spell, true)).toBe(true);
    // Never where today's rule says no.
    expect(actCancel(spell, false)).toBe(false);
  });

  it("other backing-out kinds keep today's rule", () => {
    const cost = decision({ kind: "CostSacrifice" });
    expect(actCancel(cost, true)).toBe(true);
    expect(actCancel(null, true)).toBe(false);
  });
});
