// @vitest-environment jsdom

// Each page's data read once per load. The Hall read
// /api/hall twice on every cold load: once on opening, and again when the
// lobby socket's first STANDINGS arrived (the list as it stands on joining,
// which the page had just read). It still reads again when a finished game
// moves the standings.

import { render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hallOf } from "../testing/test-hall";
import { json, settle } from "../testing/test-page";
import { EMPTY_LOBBY, type LobbyState, type Standings } from "../lobby/state";
import { forgetKept } from "../early/kept";

const held = vi.hoisted(() => ({ lobby: {} as LobbyState }));

vi.mock("../account/AuthContext", () => ({
  useAuth: () => ({
    state: { status: "authenticated", user: { userId: "u-me", displayName: "Me" } },
  }),
}));
vi.mock("../shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({ lobby: held.lobby, setLobby: () => {}, send: () => {} }),
}));

import HallPage from "./HallPage";

// The standings' title names the season by its number, so it tells the reads
// apart ("Season 1 Standings", then "Season 2 Standings").
const hall = (season: number) =>
  hallOf({
    season: {
      ...hallOf().season,
      number: season,
      endsAt: new Date(Date.now() + 86_400_000).toISOString(),
    },
  });

const standings = (belt: string | null): Standings => ({ podium: [], last: null, belt });

let answers: (() => void)[] = [];
let reads = 0;

beforeEach(() => {
  forgetKept();
  held.lobby = EMPTY_LOBBY;
  answers = [];
  reads = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      if (url !== "/api/hall") return Promise.resolve(new Response("{}", { status: 404 }));
      reads += 1;
      const season = reads;
      // Each answer waits until the test lets it go, so the socket's list can arrive first.
      return new Promise<Response>((resolve) => {
        answers.push(() => resolve(json(hall(season))));
      });
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const draw = () => (
  <MemoryRouter>
    <HallPage />
  </MemoryRouter>
);

describe("the Hall reads /api/hall once per load", () => {
  it("not again for the socket's first standings, even while the first read is out", async () => {
    const view = render(draw());
    expect(reads).toBe(1);
    // The socket joins and sends the standings before the Hall has answered.
    held.lobby = { ...EMPTY_LOBBY, standings: standings(null) };
    view.rerender(draw());
    await settle();
    expect(reads).toBe(1);
    // The first read still lands.
    answers[0]!();
    await settle();
    expect(screen.getByText("Season 1 Standings")).toBeTruthy();

    // A finished game moves the standings: read again, and that one is shown.
    held.lobby = { ...EMPTY_LOBBY, standings: standings("u-pat") };
    view.rerender(draw());
    await settle();
    expect(reads).toBe(2);
    answers[1]!();
    await settle();
    expect(screen.getByText("Season 2 Standings")).toBeTruthy();
  });

  it("opened with the standings already in (an in-app visit): one read", async () => {
    held.lobby = { ...EMPTY_LOBBY, standings: standings(null) };
    render(draw());
    await settle();
    expect(reads).toBe(1);
  });

  it("an older read never replaces a newer one", async () => {
    held.lobby = { ...EMPTY_LOBBY, standings: standings(null) };
    const view = render(draw());
    held.lobby = { ...EMPTY_LOBBY, standings: standings("u-pat") };
    view.rerender(draw());
    await settle();
    expect(reads).toBe(2);
    answers[1]!();
    await settle();
    answers[0]!();
    await settle();
    expect(screen.getByText("Season 2 Standings")).toBeTruthy();
  });

  it("still draws under StrictMode's double effects", async () => {
    render(<StrictMode>{draw()}</StrictMode>);
    await settle();
    for (const answer of answers) answer();
    await settle();
    // The standings' title (the title row has no season line now).
    expect(screen.getByRole("heading", { name: / Standings$/ })).toBeTruthy();
  });
});
