// @vitest-environment jsdom

// The commander's box beside a plate: what a player reads on it, what a click
// does, and where the card flies from and to.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Snapshot, SnapshotCommander } from "../../match/board";
import { asSnapshot } from "../../match/readBoard";
import { commandCardBox, withCompanions } from "../board/companion";
import { boardFromSnapshot } from "../board/fromSnapshot";
import { geometry } from "../board/geometry";
import { tableCards } from "../board/tableCards";
import { cardSigils } from "../card/closeUpLines";
import { castCancelled, castOrigin } from "../casting/theirCast";
import { endLifeSteps, startLifeSteps } from "../motion/lifeTicks";
import { anchors } from "../motion/motion";
import { columnSigils } from "../sigils/marks";
import { cardOf } from "../windows/windowParts";
import { CommanderBox } from "./CommanderBox";
import { CompanionContext } from "./plateIcons";

afterEach(cleanup);

const ID = "card:61";
const card = { name: "Krenko, Mob Boss", kind: "creature", seat: 2, known: true };
const sent = (over: Record<string, unknown> = {}) => ({
  ...{ seat: 2, place: "command", id: ID, card, manaCost: "{2}{R}{R}", casts: 0, damage: [] },
  ...over,
});
const board = (commanders: unknown[], over: Record<string, unknown> = {}): Snapshot =>
  asSnapshot({
    ...{ stateRevision: 1, seat: 1, turn: 3, phase: "MAIN1", activeSeat: 2 },
    players: [
      { seat: 1, name: "RudeLeft", life: 40 },
      { seat: 2, name: "Pat", life: 40 },
    ],
    commanders,
    ...over,
  })!;
const one = (over: Record<string, unknown> = {}): SnapshotCommander =>
  board([sent(over)]).commanders![0]!;

const onPick = vi.fn();
const onInspect = vi.fn();
const draw = (commanders: SnapshotCommander[], castable = "", viewer: number | null = 1) => {
  cleanup();
  onPick.mockClear();
  onInspect.mockClear();
  render(
    <CompanionContext.Provider value={{ artUrl: (art) => art, onInspect }}>
      <CommanderBox
        commanders={commanders}
        who={{ names: { 1: "RudeLeft", 2: "Pat" }, viewer }}
        side={commanders[0]!.seat === 1 ? "viewer" : "opponent"}
        castable={castable}
        busy={false}
        onPick={onPick}
      />
    </CompanionContext.Provider>,
  );
  return document.querySelector(".gs-command")!.textContent;
};

describe("what the box says", () => {
  it("is on its player's side of the table for a spectator too", () => {
    draw([one({ seat: 1 })], "", null);
    expect(document.querySelector("[data-box-spot]")!.getAttribute("data-box-spot")).toBe(
      "viewer:command",
    );
  });

  it("counts a blow when it lands, not while it flies, and only its own", () => {
    let t = 0;
    const text = () => document.querySelector(".gs-command")!.textContent;
    draw([one({ damage: [{ seat: 1, dealt: 7 }] })]);
    act(() =>
      startLifeSteps(
        () => t,
        [
          { seat: 1, at: 500, amount: -3, from: ID },
          { seat: 1, at: 900, amount: -2, from: "card:9" },
        ],
      ),
    );
    expect(text()).toContain("You4 of 21");
    t = 600;
    act(() => endLifeSteps());
    expect(text()).toContain("You7 of 21");
    // Its first blow ever: no damage yet.
    draw([one({ damage: [{ seat: 1, dealt: 3 }] })]);
    t = 0;
    act(() => startLifeSteps(() => t, [{ seat: 1, at: 500, amount: -3, from: ID }]));
    expect(text()).toContain("No damage");
    act(() => endLifeSteps());
  });

  it("never cast: its printed cost alone, and no damage", () => {
    expect(draw([one()])).toBe("CommanderKrenko, Mob BossNo damage");
    expect(document.querySelectorAll(".gs-command-extra")).toHaveLength(0);
    expect(document.querySelectorAll(".gs-command-cost img")).toHaveLength(3);
  });

  it("cast twice before: 4 more mana, ringed, before its printed cost", () => {
    draw([one({ casts: 2 })]);
    const [extra] = document.querySelectorAll<HTMLImageElement>(".gs-command-extra img");
    expect(extra!.src).toMatch(/sym_4\b/);
    expect(document.querySelectorAll(".gs-command-cost img")).toHaveLength(4);
  });

  it("away from the box: where it is and how often it was cast, for every place", () => {
    const says = (place: string, casts = 1) => draw([one({ place, casts })]);
    expect(says("battlefield")).toContain("On the battlefieldCast 1 time");
    expect(says("graveyard", 2)).toContain("In the graveyardCast 2 times");
    expect(says("stack")).toContain("On the stack");
    expect(says("exile")).toContain("In exile");
    expect(says("hand")).toContain("In your hand");
    expect(says("library")).toContain("In your library");
    expect(says("hidden")).toContain("Out of sight");
  });

  it("who it hit and how much of 21, red from 16", () => {
    const hits = [
      { seat: 1, dealt: 15 },
      { seat: 2, dealt: 16 },
    ];
    expect(draw([one({ damage: hits })])).toContain("You15 of 21Pat16 of 21");
    const red = document.querySelectorAll(".gs-command-danger");
    expect([...red].map((r) => r.textContent)).toEqual(["Pat16 of 21"]);
  });
});

