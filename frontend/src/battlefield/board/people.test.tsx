// @vitest-environment jsdom

// Who is who in a game of 3 or 4: each other player keeps one colour and one face all game,
// and a card on the stack says who played it and what they do. A game for 2 has none of it.

import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { EMPTY_LOBBY, THE_COMPUTERS } from "../../lobby/state";
import type { Snapshot } from "../../match/board";
import { SeatsContext } from "../plate/seats";
import { aroundOf } from "./around";
import type { StackView } from "./boardTypes";
import { Face, type People, peopleOf, saidLook } from "./people";
import { doesWord, StackWho } from "./StackWho";

afterEach(cleanup);

const CROP = "a".repeat(64);
const names = ["Ash", "Rook", "Wren", "Bree"];
const table = (seats: number[]) =>
  ({
    seat: 1,
    spectator: false,
    activeSeat: 1,
    players: seats.map((seat) => ({ seat, name: names[seat - 1] })),
    commanders: [{ seat: 2, card: { name: "Krark", crop: CROP } }],
  }) as unknown as Snapshot;
const participants = [1, 2, 3, 4].map((seatNumber) => ({
  seatNumber,
  userId: seatNumber === 2 ? THE_COMPUTERS[0]! : `user-${seatNumber}`,
})) as never;
const whoIs = (seats: number[], across: number | null = null): People | null => {
  const board = table(seats);
  const around = aroundOf(board, across);
  return peopleOf(around ? { ...board, around } : board, participants, EMPTY_LOBBY);
};

describe("one colour each", () => {
  it("is theirs by the plates, yours is gold, and the table turning changes nothing", () => {
    const looks = (people: People | null) => Object.values(people!).map((p) => p.look);
    const first = looks(whoIs([1, 2, 3, 4]));
    expect(new Set(first).size).toBe(4);
    expect(first[0]).toContain("pa-player-you");
    for (const across of [2, 3, 4]) expect(looks(whoIs([1, 2, 3, 4], across))).toEqual(first);
  });

  it("is not there in a game for 2: yours is gold, theirs red", () => {
    const people = whoIs([1, 2]);
    expect(people).toBeNull();
    expect(saidLook(people, 2, "theirs")).toBe("bf-said-theirs");
  });

  it("follows the name in words", () => {
    expect(saidLook(whoIs([1, 2, 3, 4]), 3, "theirs")).toContain("pa-player-2");
  });
});

describe("a face each", () => {
  it("a computer's is its commander's picture; a person's is their portrait", () => {
    const people = whoIs([1, 2, 3, 4])!;
    const src = (seat: number) => {
      const { avatar, art } = people[seat]!;
      return render(<Face avatar={avatar} art={art} size={40} />).container.querySelector("img")!
        .src;
    };
    expect(src(2)).toContain(CROP);
    expect(src(3)).not.toContain(CROP);
  });
});

const spell = (over: Partial<StackView> = {}): StackView => ({
  ...({ id: "stack:9", kind: "spell", name: "Shock", seat: 2, targets: [] } as never as StackView),
  ...over,
});

describe("who played the card on the stack", () => {
  const shown = (people: People | null, entry: StackView, you = false) =>
    render(
      <SeatsContext.Provider value={{ seats: participants, people }}>
        <StackWho entry={entry} slim={false} you={you} />
      </SeatsContext.Provider>,
    ).container;

  it("is said with their name and what they do", () => {
    const people = whoIs([1, 2, 3, 4]);
    expect(shown(people, spell()).textContent).toBe("RookCasts");
    expect(shown(people, spell({ seat: 1 }), true).textContent).toBe("YouCast");
    expect(shown(null, spell()).textContent).toBe("");
  });

  it("names a trigger, an ability and a counterspell as what they are", () => {
    expect(doesWord(spell({ kind: "trigger" }), false)).toBe("Trigger");
    expect(doesWord(spell({ kind: "ability" }), false)).toBe("Ability");
    expect(doesWord(spell({ counters: true }), false)).toBe("Counters");
  });
});
