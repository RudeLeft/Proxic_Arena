// @vitest-environment jsdom

// Ordering by clicking (the owner's choice), damage dealt by clicking
// (the owner's choice), the wrong-click note's place and the "targets chosen" title.

import { geometry as tableSizes } from "../board/geometry";
import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Snapshot, SnapshotCard } from "../../match/board";
import type { Decision, DecisionOption } from "../../match/decision";
import { OrderCardsTray } from "../windows/CardTrays";
import { damageSteps, divideSteps } from "./cardPlans";
import { notePlace } from "./choosing";
import {
  dealClick,
  dealLeft,
  dealLine,
  dealReady,
  dealStart,
  dealSteps,
  dealTakeBack,
  dealtCounts,
  dealWhy,
  dealingOf,
} from "./dealing";
import { OrderTray } from "../windows/TriggerWindows";

const geometry = {
  ...tableSizes({ width: 1920, height: 1080 }),
  play: { x: 0, y: 0, w: 1600, h: 1000 },
  inset: 12,
  height: 1080,
};

function card(id: string, name: string): SnapshotCard {
  return {
    id,
    art: null,
    seat: 1,
    name,
    kind: "creature",
    types: "Creature — Bear",
    power: 2,
    toughness: 2,
    keywords: [],
    tapped: false,
    sick: false,
  } as unknown as SnapshotCard;
}

function board(over: Partial<Snapshot> = {}): Snapshot {
  return {
    seat: 1,
    turn: 3,
    phase: "COMBAT_DAMAGE",
    activeSeat: 1,
    prioritySeat: 1,
    battlefield: [],
    hand: [],
    graveyard: [],
    exile: [],
    stack: [],
    casting: [],
    combat: null,
    players: [
      { seat: 1, name: "Alice", life: 20, mulligans: 0, counters: [] },
      { seat: 2, name: "Bob", life: 20, mulligans: 0, counters: [] },
    ],
    ...over,
  } as unknown as Snapshot;
}

function decision(over: Record<string, unknown>): Decision {
  return {
    decisionId: 7,
    kind: "chooseSingleEntityForEffect",
    prompt: "",
    mandatory: true,
    options: [],
    about: null,
    arrange: null,
    looking: [],
    ...over,
  } as unknown as Decision;
}

const option = (actionId: string, over: Partial<DecisionOption> = {}): DecisionOption => ({
  actionId,
  label: null,
  objectId: null,
  payable: true,
  cost: null,
  ...over,
});

const fight = (trample: boolean, labels: [string, string] = ["", ""]) =>
  decision({
    kind: "assignCombatDamage",
    options: [
      option("damage:card:1", { objectId: "card:1", label: labels[0] }),
      option("damage:card:2", { objectId: "card:2", label: labels[1] }),
    ],
    arrange: {
      damage: {
        damage: 5,
        attacker: "card:9",
        blockers: [
          { card: "card:1", lethal: 2 },
          { card: "card:2", lethal: 2 },
        ],
        trample,
        divides: false,
      },
    },
  });

