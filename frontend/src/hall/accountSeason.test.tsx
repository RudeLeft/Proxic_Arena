// @vitest-environment jsdom

// Account's "Your Season" after a game, and before the fifth game of a season.

import { act, cleanup, render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Hall } from "./hall";
import { forgetKept } from "../early/kept";
import { EMPTY_LOBBY, type LobbyState } from "../lobby/lobby";
import { hallOf, qualifyingRow, rankedRow } from "../testing/test-hall";

const held: { lobby: LobbyState } = vi.hoisted(() => ({ lobby: {} as LobbyState }));
vi.mock("../account/AuthContext", () => ({
  useAuth: () => ({
    state: {
      status: "authenticated",
      user: { userId: "u-pat", email: "pat@example.com", displayName: "Pat", role: "PLAYER" },
    },
  }),
}));
vi.mock("../shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({ lobby: held.lobby, setLobby: () => {}, send: () => {} }),
}));

import { AccountPage } from "../account/AccountPage";
import HallPage from "./HallPage";

let hall: Hall;
let reads = 0;
const settle = () =>
  act(async () => {
    for (let i = 0; i < 8; i++) await Promise.resolve();
  });
/** Opens [page]; returns how to draw it again with the lobby as it now is. */
async function open(Page: typeof AccountPage | typeof HallPage) {
  const at = () => (
    <MemoryRouter>
      <Page />
    </MemoryRouter>
  );
  const { rerender } = render(at());
  await settle();
  return async () => {
    rerender(at());
    await settle();
  };
}
const gameEnds = () => {
  held.lobby = { ...held.lobby, standings: { podium: [], last: null, belt: null } };
};
const place = () => document.querySelector(".pa-season-place-text")!.textContent;
const notes = () =>
  [...document.querySelectorAll(".pa-season-badges .pa-hp-chip-tip")].map((t) => t.textContent);

beforeEach(() => {
  forgetKept();
  reads = 0;
  hall = hallOf({ board: [rankedRow("u-ash", 1), rankedRow("u-pat", 2)] });
  held.lobby = {
    ...EMPTY_LOBBY,
    players: [{ userId: "u-pat", displayName: "Pat" }],
    standings: { podium: [], last: null, belt: null },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      if (url !== "/api/hall") return Promise.resolve(new Response(null, { status: 404 }));
      reads += 1;
      return Promise.resolve(new Response(JSON.stringify(hall)));
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Your Season keeps up with the games", () => {
  it("a Hall visit, a game, then Account: the new place, not the kept one", async () => {
    await open(HallPage);
    cleanup();
    await open(AccountPage);
    expect(place()).toBe("Your place2nd of 210 points behind 1st");
    expect(reads).toBe(1);
    cleanup();
    gameEnds();
    hall = hallOf({ board: [rankedRow("u-pat", 1), rankedRow("u-ash", 2)] });
    await open(AccountPage);
    expect(place()).toBe("Your place1st of 2Top of the leaderboard");
    expect(reads).toBe(2);
  });

  it("a game that ends while Account is open", async () => {
    const again = await open(AccountPage);
    gameEnds();
    hall = hallOf({ board: [rankedRow("u-pat", 1), rankedRow("u-ash", 2)] });
    await again();
    expect(place()).toBe("Your place1st of 2Top of the leaderboard");
  });

  it("the same points as the place above: level with it", async () => {
    hall = hallOf({
      board: [rankedRow("u-ash", 1, { rating: 1100 }), rankedRow("u-pat", 2, { rating: 1100 })],
    });
    await open(AccountPage);
    expect(place()).toBe("Your place2nd of 2Level with 1st");
  });
});

it("before the fifth game, badges say the level reached and the run's length", async () => {
  const at = "2026-12-01T00:00:00Z";
  hall = hallOf({
    qualifying: [qualifyingRow("u-pat")],
    badges: [
      { key: "on-fire", holders: [{ userId: "u-pat", at, run: 7 }] },
      { key: "games", holders: [{ userId: "u-pat", at, level: 2 }] },
    ],
  });
  await open(AccountPage);
  expect(notes()).toEqual([
    "On Fire, Rare: 7 wins in a row (a loss or a draw ends the run).",
    "Veteran, Common: Played 10 games, then 25 for Veteran and 100 for Centurion.",
  ]);
});
