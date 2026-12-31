// @vitest-environment jsdom

// The Lobby page with a room: an older answer never replaces a newer room,
// news about a game stays, and what was typed or asked is not lost.

import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { json, settle } from "../testing/test-page";
import { endEarly } from "../early/early";
import { forgetKept } from "../early/kept";
import { EMPTY_LOBBY, type LobbyState } from "./state";
import { reduceLobby } from "./reduce";

const held = vi.hoisted(() => ({ use: (): unknown => null }));
vi.mock("../account/AuthContext", () => ({
  useAuth: () => ({
    state: {
      status: "authenticated",
      user: { userId: "u-me", displayName: "RudeLeft", role: "PLAYER" },
    },
  }),
}));
vi.mock("../shell/LobbyConnection", () => ({ useLobbyConnection: () => held.use() }));

import LobbyPage from "./LobbyPage";

const me = { userId: "u-me", displayName: "RudeLeft" };
const pat = { userId: "u-pat", displayName: "Pat" };
const people = { connection: "open" as const, players: [me, pat], presence: [me, pat] };

/** The room as the server sends it; `alone` for one with a free seat. */
const room = (
  revision: number,
  over: { me?: boolean; pat?: boolean; status?: string; alone?: boolean } = {},
) => ({
  roomId: "r-1",
  name: "Friday night",
  hostUserId: me.userId,
  presetId: "OPEN_FORMAT_1V1",
  status: over.status ?? "OPEN",
  revision,
  desiredPlayerCount: 2,
  everyoneReady: !!over.me && !!over.pat,
  members: [
    {
      ...me,
      seatNumber: 1,
      isHost: true,
      ready: !!over.me,
      deckSelected: true,
      selectedDeckId: "d-1",
      selectedDeckName: "Goblins",
    },
    ...(over.alone
      ? []
      : [{ ...pat, seatNumber: 2, isHost: false, ready: !!over.pat, deckSelected: true }]),
  ],
});

let state: LobbyState;
let says: (message: Record<string, unknown>) => void;
let sent: { url: string; answer: (response: Response) => void }[];

function Page({ from }: { from: LobbyState }) {
  const [lobby, setLobby] = useState(from);
  state = lobby;
  says = (message) => act(() => setLobby((was) => reduceLobby(was, message)));
  held.use = () => ({ lobby, setLobby, send: () => {} });
  return <LobbyPage />;
}
const open = async (over: Partial<LobbyState> = {}) => {
  render(
    <MemoryRouter>
      <Page from={{ ...EMPTY_LOBBY, ...people, ...over }} />
    </MemoryRouter>,
  );
  await settle();
};
const inRoom = (theRoom: ReturnType<typeof room>, over: Partial<LobbyState> = {}) =>
  open({ room: reduceLobby(EMPTY_LOBBY, { type: "ROOM", room: theRoom }).room, ...over });
const press = async (name: string) => {
  fireEvent.click(screen.getByRole("button", { name }));
  await settle();
};
const answer = async (response: Promise<Response>) => {
  sent.shift()!.answer(await response);
  await settle();
};