describe("damage dealt by clicking (dealing.ts)", () => {
  it("divided by the player attacked: what is past the blockers is theirs, not the attacker's", () => {
    const attacker = { ...card("card:9", "Colossal Dreadmaw"), seat: 2 };
    expect(dealingOf(fight(true), board({ battlefield: [attacker] }))!.player).toBe("player:1");
  });
  it("starts with everything left; each click gives 1; none past the total", () => {
    const d = dealingOf(fight(false), board())!;
    expect(d.total).toBe(5);
    expect(d.player).toBeNull();
    let clicks: string[] = [];
    for (let i = 0; i < 7; i++) clicks = dealClick(d, clicks, i % 2 ? "card:2" : "card:1");
    expect(clicks).toHaveLength(5);
    expect(dealLeft(d, clicks)).toBe(0);
    // Something that can't take a point (the attacker) is not one.
    expect(dealClick(d, ["card:1"], "card:9")).toEqual(["card:1"]);
  });

  it("the − takes back one point from that card only", () => {
    const d = dealingOf(fight(false), board())!;
    const clicks = ["card:1", "card:2", "card:1"];
    expect(dealTakeBack(d, clicks, "card:1")).toEqual(["card:1", "card:2"]);
    expect(dealTakeBack(d, clicks, "card:7")).toEqual(clicks);
    expect(dealtCounts(dealTakeBack(d, clicks, "card:2"))).toEqual(new Map([["card:1", 2]]));
  });

  it("Done lights only when all is assigned; trample needs lethal on each blocker first", () => {
    const d = dealingOf(fight(true), board())!;
    expect(d.player).toBe("player:2");
    expect(dealReady(d, ["card:1", "card:1", "card:2", "card:2"])).toBe(false);
    expect(dealReady(d, ["card:1", "card:1", "card:2", "card:2", "player:2"])).toBe(true);
    const early = ["card:1", "card:1", "card:2", "player:2", "player:2"];
    expect(dealWhy(d, early)).toMatch(/^Trample/);
    expect(dealReady(d, early)).toBe(false);
  });

  it("asked again part way: only what is left, each blocker needing less", () => {
    const d = dealingOf(fight(false, ["Bear · 1 damage so far", ""]), board())!;
    expect(d.total).toBe(4);
    expect(d.targets.map((t) => t.needs)).toEqual([1, 2]);
  });

  it("answers as the tray did: the game's one-point-at-a-time questions", () => {
    const d = dealingOf(fight(true), board())!;
    const clicks = ["card:1", "card:1", "card:2", "card:2", "player:2"];
    expect(dealSteps(d, clicks)).toEqual(
      damageSteps("assignCombatDamage", ["card:1", "card:2"], { blockers: [2, 2], player: 1 }),
    );
  });

  it("divided: each target at least 1, answered as the divide tray did", () => {
    const split = decision({
      kind: "divideAsYouChoose",
      arrange: {
        divide: {
          total: 3,
          what: "damage",
          targets: [
            { object: "card:1", lethal: 2 },
            { object: "player:2", lethal: null },
          ],
          at: 0,
          values: [],
        },
      },
    });
    const d = dealingOf(split, board())!;
    expect(dealReady(d, ["card:1", "card:1", "card:1"])).toBe(false);
    expect(dealReady(d, ["card:1", "player:2", "card:1"])).toBe(true);
    expect(dealSteps(d, ["card:1", "player:2", "card:1"])).toEqual(
      divideSteps("divideAsYouChoose", 3, [2, 1]),
    );
    // Each target starts with its 1, which the − never takes.
    expect(dealStart(d)).toEqual(["card:1", "player:2"]);
    expect(dealLine(d, dealStart(d))).toBe(
      "Each target has 1. Choose a target to give it the last 1.",
    );
    expect(dealTakeBack(d, ["card:1", "player:2", "card:1"], "player:2")).toHaveLength(3);
    expect(dealTakeBack(d, ["card:1", "player:2", "card:1"], "card:1")).toEqual(dealStart(d));
    // Not its first share: the page is answering it already.
    const later = { ...split, arrange: { divide: { ...split.arrange!.divide!, at: 1 } } };
    expect(dealingOf(later as Decision, board())).toBeNull();
  });
});

