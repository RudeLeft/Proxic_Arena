// @vitest-environment jsdom

// Playing the computer: its seat in your room, and "Test This Deck".

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { json, settle } from "../testing/test-page";
import { endEarly } from "../early/early";
import { forgetKept } from "../early/kept";
import { useTestDeck } from "./computer";
import { reduceLobby } from "./reduce";
import { EMPTY_LOBBY, THE_COMPUTERS, type LobbyState } from "./state";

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
const goblins = {
  deckId: "d-1",
  displayName: "Goblins",
  totalCards: 60,
  distinctCards: 20,
  importedAt: "2026-12-30T00:00:00Z",
  ownerDisplayName: "RudeLeft",
};
const elves = { ...goblins, deckId: "d-2", displayName: "Elves" };

/** The server: 1 room, with the rules a room has. Deck "gone" is refused. */
let room: Record<string, unknown> | null;
let asked: { path: string; body: Record<string, unknown> }[];
const seat = (over: object) => ({ isHost: false, ready: false, deckSelected: false, ...over });
const mine = (over: object = {}) => seat({ ...me, seatNumber: 1, isHost: true, ...over });
const computer = (deckId: string | null, level = "HARD", avoids: string[] = []) =>
  seat({
    userId: THE_COMPUTERS[0]!,
    displayName: "The Computer",
    seatNumber: 2,
    computer: level,
    computerAvoids: avoids,
    ready: !!deckId,
    deckSelected: !!deckId,
    selectedDeckId: deckId,
    selectedDeckName: deckId === "d-2" ? "Elves" : null,
  });
const roomOf = (...members: object[]) => ({
  roomId: "r-1",
  name: "Friday night",
  hostUserId: me.userId,
  presetId: "OPEN_FORMAT_1V1",
  status: "OPEN",
  revision: 1,
  desiredPlayerCount: 2,
  everyoneReady: false,
  members,
});

function answer(url: string, init?: RequestInit): Promise<Response> {
  if (url === "/api/decks") return json({ mine: [goblins, elves], sharedWithMe: [] });
  if (url === "/api/rooms/current") return json({ room });
  if ((init?.method ?? "GET") === "GET") return json({}, 503);
  const path = url
    .replace("/api/rooms", "")
    .replace(/^\/r-1/, "")
    .replace(/\?.*/, "");
  const body = JSON.parse((init?.body as string | undefined) ?? "{}") as Record<string, unknown>;
  asked.push({ path, body });
  const members = (room?.["members"] ?? []) as object[];
  if (path === "/computer") {
    if (body["deckId"] === "gone")
      return json({ errorCode: "DECK_NOT_USABLE", detail: "That deck is not yours to play." }, 409);
    room = roomOf(members[0]!, computer(body["deckId"] as string | null, body["level"] as string));
  } else if (path === "") room = roomOf(mine());
  else if (path === "/my-deck") room = roomOf(mine({ selectedDeckId: "d-1" }), ...members.slice(1));
  else if (path.startsWith("/members")) room = roomOf(members[0]!);
  return json({ room });
}

function Page() {
  const [lobby, setLobby] = useState<LobbyState>({
    ...EMPTY_LOBBY,
    connection: "open",
    players: [me, pat],
    presence: [me, pat],
    room: reduceLobby(EMPTY_LOBBY, { type: "ROOM", room }).room,
  });
  held.use = () => ({ lobby, setLobby, send: () => {} });
  return <LobbyPage />;
}
const open = async (...members: object[]) => {
  room = roomOf(...members);
  render(
    <MemoryRouter>
      <Page />
    </MemoryRouter>,
  );
  await settle();
};
const press = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
    await Promise.resolve();
  });
  await settle();
};
const text = () => document.body.textContent;
/** The dropdown of the computer's deck: the first of the page's two. */
const itsDeck = () => document.querySelector<HTMLSelectElement>(".pa-room-computer select")!;

beforeEach(() => {
  endEarly();
  forgetKept();
  window.localStorage.clear();
  asked = [];
  room = null;
  vi.stubGlobal("fetch", vi.fn(answer));
});
afterEach(() => vi.unstubAllGlobals());

