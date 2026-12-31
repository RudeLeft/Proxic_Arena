// @vitest-environment jsdom

// "Play Again" on the end screen, pressed by both players or against the computer.

import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { json, settle } from "../testing/test-page";
import { reduceLobby } from "../lobby/reduce";
import { EMPTY_LOBBY, type LobbyState } from "../lobby/state";
import type { PlayAgain } from "./playAgain";

const held = vi.hoisted(() => ({ use: (): unknown => null }));
vi.mock("../account/AuthContext", () => ({
  useAuth: () => ({ state: { status: "authenticated", user: { userId: "u-me" } } }),
}));
vi.mock("../shell/LobbyConnection", () => ({ useLobbyConnection: () => held.use() }));
vi.mock("../battlefield/GameScreen", () => ({
  GameScreen: ({ match, again }: { match: { matchId: string }; again: PlayAgain | null }) => (
    <>
      <h1>Table {match.matchId}</h1>
      {again && (
        <button type="button" disabled={!again.run} onClick={() => again.run?.()}>
          {again.word}
        </button>
      )}
      <p>{again?.line}</p>
    </>
  ),
}));

import GamePage from "./GamePage";

let host: string;
let other: Record<string, unknown>;
let ready: { me: boolean; other: boolean };
let status: string;
let revision: number;
let asked: string[];
let refuseStart: boolean;
let tell: (message: Record<string, unknown>) => void;

const room = () => ({
  roomId: "r-1",
  name: "Friday night",
  hostUserId: host,
  presetId: "OPEN_FORMAT",
  desiredPlayerCount: 2,
  status,
  revision,
  everyoneReady: other["computer"] ? true : ready.me && ready.other,
  members: [
    { userId: "u-me", displayName: "RudeLeft", seatNumber: 1, isHost: host === "u-me" },
    { displayName: "Pat", seatNumber: 2, isHost: host !== "u-me", ...other },
  ].map((m, i) => ({ deckSelected: true, ready: i === 0 ? ready.me : ready.other, ...m })),
});
const next = { matchId: "m-2", status: "LAUNCHING", participants: [] };

function Page() {
  const [lobby, setLobby] = useState<LobbyState>(() =>
    reduceLobby(
      { ...EMPTY_LOBBY, match: { matchId: "m-1", status: "RUNNING", participants: [] } as never },
      { type: "MATCH", matchId: "m-1", status: "ENDED", participants: [] },
    ),
  );
  held.use = () => ({ lobby, setLobby });
  tell = (message) => setLobby((was) => reduceLobby(was, message));
  return (
    <MemoryRouter initialEntries={["/game"]}>
      <Routes>
        <Route path="/game" element={<GamePage />} />
      </Routes>
    </MemoryRouter>
  );
}
const said = async (change?: () => void) => {
  change?.();
  revision += 1;
  act(() => tell({ type: "ROOM", room: room() }));
  await settle();
};
const button = () => screen.queryByRole<HTMLButtonElement>("button", { name: "Play Again" });
const press = async () => {
  fireEvent.click(button()!);
  await settle();
};

beforeEach(() => {
  host = "u-me";
  other = { userId: "u-pat" };
  ready = { me: false, other: false };
  status = "IN_MATCH";
  revision = 1;
  asked = [];
  refuseStart = false;
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => {
      const path = String(url).split("?")[0]!.replace("/api/rooms/r-1", "");
      if (path === "/match-setup") return json({ setup: { setupId: "s-1" } });
      asked.push(path);
      if (path === "/ready") {
        ready.me = (JSON.parse(init?.body as string) as { ready: boolean }).ready;
        revision += 1;
        return json({ room: room() });
      }
      if (path === "/prepare-match") {
        if (refuseStart)
          return json({ errorCode: "DECK_NOT_USABLE", detail: "Your deck is gone." }, 409);
        status = "READY_FOR_MATCH";
        revision += 1;
        return json({ room: room() });
      }
      return json({ match: next });
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

it("waits for the room to open again, then starts at once against the computer", async () => {
  other = { userId: "u-ai", displayName: "The Computer", computer: "HARD" };
  render(<Page />);
  await said();
  expect(button()!.disabled).toBe(true);
  await said(() => (status = "OPEN"));
  await press();
  expect(asked[0]).toBe("/prepare-match");
  expect(asked).toHaveLength(2);
  expect(screen.getByRole("heading", { name: "Table m-2" })).toBeTruthy();
});

it("a person is asked first; the host's page starts once they press it too", async () => {
  render(<Page />);
  await said(() => (status = "OPEN"));
  await press();
  expect(asked).toEqual(["/ready"]);
  expect(button()!.disabled).toBe(true);
  expect(screen.getByText("Waiting for Pat")).toBeTruthy();
  await said(() => (ready.other = true));
  expect(asked[1]).toBe("/prepare-match");
  expect(screen.getByRole("heading", { name: "Table m-2" })).toBeTruthy();
});

it("the guest is told the host wants to, and their press only says ready", async () => {
  host = "u-pat";
  render(<Page />);
  await said(() => ((status = "OPEN"), (ready.other = true)));
  expect(screen.getByText("Pat wants to play again")).toBeTruthy();
  await press();
  expect(asked).toEqual(["/ready"]);
  act(() => tell({ ...next, type: "MATCH" }));
  expect(screen.getByRole("heading", { name: "Table m-2" })).toBeTruthy();
});

it("a refused start says why and can be pressed again", async () => {
  other = { userId: "u-ai", displayName: "The Computer", computer: "HARD" };
  refuseStart = true;
  render(<Page />);
  await said(() => (status = "OPEN"));
  await press();
  expect(screen.getByText("Your deck is gone.")).toBeTruthy();
  expect(button()!.disabled).toBe(false);
});

it("is not there once the other player has left or an update waits", async () => {
  render(<Page />);
  await said(() => (status = "OPEN"));
  expect(button()).toBeTruthy();
  await said(() => (other = { userId: "u-pat", deckSelected: false }));
  expect(button()).toBeNull();
});