describe("ordering by clicking pictures", () => {
  const ponder = decision({
    kind: "orderMoveToZoneList",
    options: ["card:1", "card:2", "card:3"].map((id) => option(`order:${id}`, { objectId: id })),
    looking: [card("card:1", "Island"), card("card:2", "Forest"), card("card:3", "Opt")],
    arrange: { to: "top", first: "top", shuffle: false },
  });
  const open = () => {
    const onPlan = vi.fn();
    const c = render(
      <OrderCardsTray
        decision={ponder}
        board={board()}
        geometry={geometry}
        busy={false}
        artUrl={(a) => a}
        onAnswer={vi.fn()}
        onPlan={onPlan}
      />,
    ).container;
    const tile = (id: string) => c.querySelector<HTMLButtonElement>(`[data-object-id="${id}"]`)!;
    const done = () =>
      [...c.querySelectorAll<HTMLButtonElement>(".gs-win-btn")].find(
        (b) => b.textContent === "Done",
      )!;
    return { c, tile, done, onPlan };
  };

  it("gold gems number the picks; the last card is clicked too; Done only when all are numbered", () => {
    const { c, tile, done, onPlan } = open();
    expect(c.querySelector(".gs-pick-count")!.textContent).toBe("0 of 3");
    fireEvent.click(tile("card:2"));
    fireEvent.click(tile("card:1"));
    expect(c.querySelector(".gs-pick-count")!.textContent).toBe("2 of 3");
    expect(tile("card:2").querySelector(".bf-gem")!.getAttribute("data-gem")).toBe("1");
    expect(tile("card:3").querySelector(".bf-gem")).toBeNull();
    expect(done().disabled).toBe(true);
    fireEvent.click(tile("card:3"));
    expect(done().disabled).toBe(false);
    fireEvent.click(done());
    expect(onPlan).toHaveBeenCalledTimes(1);
  });

  it("a numbered card clicked takes it back with the ones after it; Start over clears", () => {
    const { c, tile } = open();
    for (const id of ["card:3", "card:1", "card:2"]) fireEvent.click(tile(id));
    fireEvent.click(tile("card:1"));
    expect(c.querySelector(".gs-pick-count")!.textContent).toBe("1 of 3");
    const startOver = c.querySelector<HTMLButtonElement>('[data-key="esc"]')!;
    expect(startOver.textContent).toBe("Start Over");
    fireEvent.click(startOver);
    expect(c.querySelector(".gs-pick-count")!.textContent).toBe("0 of 3");
    expect(c.querySelectorAll(".bf-gem")).toHaveLength(0);
  });

  it("triggers: the suggested order is numbered (Done one click); a numbered one takes back the rest", () => {
    const d = decision({
      kind: "orderSimultaneousAbilities",
      options: [
        option("o:1", { label: "Soul Warden: gain 1 life" }),
        option("o:2", { label: "Ajani's Pridemate: put a counter" }),
        option("o:3", { label: "Goblin Arsonist: deal 1 damage" }),
      ],
    });
    const onDone = vi.fn();
    const c = render(
      <OrderTray
        decision={d}
        board={board()}
        geometry={geometry}
        busy={false}
        artUrl={(a) => a}
        onDone={onDone}
      />,
    ).container;
    const main = c.querySelector<HTMLButtonElement>(".gs-win-btn-main")!;
    expect(c.querySelector(".gs-pick-count")!.textContent).toBe("3 of 3");
    expect(main.disabled).toBe(false);
    const tiles = [...c.querySelectorAll<HTMLButtonElement>(".gs-win-tile")];
    const second = tiles.find((t) => t.querySelector('.bf-gem[data-gem="2"]'))!;
    fireEvent.click(second);
    expect(c.querySelector(".gs-pick-count")!.textContent).toBe("1 of 3");
    expect(main.disabled).toBe(true);
    // The two left, clicked in turn: no auto-numbered last one.
    const open = () =>
      [...c.querySelectorAll<HTMLButtonElement>(".gs-win-tile")].filter(
        (t) => !t.querySelector(".bf-gem"),
      );
    fireEvent.click(open()[0]!);
    expect(main.disabled).toBe(true);
    fireEvent.click(open()[0]!);
    expect(main.disabled).toBe(false);
  });
});

describe("the wrong-click note never covers its card or a gem", () => {
  const bounds = { x: 0, y: 0, w: 1600, h: 1000 };
  const cardBox = { x: 500, y: 400, w: 120, h: 168 };
  const note = { w: 240, h: 40 };
  const hits = (a: { x: number; y: number }, b: { x: number; y: number; w: number; h: number }) =>
    a.x < b.x + b.w && b.x < a.x + note.w && a.y < b.y + b.h && b.y < a.y + note.h;

  it("above the card when that is clear", () => {
    const at = notePlace(cardBox, note, [], bounds);
    expect(at.y + note.h).toBeLessThanOrEqual(cardBox.y);
    expect(hits(at, cardBox)).toBe(false);
  });

  it("a neighbour's gem above: it goes elsewhere, clear of the gem and the card", () => {
    // The 0176 shot: the neighbour's gem hangs over its card's top left.
    const gem = { x: 640, y: 380, w: 40, h: 40 };
    const at = notePlace(cardBox, note, [gem], bounds);
    expect(hits(at, gem)).toBe(false);
    expect(hits(at, cardBox)).toBe(false);
  });

  it("gems all round: above all of them", () => {
    const gems = [
      { x: 450, y: 330, w: 300, h: 60 },
      { x: 450, y: 580, w: 300, h: 60 },
      { x: 300, y: 400, w: 200, h: 168 },
      { x: 620, y: 400, w: 200, h: 168 },
    ];
    const at = notePlace(cardBox, note, gems, bounds);
    for (const g of [...gems, cardBox]) expect(hits(at, g)).toBe(false);
  });
});
