// @vitest-environment jsdom

// The owner's choice: what the
// page makes of the facts the worker sends: a cost named whole, whose vote it
// is, how many extra votes, and the damage that kills. The real games are
// scripts/lab/check-one-move.py and scripts/lab/check-votes-and-kill.py.

import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SnapshotCard } from "../../match/board";
import type { Decision } from "../../match/decision";
import { EMPTY_MATCH, reduceMatch } from "../../match/state";
import { promptOf } from "../../match/questionWords";
import { targetWords } from "../../match/targetWords";
import { ptRows } from "./closeUpLines";
import { boardFromSnapshot } from "../board/fromSnapshot";
import { voteLine, voteTitle } from "../windows/playersWords";
import { dialWords } from "../windows/questionWords";
import { SizeFigure } from "./SizeFigure";
import { sizeChanges, sizeOf } from "../motion/sizeTicks";

const ask = (over: Record<string, unknown>): Decision =>
  reduceMatch(EMPTY_MATCH, {
    type: "DECISION_REQUEST",
    decisionId: 7,
    actedForSeat: 1,
    authorisedSeat: 1,
    stateVersion: 0,
    kind: "confirmAction",
    options: [],
    ...over,
  }).decision!;

describe("a cost is one move (S3 C)", () => {
  it("the window's title and line are the worker's, and the old prompt is not said again", () => {
    const d = ask({
      kind: "CostSacrifice",
      prompt: "Yawgmoth, Thran Physician: sacrifice a creature to pay its cost.",
      about: {
        name: "Yawgmoth, Thran Physician",
        title: "Pay 1 life and sacrifice which creature?",
        line: "Click the creature. That pays both.",
      },
    });
    expect(d.about?.title).toBe("Pay 1 life and sacrifice which creature?");
    expect(promptOf(d)).toBe("Click the creature. That pays both.");
    expect(promptOf(ask({ kind: "CostSacrifice", prompt: "Sacrifice a creature." }))).toBe(
      "Sacrifice a creature.",
    );
  });

  it("'up to one' is a count, never where the act ends (Yawgmoth's target window)", () => {
    const name = "Yawgmoth, Thran Physician";
    const words = targetWords(
      `${name}: Put a -1/-1 counter on up to one target creature and draw a card. Next, you'll pay its cost: pay 1 life, sacrifice another creature.`,
      name,
    );
    expect(words?.title).toBe("Put a -1/-1 counter");
    expect(words?.hint).toBe("Choose up to one target creature.");
    expect(targetWords("Tap up to two target creatures.", null)?.title).toBe(
      "Tap up to two target creatures",
    );
    expect(targetWords("Return target creature to its owner's hand.", null)?.title).toBe(
      "Return target creature",
    );
  });
});

describe("whose vote it is (S7 A)", () => {
  const board = {
    players: [
      { seat: 1, name: "Eric" },
      { seat: 2, name: "Pat" },
    ],
  };
  it("your own vote, and another player's you choose (Illusion of Choice)", () => {
    const mine = ask({ about: { name: "Plea for Power", vote: "1" } });
    expect(voteTitle(mine, board)).toBe("Your vote");
    expect(voteLine(mine, board)).toBeNull();
    const pats = ask({ about: { name: "Plea for Power", vote: "2" } });
    expect(voteTitle(pats, board)).toBe("Pat's vote");
    expect(voteLine(pats, board)).toBe("You choose how Pat votes.");
    // Playing Pat's whole turn (Mindslaver): the vote is the seat's acted for.
    const slaved = ask({ actedForSeat: 2, about: { name: "Plea for Power", vote: "2" } });
    expect(voteLine(slaved, board)).toBeNull();
    expect(voteTitle(ask({ about: { name: "Opt" } }), board)).toBeNull();
  });

  it("a vote for a card on the battlefield still says what is asked (Council's Judgment)", () => {
    const vote = ask({
      kind: "chooseSingleEntityForEffect",
      prompt: "Council's Judgment: vote for one.",
      about: { name: "Council's Judgment", vote: "1" },
    });
    expect(promptOf(vote)).toBe("Council's Judgment: vote for one.");
  });

  it("the bare word Choose is no line of its own (Mind Bend)", () => {
    expect(promptOf(ask({ kind: "chooseSomeType", prompt: "Choose" }))).toBeNull();
    expect(promptOf(ask({ kind: "chooseSomeType", prompt: "Choose a color." }))).not.toBeNull();
  });

  it("two or more extra votes: the counter says why and the button says what", () => {
    const says = "Your 2 Ballot Brokers let you vote up to 2 additional times.";
    const d = ask({
      kind: "chooseNumber",
      prompt: "How many extra votes?",
      arrange: { number: { values: [0, 1, 2], counts: "votes", says } },
      options: [0, 1, 2].map((n) => ({ actionId: `number:${n}`, label: String(n) })),
    });
    const words = dialWords(d, "Plea for Power", null);
    expect(words.title).toBe("How many extra votes?");
    expect(words.says).toBe(says);
    expect([0, 1, 2, 3].map((n) => words.button(n))).toEqual([
      "No extra vote",
      "Vote again",
      "Vote twice more",
      "Vote 3 more times",
    ]);
  });
});