describe("on the battlefield", () => {
  it("wears a crown, on the card and in its close-up; no other card does", () => {
    const other = { ...card, id: "card:62", name: "Goblin" };
    const snap = board([sent({ place: "battlefield" })], {
      battlefield: [{ ...card, id: ID }, other],
    });
    const [krenko, goblin] = tableCards(snap, null);
    expect(columnSigils(krenko!).map((m) => m.words)).toEqual(["Commander"]);
    expect(columnSigils(goblin!)).toEqual([]);
    expect(cardSigils(snap.battlefield[0]!, snap).map((m) => m.words)).toEqual(["Commander"]);
    expect(cardSigils(snap.battlefield[1]!, snap)).toEqual([]);
  });
});

describe("a click", () => {
  it("casts it when it can be cast, else opens its close-up", () => {
    draw([one()], ID);
    fireEvent.click(screen.getByRole("button"));
    expect(onPick).toHaveBeenCalledWith(ID);
    expect(onInspect).not.toHaveBeenCalled();
    draw([one()]);
    fireEvent.click(screen.getByRole("button"));
    expect(onPick).not.toHaveBeenCalled();
    expect(onInspect).toHaveBeenCalledWith(ID);
  });

  it("one out of sight can still be read, by an id that names no card in the game", () => {
    const hidden = board([sent({ id: undefined, place: "hidden" })]);
    draw(hidden.commanders!);
    fireEvent.click(screen.getByRole("button"));
    const [id] = onInspect.mock.calls[0]! as [string];
    expect(id).not.toMatch(/^card:/);
    expect(cardOf(hidden, id)?.name).toBe("Krenko, Mob Boss");
  });
});

describe("where the card flies", () => {
  const g = withCompanions(geometry({ width: 1920, height: 1080 }), { opponent: "commander" });
  const there = { ...card, id: ID };

  it("out of its box as it is cast, face up, and back into it when cancelled", () => {
    const before = board([sent()]);
    const cast = board([sent({ place: "stack" })], { casting: [there] });
    const origin = castOrigin(cast.casting[0]!, cast, before);
    expect(origin).toMatchObject({ zone: "command", side: "opponent", faceUp: true });
    const counts = { handCount: 7, libraryCount: 92 };
    expect(castCancelled(cast.casting[0]!, origin, counts, before)).toBe(true);
    expect(castCancelled(cast.casting[0]!, origin, counts, cast)).toBe(false);
  });

  it("into its box from the battlefield, and out of a graveyard into it", () => {
    const move = (from: string) => ({
      ...{ card: ID, from: { zone: from, seat: 2 }, to: { zone: "command", seat: 2 } },
    });
    const left = boardFromSnapshot(
      board([sent()], { moves: [move("battlefield")] }),
      board([sent({ place: "battlefield" })], { battlefield: [there] }),
    );
    expect(left.departures.get(ID)).toBe("opponent:command");
    const back = boardFromSnapshot(
      board([sent()], { moves: [move("graveyard")] }),
      board([sent({ place: "graveyard" })], { graveyard: [there] }),
    );
    expect(back.tileMoves.map((m) => [m.from.zone, m.to.zone])).toEqual([["graveyard", "command"]]);
    // Countered, from the stack too.
    const remanded = boardFromSnapshot(
      board([sent()], { moves: [move("stack")] }),
      board([sent({ place: "stack" })]),
    );
    expect(remanded.departures.get(ID)).toBe("opponent:command");
    // To the middle of the picture in the box.
    const box = commandCardBox(g, "opponent", "command")!;
    const at = anchors(g)["opponent:command"];
    expect(at.x).toBeCloseTo(box.x + box.w / 2);
    expect(at.y).toBeCloseTo(box.y + box.h / 2);
  });

  it("each partner goes to its own half of the box, whole", () => {
    const first = sent({ id: "card:1" });
    const both = [first, sent()];
    const move = {
      card: ID,
      from: { zone: "graveyard", seat: 2 },
      to: { zone: "command", seat: 2 },
    };
    const back = boardFromSnapshot(
      board(both, { moves: [move] }),
      board([first, sent({ place: "graveyard" })], { graveyard: [there] }),
    );
    expect(back.tileMoves.map((m) => m.to.zone)).toEqual(["partner"]);
    const wide = withCompanions(geometry({ width: 1920, height: 1080 }), {
      opponent: "partners",
    });
    const [left, right] = (["command", "partner"] as const).map((spot) =>
      commandCardBox(wide, "opponent", spot)!,
    );
    const box = wide.companions!.opponent!;
    // A companion beside it moves nothing in the box.
    const beside = withCompanions(geometry({ width: 1920, height: 1080 }), {
      opponent: "partners companion",
    });
    expect(commandCardBox(beside, "opponent", "command")).toEqual(left);
    expect(left!.x + left!.w).toBeLessThan(box.x + box.w / 2);
    expect(right!.x).toBeGreaterThan(box.x + box.w / 2);
    expect(right!.x + right!.w).toBeLessThan(box.x + box.w);
  });
});
