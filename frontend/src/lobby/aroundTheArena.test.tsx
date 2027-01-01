// @vitest-environment jsdom

// The Lobby's "Around the Arena": what it says before the standings arrive, and
// of a player whose account has gone.

import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { EMPTY_LOBBY, type LobbyState, type Standings } from "./state";

const held: { lobby: LobbyState } = vi.hoisted(() => ({ lobby: {} as LobbyState }));
vi.mock("../account/AuthContext", () => ({
  useAuth: () => ({
    state: { status: "authenticated", user: { userId: "u-pat", displayName: "Pat" } },
  }),
}));
vi.mock("../shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({ lobby: held.lobby, setLobby: () => {}, send: () => {} }),
}));

import LobbyPage from "./LobbyPage";
import { PageNoticesProvider } from "../shell/PageNotices";

const pat = { userId: "u-pat", displayName: "Pat" };
const around = (over: Partial<LobbyState>) => {
  held.lobby = { ...EMPTY_LOBBY, connection: "open", ...over };
  render(
    <MemoryRouter>
      <PageNoticesProvider>
        <LobbyPage />
      </PageNoticesProvider>
    </MemoryRouter>,
  );
  const panel = screen.getByRole("heading", { name: "Around the Arena" }).closest("section")!;
  return panel
    .querySelector(".pa-around-body")!
    .textContent.replace(/\u00a0/g, " ")
    .trim();
};
const standings: Standings = {
  podium: [],
  last: null,
  belt: "u-gone",
  results: [{ winner: "u-gone", losers: ["u-pat"], turn: 9, draw: false, conceded: false }],
};

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(new Response(null, { status: 404 }))),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("says nothing of the Belt or the games until the standings are in", () => {
  expect(around({ players: [pat] })).toMatch(/^Belt holder\s*Latest Games$/);
});

it("says so once they are in and there is nobody and nothing", () => {
  expect(
    around({ players: [pat], standings: { podium: [], last: null, belt: null, results: [] } }),
  ).toBe("Belt holderNobody holds the Belt.Latest GamesNo games have finished yet.");
});

it("a holder whose account has gone still holds the Belt", () => {
  expect(around({ players: [pat], standings })).toBe(
    "Belt holderA former playerNot defended yetLatest GamesWA former player beat Pat on turn 9",
  );
});

it("names nobody before the player list has arrived", () => {
  const text = around({ standings });
  expect(text).not.toMatch(/former|Nobody|No games/);
});
