// Spec 0128 (owner 2026-11-29, Option B) -- "End the game" before the first
// turn ends the game with no winner, as Abandon match does. The lobby's MATCH
// message says TERMINATED with this player's side of it (AWAY_BEFORE_START to
// the player left waiting, ENDED_WHILE_AWAY to the away player) and the away
// seat; the page words it by the code (PROTO-006).

import { describe, expect, it } from "vitest";
import { lobbyNoticeOf } from "./notices";
import { EMPTY_LOBBY, reduceLobby, type LobbyState } from "./lobby";

const seats = [
  { userId: "u-rude", seatNumber: 1, deckName: "Mono Red" },
  { userId: "u-pat", seatNumber: 2, deckName: null },
];
const players = [
  { userId: "u-rude", username: "RudeLeft", displayName: "RudeLeft" },
  { userId: "u-pat", username: "Pat", displayName: "Pat" },
];
const known: LobbyState = { ...EMPTY_LOBBY, players };

function apply(messages: Record<string, unknown>[], from: LobbyState = known): LobbyState {
  return messages.reduce(reduceLobby, from);
}
const running = { type: "MATCH", matchId: "m-1", status: "LAUNCHING", participants: seats };
const ended = (failureCode: string) => ({
  type: "MATCH",
  matchId: "m-1",
  status: "TERMINATED",
  failureCode,
  awaySeat: 2,
  participants: seats,
});

describe("spec 0128: a game ended before its first turn", () => {
  it("the player left waiting: no winner, because Pat left before it started", () => {
    const state = apply([running, ended("AWAY_BEFORE_START")]);
    expect(state.match).toBeNull();
    expect(lobbyNoticeOf(state.notice!)).toEqual({
      label: "Game",
      title: "The game ended with no winner",
      line: "Pat left before it started, and the room is open again.",
      problem: false,
    });
  });

  it("the away player: ended while you were away, nobody won", () => {
    const state = apply([running, ended("ENDED_WHILE_AWAY")]);
    expect(state.match).toBeNull();
    expect(lobbyNoticeOf(state.notice!)).toEqual({
      label: "Game",
      title: "The game was ended while you were away",
      line: "It hadn't started, so nobody won, and the room is open again.",
      problem: false,
    });
  });

  it("told late, on the next connect, it never takes away a different game", () => {
    const other = { ...running, matchId: "m-2", status: "RUNNING" };
    const state = apply([other, ended("ENDED_WHILE_AWAY")]);
    expect(state.match?.matchId).toBe("m-2");
    expect(state.notice?.detail).toMatch(/^The game was ended while you were away/);
  });

  it("Abandon match is unchanged", () => {
    const state = apply([
      running,
      { type: "MATCH", matchId: "m-1", status: "TERMINATED", participants: seats },
    ]);
    expect(state.notice?.detail).toBe(
      "The game was abandoned. Nobody won it, and the room is open again.",
    );
  });
});
