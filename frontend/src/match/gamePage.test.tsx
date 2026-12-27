// @vitest-environment jsdom

// The game's page finds your game: no answer is not "no game".

import { act, render, screen } from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { endEarly } from "../early/early";
import { EMPTY_LOBBY, type LobbyState } from "../lobby/state";

const held = vi.hoisted(() => ({ use: (): unknown => null }));
vi.mock("../account/AuthContext", () => ({
  useAuth: () => ({ state: { status: "authenticated", user: { userId: "u-pat" } } }),
}));
vi.mock("../shell/LobbyConnection", () => ({ useLobbyConnection: () => held.use() }));
vi.mock("../battlefield/GameScreen", () => ({
  GameScreen: ({ match }: { match: { matchId: string } }) => <h1>Table {match.matchId}</h1>,
}));

import GamePage from "./GamePage";

let answer: () => Promise<Response>;
const json = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

function Pages() {
  const [lobby, setLobby] = useState<LobbyState>(EMPTY_LOBBY);
  held.use = () => ({ lobby, setLobby });
  return (
    <MemoryRouter initialEntries={["/game"]}>
      <Routes>
        <Route path="/game" element={<GamePage />} />
        <Route path="/play" element={<h1>Lobby</h1>} />
      </Routes>
    </MemoryRouter>
  );
}
const later = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  endEarly();
  vi.useFakeTimers();
  vi.stubGlobal(
    "fetch",
    vi.fn(() => answer()),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each([
  ["no answer", () => Promise.reject(new TypeError("Failed to fetch"))],
  ["a busy server", () => json({}, 503)],
])("%s: the page stays, asks again, and opens the game", async (_, failing) => {
  answer = failing;
  render(<Pages />);
  await later(500);
  expect(screen.queryByRole("heading", { name: "Lobby" })).toBeNull();
  answer = () => json({ match: { matchId: "m-1", status: "RUNNING", participants: [] } });
  await later(5_000);
  expect(screen.getByRole("heading", { name: "Table m-1" })).toBeTruthy();
});

it("with no game, back to the Lobby", async () => {
  answer = () => json({ match: null });
  render(<Pages />);
  await later(0);
  expect(screen.getByRole("heading", { name: "Lobby" })).toBeTruthy();
});
