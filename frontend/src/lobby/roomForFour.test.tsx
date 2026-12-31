// @vitest-environment jsdom
// A Commander room for 3 or 4: its seats, who they are held for, and the computers in them.

import { fireEvent, render, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { reduceLobby } from "./reduce";
import { roomAction, roomLine } from "./lobbyView";
import { EMPTY_LOBBY, THE_COMPUTERS, type DirectoryRoom, type LobbyState } from "./state";
import { YourRoom } from "./YourRoom";

const me = { userId: "u-me", displayName: "RudeLeft" };
const pat = { userId: "u-pat", displayName: "Pat" };
const sam = { userId: "u-sam", displayName: "Sam" };
const lee = { userId: "u-lee", displayName: "Lee" };

const computer = (n: number, over: object = {}) => ({
  userId: THE_COMPUTERS[n - 1]!,
  displayName: n === 1 ? "The Computer" : `The Computer ${n}`,
  computer: "HARD",
  ready: true,
  ...over,
});

function room(players: number, ...guests: object[]) {
  const members = [{ ...me, isHost: true, ready: true }, ...guests].map((member, at) => ({
    ready: false,
    isHost: false,
    deckSelected: true,
    ...member,
    seatNumber: at + 1,
  }));
  const said = {
    roomId: "r-1",
    name: "Friday night",
    hostUserId: me.userId,
    presetId: "COMMANDER_1V1",
    status: "OPEN",
    revision: 1,
    desiredPlayerCount: players,
    everyoneReady: members.length === players && members.every((m) => m.ready),
    members,
  };
  return reduceLobby(EMPTY_LOBBY, { type: "ROOM", room: said });
}

const say = (state: LobbyState, ...messages: Record<string, unknown>[]) =>
  messages.reduce((now, message) => reduceLobby(now, message), state);

function show(lobby: LobbyState, over: Partial<ComponentProps<typeof YourRoom>> = {}) {
  const nothing = vi.fn();
  render(
    <MemoryRouter>
      <YourRoom
        room={lobby.room!}
        listed={{ ...lobby.room, seats: [], held: [], clearsAt: null } as unknown as DirectoryRoom}
        lobby={lobby}
        me={me.userId}
        now={0}
        library={{ mine: [], sharedWithMe: [] }}
        decksRead={{ value: undefined, failed: false, refresh: nothing }}
        busy={false}
        starting={false}
        onFormat={nothing}
        onPlayers={nothing}
        onSelectDeck={nothing}
        onReady={nothing}
        onStart={nothing}
        onCancelStart={nothing}
        onAnswerAsk={nothing}
        onComputer={nothing}
        onRemove={nothing}
        onClose={nothing}
        onLeave={nothing}
        onKeepOpen={nothing}
        {...over}
      />
    </MemoryRouter>,
  );
}
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const text = () => document.body.textContent;

describe("a room for 4", () => {
  it("lets the host choose 2, 3 or 4, and never takes a seat from somebody", () => {
    const onPlayers = vi.fn();
    show(room(3, pat, sam), { onPlayers });
    expect(button("2").disabled).toBe(true);
    fireEvent.click(button("3"));
    fireEvent.click(button("4"));
    expect(onPlayers.mock.calls).toEqual([[4]]);
  });

  it("shows every seat, who each is held for, and answers the one who asked", () => {
    const onAnswerAsk = vi.fn();
    const lobby = say(
      room(4),
      { type: "INVITATION_SENT", roomId: "r-1", to: pat },
      { type: "JOIN_ASKED", roomId: "r-1", from: sam },
      { type: "JOIN_ASKED", roomId: "r-1", from: lee },
    );
    show(lobby, { onAnswerAsk });
    expect(text()).toContain("Waiting for 3 more players");
    expect(text()).toContain("PatInvited, waiting for an answer");
    fireEvent.click(screen.getAllByRole("button", { name: "Accept" })[1]!);
    fireEvent.click(screen.getAllByRole("button", { name: "Decline" })[0]!);
    expect(onAnswerAsk.mock.calls).toEqual([
      ["u-lee", true],
      ["u-sam", false],
    ]);
    expect(screen.queryByRole("button", { name: "Play the Computer" })).toBeNull();
  });

  it("ends only the request or invitation that ended", () => {
    const ended = (other: object, asked: boolean) => ({
      type: "INVITATION_ENDED",
      reason: "DECLINED",
      direction: asked ? "TO_YOU" : "FROM_YOU",
      asked,
      other,
    });
    const lobby = say(
      room(4),
      { type: "INVITATION_SENT", roomId: "r-1", to: pat },
      { type: "INVITATION_SENT", roomId: "r-1", to: lee },
      { type: "JOIN_ASKED", roomId: "r-1", from: sam },
      ended(pat, false),
    );
    expect(lobby.outgoing.map((sent) => sent.to.displayName)).toEqual(["Lee"]);
    expect(lobby.declinedBy).toBe("u-pat");
    expect(lobby.askedBy).toHaveLength(1);
    expect(say(lobby, ended(sam, true)).askedBy).toEqual([]);
  });

  it("gives each computer its own deck and level, and removes the one you choose", () => {
    const onComputer = vi.fn();
    const onRemove = vi.fn();
    show(room(4, { ...pat, ready: true }, computer(1), computer(2)), { onComputer, onRemove });
    expect(text()).toContain("The Computer 2 plays");
    fireEvent.click(screen.getAllByRole("button", { name: "Easy" })[1]!);
    expect(onComputer).toHaveBeenCalledWith(
      expect.objectContaining({ userId: THE_COMPUTERS[1], level: "EASY" }),
    );
    fireEvent.click(button("Remove The Computer 2"));
    expect(onRemove).toHaveBeenCalledWith(THE_COMPUTERS[1]);
    expect(button("Start Game").disabled).toBe(false);
  });

  it("says who it waits for, and who goes back to the lobby when it closes", () => {
    show(room(4, pat, sam, computer(1)));
    expect(text()).toContain("Waiting for 2 players to be ready");
    fireEvent.click(button("Close Room"));
    expect(text()).toContain("Pat and Sam are sent back to the lobby.");
  });
});

describe("a room for 4 in the list", () => {
  const listed = (...held: DirectoryRoom["held"]) =>
    ({
      roomId: "r-2",
      hostUserId: pat.userId,
      status: "OPEN",
      desiredPlayerCount: 4,
      seats: [
        { ...pat, seatNumber: 1, isHost: true, ready: false },
        { ...sam, seatNumber: 2, isHost: false, ready: false },
      ],
      held,
    }) as unknown as DirectoryRoom;

  it("can be asked into while a seat is open and held for nobody", () => {
    const one = listed({ ...lee, asked: false });
    expect(roomLine(one).text).toBe("One seat open");
    expect(roomAction(one, EMPTY_LOBBY, me.userId).kind).toBe("ask");
    const both = listed(
      { ...lee, asked: false },
      { userId: "u-max", displayName: "Max", asked: true },
    );
    expect(roomLine(both).text).toBe("Waiting on 2 answers");
    expect(roomAction(both, EMPTY_LOBBY, me.userId).kind).toBe("none");
  });
});
