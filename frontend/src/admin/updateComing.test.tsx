// @vitest-environment jsdom

// Spec 0146 — "Update coming": an update never ends a game. The Admin
// panel's lines (a release ready and safe, still waiting, cancelled, a hold
// by hand), the rooms it waits for, the lobby's words (no room opens, a room
// with no game closes for the update), and the notice (on every page since
// spec 0153).

import { act, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UpdateWaitingPanel } from "./AdminUpdate";
import {
  SAFE_TO_UPDATE,
  updateHeadline,
  waitingRoomText,
  type UpdateWaitingState,
} from "./updateWaiting";
import { EMPTY_LOBBY } from "../lobby/state";
import { UPDATE_WAITING_ROOM, updateClosesText } from "../lobby/words";
import { reduceLobby } from "../lobby/reduce";
import { updateWaitingNotice } from "../shell/notices";

const state = (more: Partial<UpdateWaitingState> = {}): UpdateWaitingState => ({
  on: true,
  games: [],
  manual: false,
  release: "1.83.0",
  cancelled: false,
  stopping: false,
  rooms: [],
  safe: true,
  releaseCheck: true,
  ...more,
});

const game = { matchId: "m1", players: "RudeLeft vs Pat", turn: 9 };
const room = {
  roomId: "r1",
  name: "Sam's room",
  players: "Sam",
  closesAt: "2026-12-04T12:10:00Z",
};

describe("the Admin panel's line (spec 0146)", () => {
  it("a release ready and nothing left: the owner's words", () => {
    expect(updateHeadline(state())).toEqual({
      text: "Update 1.83.0 is ready — safe to update now: no games, no rooms",
      safe: true,
    });
  });

  it("still waiting: the games and rooms counted, never called safe", () => {
    expect(updateHeadline(state({ safe: false, games: [game], rooms: [room, room] }))).toEqual({
      text: "Update 1.83.0 is ready — waiting for one game and 2 rooms to finish",
      safe: false,
    });
    expect(updateHeadline(state({ safe: false, games: [game] })).text).toBe(
      "Update 1.83.0 is ready — waiting for one game to finish",
    );
  });

  it("cancelled for this release: said plainly, not safe", () => {
    expect(updateHeadline(state({ on: false, cancelled: true }))).toEqual({
      text: "Update 1.83.0 is ready — not held: new rooms and games can start",
      safe: false,
    });
  });

  it("no release: safe, or what is still open", () => {
    expect(updateHeadline(state({ release: null })).text).toBe(SAFE_TO_UPDATE);
    expect(SAFE_TO_UPDATE).toBe("Safe to update now: no games, no rooms");
    expect(updateHeadline(state({ release: null, safe: false, rooms: [room] }))).toEqual({
      text: "Not safe yet: one room",
      safe: false,
    });
  });

  it("a room the hold waits for says when it closes", () => {
    const at = Date.parse("2026-12-04T12:03:00Z");
    expect(waitingRoomText(room, at)).toBe("Sam's room · Sam · closes in 7 minutes");
    expect(waitingRoomText(room, Date.parse("2026-12-04T12:11:00Z"))).toBe(
      "Sam's room · Sam · closing now",
    );
    expect(waitingRoomText({ ...room, closesAt: null }, at)).toBe("Sam's room · Sam");
  });
});

describe("the panel on the page (spec 0146)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  const show = async (body: Record<string, unknown>) => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        Promise.resolve(
          new Response(JSON.stringify(body), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        ),
      ),
    );
    render(<UpdateWaitingPanel />);
    await act(async () => {
      for (let i = 0; i < 10; i++) await Promise.resolve();
    });
    return screen.getByRole("heading", { name: "Before an Update" }).closest("section")!;
  };

  it("lists the games and the rooms the update waits for", async () => {
    const panel = await show({
      on: true,
      release: "1.83.0",
      games: [game],
      rooms: [room],
      safe: false,
      releaseCheck: true,
    });
    expect(within(panel).getByRole("checkbox")).toHaveProperty("checked", true);
    expect(panel.textContent).toContain(
      "Update 1.83.0 is ready — waiting for one game and one room",
    );
    const [games, rooms] = panel.querySelectorAll(".pa-admin-games-running");
    expect(games!.textContent).toBe("RudeLeft vs Pat · turn 9");
    expect(rooms!.textContent).toContain("Sam's room · Sam");
    expect(panel.textContent).toContain("Switching it off cancels the hold for this release.");
    expect(panel.textContent).not.toContain("doesn't check for new releases");
  });

  it("says safe once nothing is left", async () => {
    const panel = await show({
      on: true,
      release: "1.83.0",
      games: [],
      rooms: [],
      safe: true,
      releaseCheck: true,
    });
    expect(panel.querySelector(".pa-admin-update-state")!.textContent).toBe(
      "Update 1.83.0 is ready — safe to update now: no games, no rooms",
    );
  });

  it("an older server's answer (no rooms, no safe) still reads", async () => {
    const panel = await show({ on: false, games: [] });
    expect(panel.textContent).toContain(SAFE_TO_UPDATE);
    expect(panel.textContent).toContain("doesn't check for new releases");
  });
});

describe("the lobby while an update is coming (spec 0146)", () => {
  it("no room opens, in the owner's words", () => {
    expect(UPDATE_WAITING_ROOM).toBe(
      "An update is coming. New games start again in a few minutes.",
    );
  });

  it("a room with no game hears when it closes for the update", () => {
    const listed = reduceLobby(EMPTY_LOBBY, {
      type: "ROOMS",
      rooms: [
        {
          roomId: "r1",
          name: "Sam's room",
          hostUserId: "u1",
          status: "OPEN",
          desiredPlayerCount: 2,
          seats: [],
          updateClosesAt: "2026-12-04T12:10:00Z",
        },
      ],
    });
    expect(listed.rooms[0]?.updateClosesAt).toBe("2026-12-04T12:10:00Z");
    expect(updateClosesText("2026-12-04T12:10:00Z", Date.parse("2026-12-04T12:01:30Z"))).toBe(
      "This room closes in 9 minutes for the update.",
    );
    expect(updateClosesText(null, 0)).toBeNull();
  });

  it("a room closed for the update says why", () => {
    const inRoom = {
      ...EMPTY_LOBBY,
      room: { roomId: "r1", revision: 3 },
    } as unknown as typeof EMPTY_LOBBY;
    const closed = reduceLobby(inRoom, {
      type: "ROOM_CLOSED",
      roomId: "r1",
      reason: "UPDATE_COMING",
    });
    expect(closed.room).toBeNull();
    expect(closed.notice?.detail).toBe(
      "The room closed for an update. New games start again in a few minutes.",
    );
  });

  it("every page is told the update is coming, and that a game carries on (spec 0153)", () => {
    const notice = updateWaitingNotice();
    expect(`${notice.title}: ${notice.line}`).toBe(
      "An Update Is Coming: New games start again in a few minutes. A game already being played finishes as usual.",
    );
  });
});