beforeEach(() => {
  endEarly();
  forgetKept();
  sent = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => {
      if ((init?.method ?? "GET") !== "GET")
        return new Promise<Response>((done) => sent.push({ url, answer: done }));
      if (url === "/api/decks") return json({ mine: [], sharedWithMe: [] });
      return json({}, 503);
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("an answer older than what the page has heard since", () => {
  it("both players ready together: Start Game shows, not Waiting for Pat", async () => {
    await inRoom(room(4));
    await press("I'm Ready");
    says({ type: "ROOM", room: room(6, { me: true, pat: true }) });
    await answer(json({ room: room(5, { me: true }) }));
    expect(screen.queryByText("Waiting for Pat to be ready")).toBeNull();
    expect(screen.getByRole("button", { name: "Start Game" })).toBeTruthy();
  });

  it("a room that closed meanwhile does not come back", async () => {
    await inRoom(room(4));
    await press("I'm Ready");
    says({ type: "ROOM_CLOSED", roomId: "r-1", reason: "CLOSED_BY_ADMIN" });
    await answer(json({ room: room(4, { me: true }) }));
    expect(screen.queryByText("Your Room")).toBeNull();
    expect(screen.getByRole("button", { name: "Open a Room" })).toBeTruthy();
  });
});

it("news about a game stays when a request to the room works", async () => {
  const detail = "The game did not start. The room is open again.";
  await inRoom(room(4), { notice: { kind: "error", errorCode: "X", detail, aboutMatch: true } });
  await press("I'm Ready");
  await answer(json({ room: room(5, { me: true }) }));
  expect(state.room?.revision).toBe(5);
  expect(state.notice?.detail).toBe(detail);
});

it("a room left prepared shows Cancel, never Start", async () => {
  await inRoom(room(4, { me: true, pat: true, status: "READY_FOR_MATCH" }));
  expect(screen.getByText("Checking both decks…")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Start Game" })).toBeNull();
  await press("Cancel");
  expect(sent[0]!.url).toBe("/api/rooms/r-1/cancel-preparation");
});

it("a room that could not be opened keeps the name typed for it", async () => {
  await open();
  const box = () => screen.getByPlaceholderText<HTMLInputElement>("Room name (optional)");
  fireEvent.change(box(), { target: { value: "Friday night" } });
  await press("Open a Room");
  await answer(json({ errorCode: "NO", detail: "Not now." }, 409));
  expect(box().value).toBe("Friday night");
});

it("the question to open a room first goes once you are in one", async () => {
  await open();
  await press("Invite");
  const asked = "You need a room before you can invite anyone.";
  expect(screen.getByText(asked)).toBeTruthy();
  says({ type: "ROOM", room: room(1) });
  expect(screen.queryByText(asked)).toBeNull();
  // And it stays gone after that room.
  says({ type: "ROOM_CLOSED", roomId: "r-1", reason: "HOST_LEFT" });
  expect(screen.queryByText(asked)).toBeNull();
});

it("the same player invited again: Withdraw waits again", async () => {
  vi.useFakeTimers();
  await inRoom(room(1, { alone: true }));
  const invited = { type: "INVITATION_SENT", roomId: "r-1", to: pat };
  const withdraws = () => document.querySelector(".pa-invite-withdraw") !== null;
  says(invited);
  void act(() => vi.advanceTimersByTime(3_000));
  expect(withdraws()).toBe(true);
  says({
    type: "INVITATION_ENDED",
    roomId: "r-1",
    reason: "WITHDRAWN",
    direction: "FROM_YOU",
    other: pat,
  });
  says(invited);
  expect(withdraws()).toBe(false);
  void act(() => vi.advanceTimersByTime(3_000));
  expect(withdraws()).toBe(true);
});

describe("what the room plays", () => {
  const deck = (deckId: string, displayName: string, commanders: string[]) => ({
    ...{ deckId, displayName, commanders, totalCards: 100, distinctCards: 90 },
    ...{ importedAt: "2026-12-30T00:00:00Z", ownerDisplayName: me.displayName },
  });
  const names = () => screen.getAllByRole("option").map((option) => option.textContent);

  it("offers only decks that fit, and the host changes it", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string, init?: RequestInit) => {
        if ((init?.method ?? "GET") !== "GET")
          return new Promise<Response>((done) => sent.push({ url, answer: done }));
        const mine = [deck("d-1", "Goblins", []), deck("d-2", "Krenko", ["Krenko, Mob Boss"])];
        return json(url === "/api/decks" ? { mine, sharedWithMe: [] } : {});
      }),
    );
    await inRoom(room(4));
    expect(names()).toEqual(["Goblins (100 cards)"]);
    await press("Commander");
    expect(sent[0]!.url).toBe("/api/rooms/r-1/format");
    const changed = { ...room(5), presetId: "COMMANDER_1V1" };
    changed.members[0] = { ...changed.members[0]!, selectedDeckId: "", selectedDeckName: "" };
    await answer(json({ room: changed }));
    expect(names()).toEqual(["Krenko (100 cards)"]);
  });

  it("a player with decks for the other format only is told so", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        const mine = [deck("d-2", "Krenko", ["Krenko, Mob Boss"])];
        return json(url === "/api/decks" ? { mine, sharedWithMe: [] } : {});
      }),
    );
    const open = room(4);
    open.members[0] = { ...open.members[0]!, selectedDeckId: "", selectedDeckName: "" };
    await inRoom(open);
    expect(document.body.textContent).toContain("No Open Format Decks Yet");
    expect(screen.getByRole("link", { name: "Go to the Deck Depot to add an Open Format deck" }));
  });

  it("a guest reads it", async () => {
    await inRoom({ ...room(4), hostUserId: pat.userId, presetId: "COMMANDER_1V1" });
    expect(screen.getByText("Commander").tagName).toBe("STRONG");
    expect(screen.queryByRole("button", { name: "Open Format" })).toBeNull();
  });
});