describe("the damage that kills (S8 D)", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", () => ({
      matches: false,
      addEventListener() {},
      removeEventListener() {},
    }));
  });
  afterEach(() => vi.unstubAllGlobals());

  const row = (damage: number, dies?: { at: number; left?: number }) => ({
    id: "card:5",
    seat: 1,
    name: "Zilortha, Strength Incarnate",
    kind: "creature",
    types: "Legendary Creature — Dinosaur",
    tapped: false,
    faceDown: false,
    known: true,
    power: 7,
    toughness: 3,
    damage,
    counters: [],
    keywords: [],
    ...(dies ? { dies } : {}),
  });
  const read = (card: object) => {
    const snapshot = reduceMatch(EMPTY_MATCH, {
      type: "MATCH_SNAPSHOT",
      state: {
        stateRevision: 1,
        gameEpoch: 1,
        turn: 1,
        phase: "MAIN1",
        activeSeat: 1,
        seat: 1,
        players: [
          { seat: 1, name: "Eric", life: 20 },
          { seat: 2, name: "Pat", life: 20 },
        ],
        battlefield: [card],
        hand: [],
        graveyard: [],
        exile: [],
        stack: [],
      },
    }).board!;
    return { snapshot, card: snapshot.battlefield[0] as SnapshotCard };
  };

  it("the fact is read, and reaches the board; a card without it has none", () => {
    const { snapshot, card } = read(row(3, { at: 7, left: 4 }));
    expect(card.dies).toEqual({ at: 7, left: 4 });
    expect(JSON.stringify(boardFromSnapshot(snapshot, null))).toContain('"dies":{"at":7,"left":4}');
    expect(read(row(0)).card.dies).toBeUndefined();
  });

  it("the bar: true size and what is left, orange once damaged", () => {
    const figure = (damage: number, dies?: { at: number; left?: number }) => {
      const c = render(
        <SizeFigure
          figure={{ card: "card:5", size: sizeOf({ ...row(damage), dies }), damage, dies }}
        />,
      ).container;
      return c.querySelector<HTMLElement>(".bf-pt")!;
    };
    const whole = figure(0, { at: 7, left: 7 });
    expect(whole.textContent).toBe("7/37 to kill");
    expect(whole.querySelector(".bf-to-kill-hurt")).toBeNull();
    const hurt = figure(3, { at: 7, left: 4 });
    expect(hurt.textContent).toBe("7/34 to kill");
    expect(hurt.querySelector(".bf-to-kill-hurt")).not.toBeNull();
    expect(hurt.querySelector(".dmg")).toBeNull();
    // It can't be destroyed: no number to give. Any other card: as before.
    expect(figure(0, { at: 7 }).textContent).toBe("7/3");
    expect(figure(1).textContent).toBe("7/2");
  });

  it("card details: 'Dies at 7 damage (its power)', never a toughness left", () => {
    const { card } = read(row(3, { at: 7, left: 4 }));
    const rows = ptRows(card, { battlefield: [card] })!;
    expect(rows.map((r) => r.label)).toContain("Dies at 7 damage (its power)");
    expect(rows.map((r) => r.label)).not.toContain("Toughness left");
    expect(rows.at(-1)).toMatchObject({ value: "4 left" });
    const plain = read(row(1)).card;
    expect(ptRows(plain, { battlefield: [plain] })!.map((r) => r.label)).toContain(
      "Toughness left",
    );
  });

  it("damage is a hit that moves no toughness, and healing rises as +3", () => {
    const at = (damage: number, left: number) =>
      ({ ...row(damage), dies: { at: 7, left } }) as never;
    const none = { wornOff: false, struck: new Set<string>() };
    expect(sizeOf(at(3, 4))).toMatchObject({ power: 7, toughness: 3 });
    expect(sizeChanges([at(0, 7)], [at(3, 4)], none)[0]).toMatchObject({ look: "hit" });
    expect(sizeChanges([at(3, 4)], [at(0, 7)], none)[0]).toMatchObject({
      look: "healed",
      float: "+3",
    });
  });
});
