// @vitest-environment jsdom

// Spec 0131 -- the pages' minor React risks the hooks study found (group c):
// labels worked out from the clock while drawing ("away for three
// minutes", "Trophies are handed out in three hours") froze until
// something else redrew them, and two resets made by an effect drew the
// page once with the old state (the phone menu over a new page, the last
// room's game under a new room's address). Each is read off the real
// component; the resets frame by frame (a Profiler's onRender runs as each
// commit lands).

import { act, fireEvent, render, screen } from "@testing-library/react";
import { Profiler, useLayoutEffect } from "react";
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthState } from "../account/auth";
import { EMPTY_LOBBY, type LobbyState, type MatchView } from "../lobby/state";
import { forgetKept } from "../early/kept";

interface Held {
  auth: AuthState;
  lobby: LobbyState;
  rooms: Record<string, string>;
}
const held: Held = vi.hoisted(() => ({
  auth: { status: "loading" },
  lobby: {} as LobbyState,
  rooms: {},
}));

vi.mock("../account/AuthContext", () => ({
  useAuth: () => ({
    state: held.auth,
    signIn: () => Promise.resolve(null),
    signOut: () => Promise.resolve(),
    signOutEverywhere: () => Promise.resolve(1),
    sessionExpired: () => {},
    setUser: () => {},
  }),
  RequireAuth: ({ children }: { children: unknown }) => children,
}));
vi.mock("../shell/LobbyConnection", () => ({
  LobbyConnectionProvider: ({ children }: { children: unknown }) => children,
  useLobbyConnection: () => ({ lobby: held.lobby, setLobby: () => {}, send: () => {} }),
}));
// The watch page's table: which game it was handed, nothing more.
vi.mock("../battlefield/GameScreen", () => ({
  SPECTATE_LOADING_WORDS: ["Loading"],
  GameScreen: ({ match }: { match: MatchView }) => <div data-watching={match.matchId} />,
}));
vi.mock("../lobby/gameRequests", async (original) => ({
  ...(await original<typeof import("../lobby/gameRequests")>()),
  watchRoomAnswer: (roomId: string) =>
    Promise.resolve({
      kind: "match",
      match: { matchId: held.rooms[roomId], participants: [], status: "RUNNING" },
    }),
}));

import { ChatPanel } from "../lobby/LobbyChat";
import HallPage from "../hall/HallPage";
import type { Hall } from "../hall/hall";
import { Shell } from "../shell/Shell";
import WatchPage from "../match/WatchPage";

const me = { userId: "u-me", displayName: "Me", role: "PLAYER" };
const pat = { userId: "u-pat", displayName: "Pat" };

const json = (body: unknown) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } }),
  );
const settle = () =>
  act(async () => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
  });