describe("the computer's seat", () => {
  it("is taken with a button, then given a deck and a level, which it has again next time", async () => {
    await open(mine());
    await press("Play the Computer");
    expect(asked[0]).toMatchObject({ path: "/computer", body: { level: "HARD", deckId: null } });
    expect(text()).toContain("The Computer");
    expect(text()).toContain("No deck chosen yet");

    fireEvent.change(itsDeck(), { target: { value: "d-2" } });
    await settle();
    expect(itsDeck().value).toBe("d-2");
    await press("Easy");
    expect(asked.at(-1)).toMatchObject({ body: { level: "EASY", deckId: "d-2" } });

    // Gone at once: nobody is sent away.
    await press("Remove The Computer");
    expect(asked.at(-1)!.path).toBe(`/members/${THE_COMPUTERS[0]}`);
    await press("Play the Computer");
    expect(asked.at(-1)).toMatchObject({ body: { level: "EASY", deckId: "d-2" } });
  });

  it("sits down with no deck when the last one can't be played here", async () => {
    window.localStorage.setItem("proxic.computer", '{"level":"EASY","deckId":"gone"}');
    await open(mine());
    await press("Play the Computer");
    expect(asked.map((a) => a.body["deckId"])).toEqual(["gone", null]);
    expect(text()).toContain("The Computer");
    expect(text()).not.toContain("not yours to play");
  });

  it("names the cards it can't use, and says what the game waits for", async () => {
    await open(
      mine({ ready: true, selectedDeckId: "d-1" }),
      computer("d-2", "HARD", ["Doomsday", "Lion's Eye Diamond"]),
    );
    expect(text()).toContain(
      "The computer doesn't know how to use Doomsday and Lion's Eye Diamond. It may play this deck badly.",
    );
  });

  it("waits for its deck, by that name", async () => {
    await open(mine({ ready: true, selectedDeckId: "d-1" }), computer(null));
    expect(text()).toContain("Waiting for the computer's deck");
  });

  it("starts with 1 button: nobody waits for you to be ready", async () => {
    await open(mine({ selectedDeckId: "d-1", deckSelected: true }), computer("d-2"));
    expect(text()).toContain("2 · Start");
    expect(screen.queryByRole("button", { name: "I'm Ready" })).toBeNull();
    // Against a person each still says so.
    cleanup();
    await open(
      mine({ selectedDeckId: "d-1", deckSelected: true }),
      seat({ ...pat, seatNumber: 2 }),
    );
    expect(text()).toContain("3 · Start");
    expect(screen.queryByRole("button", { name: "I'm Ready" })).not.toBeNull();
  });

  it("is not offered to a guest", async () => {
    room = null;
    await open(seat({ ...pat, seatNumber: 1, isHost: true }), seat({ ...me, seatNumber: 2 }));
    expect(screen.queryByRole("button", { name: "Play the Computer" })).toBeNull();
  });
});

describe("Test This Deck", () => {
  function Deck() {
    const { opening, problem, test } = useTestDeck();
    return (
      <button type="button" disabled={opening} onClick={() => void test("d-1", false)}>
        {problem ?? "Test"}
      </button>
    );
  }
  const testIt = async () => {
    render(
      <MemoryRouter initialEntries={["/decks"]}>
        <Routes>
          <Route path="/decks" element={<Deck />} />
          <Route path="/play" element={<h1>Lobby</h1>} />
        </Routes>
      </MemoryRouter>,
    );
    await press("Test");
    await settle();
  };

  it("opens a room with the deck chosen and the computer seated", async () => {
    window.localStorage.setItem("proxic.computer", '{"level":"HARD","deckId":"d-2"}');
    await testIt();
    expect(asked.map((a) => a.path)).toEqual(["", "/format", "/my-deck", "/computer"]);
    expect(asked[2]!.body["deckId"]).toBe("d-1");
    expect(asked[3]!.body["deckId"]).toBe("d-2");
    expect(screen.getByRole("heading", { name: "Lobby" })).toBeTruthy();
  });

  it("uses the room you have, and leaves the computer's deck as it is", async () => {
    room = roomOf(mine(), computer("d-2", "EASY"));
    await testIt();
    expect(asked.map((a) => a.path)).toEqual(["/format", "/my-deck"]);
  });

  it("changes nothing in a room with another player, and says so", async () => {
    room = roomOf(mine(), seat({ ...pat, seatNumber: 2 }));
    await testIt();
    expect(asked).toEqual([]);
    expect(text()).toContain("You are in a room with another player. Leave it first.");
  });
});
