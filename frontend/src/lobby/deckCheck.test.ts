// The deck check both players see, and the Belt holder.

import { describe, expect, it } from "vitest";
import { EMPTY_LOBBY, type LobbyState, type RoomView } from "./state";
import { reduceLobby } from "./reduce";
import { holdsBelt } from "./lobbyView";

const inRoom = { ...EMPTY_LOBBY, room: { roomId: "r-1", revision: 3 } as RoomView } as LobbyState;

describe("the deck check", () => {
  it("shows for the room it is about, and stops when the room moves on", () => {
    let state = reduceLobby(inRoom, { type: "ROOM_CHECKING", roomId: "r-1", checking: true });
    expect(state.checking).toBe("r-1");
    state = reduceLobby(state, { type: "ROOM_CHECKING", roomId: "r-1", checking: false });
    expect(state.checking).toBeNull();
    // Another room's check is not ours.
    expect(
      reduceLobby(inRoom, { type: "ROOM_CHECKING", roomId: "r-9", checking: true }).checking,
    ).toBeNull();
  });
});

describe("the Belt holder", () => {
  it("comes with the standings", () => {
    const state = reduceLobby(EMPTY_LOBBY, { type: "STANDINGS", podium: [], belt: "u-pat" });
    expect(holdsBelt(state, "u-pat")).toBe(true);
    expect(holdsBelt(state, "u-ash")).toBe(false);
    expect(holdsBelt(EMPTY_LOBBY, "u-pat")).toBe(false);
  });
});