beforeEach(() => {
  forgetKept();
  held.auth = { status: "authenticated", user: me };
  held.lobby = EMPTY_LOBBY;
  vi.useFakeTimers({
    toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"],
  });
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

const minutes = (n: number) =>
  act(() => {
    vi.advanceTimersByTime(n * 60_000);
  });

describe("F-0131-H · the chat's 'away for N minutes' moves with the clock", () => {
  it("Pat away for 3 minutes; 2 minutes on, the chat says 5", () => {
    held.lobby = {
      ...EMPTY_LOBBY,
      presence: [me, { ...pat, awaySince: new Date(Date.now() - 3 * 60_000).toISOString() }],
    };
    const line = {
      id: "1",
      fromUserId: pat.userId,
      displayName: pat.displayName,
      text: "brb",
      sentAt: new Date().toISOString(),
    };
    render(
      <ChatPanel
        lobby={held.lobby}
        me={me.userId}
        onSay={() => {}}
        onReact={() => {}}
        lines={[line]}
      />,
    );
    expect(screen.getByTitle("Pat, away for 3 minutes")).toBeTruthy();
    minutes(2);
    expect(screen.getByTitle("Pat, away for 5 minutes")).toBeTruthy();
  });
});

describe("F-0131-I · the Hall's countdown moves with the clock", () => {
  it("'Trophies are handed out in 3 hours'; 2 minutes later, 2 hours", async () => {
    held.lobby = { ...EMPTY_LOBBY, players: [me, pat] };
    const now = Date.now();
    const hall: Hall = {
      season: {
        number: 3,
        month: "2026-11",
        // Two hours and a minute left: "three hours" (rounded up); then two.
        endsAt: new Date(now + 2 * 3_600_000 + 60_000).toISOString(),
        places: [],
        games: 0,
      },
      belt: { holder: null, since: null, defences: 0, defendBy: null, idleDays: 3 },
      board: [],
      allTime: [],
      qualifying: [],
      records: [],
      rivalries: [],
      rival: null,
      latest: [],
      past: [],
      avatars: {},
      badges: [],
      progress: [],
    };
    vi.stubGlobal(
      "fetch",
      vi.fn(() => json(hall)),
    );
    render(
      <MemoryRouter>
        <HallPage />
      </MemoryRouter>,
    );
    await settle();
    const left = () => document.querySelector(".pa-hp-left b")?.textContent;
    expect(left()).toBe("3 hours");
    minutes(2);
    expect(left()).toBe("2 hours");
  });
});

/**
 * Every commit since the last take, as [look] saw the page then: a
 * Profiler's onRender for the page's own updates, and [Probe] for a
 * navigation (a Profiler above the routes is not told of those: it is
 * passed by, and only the routes beneath it draw again).
 */
function recorder(look: () => unknown) {
  const frames: unknown[] = [];
  const onRender = () => frames.push(look());
  function Probe() {
    useLocation();
    useLayoutEffect(() => {
      frames.push(look());
    });
    return null;
  }
  return { frames, onRender, Probe, take: () => frames.splice(0) };
}

describe("F-0131-J · following a link closes the phone menu before the new page is drawn", () => {
  it("menu open on the lobby; Deck Depot: never drawn open on the Deck Depot", () => {
    const toggle = () => document.querySelector<HTMLElement>(".pa-menu-toggle")!;
    const open = () => document.querySelector(".pa-header")!.classList.contains("pa-header-open");
    const rec = recorder(open);
    render(
      <MemoryRouter initialEntries={["/play"]}>
        <Profiler id="shell" onRender={rec.onRender}>
          <Routes>
            <Route element={<Shell />}>
              <Route path="/play" element={<p>Lobby</p>} />
              <Route path="/decks" element={<p>Decks</p>} />
            </Route>
          </Routes>
          <rec.Probe />
        </Profiler>
      </MemoryRouter>,
    );
    fireEvent.click(toggle());
    expect(open()).toBe(true);
    rec.take();
    fireEvent.click(screen.getByRole("link", { name: /Deck Depot/ }));
    expect(screen.getByText("Decks")).toBeTruthy();
    const seen = rec.take();
    expect(seen.length).toBeGreaterThan(0);
    expect(seen).toEqual(seen.map(() => false));
  });
});

describe("F-0131-K · spectating another game never draws the last room's game under it", () => {
  it("watching room A's game; Spectate room B: A's game is not drawn once B is", async () => {
    held.rooms = { "r-a": "m-a", "r-b": "m-b" };
    let go: (to: string) => void = () => {};
    function Steer() {
      const navigate = useNavigate();
      go = (to) => void navigate(to);
      return null;
    }
    const rec = recorder(
      () => document.querySelector("[data-watching]")?.getAttribute("data-watching") ?? "none",
    );
    render(
      <MemoryRouter initialEntries={["/watch/r-a"]}>
        <Steer />
        <Profiler id="watch" onRender={rec.onRender}>
          <Routes>
            <Route path="/watch/:roomId" element={<WatchPage />} />
          </Routes>
          <rec.Probe />
        </Profiler>
      </MemoryRouter>,
    );
    await settle();
    expect(document.querySelector("[data-watching]")?.getAttribute("data-watching")).toBe("m-a");
    rec.take();
    await act(async () => {
      go("/watch/r-b");
      await Promise.resolve();
    });
    await settle();
    const switched = rec.take();
    // From the first commit under room B: room A's game is gone.
    expect(switched.length).toBeGreaterThan(0);
    expect(switched.filter((watching) => watching === "m-a")).toEqual([]);
    expect(document.querySelector("[data-watching]")?.getAttribute("data-watching")).toBe("m-b");
  });
});
