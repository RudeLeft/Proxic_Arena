// @vitest-environment jsdom

// Spec 0133 -- the Lobby redesign, drawn from a lobby state: the title row
// (its count line gone since spec 0140), Players in two groups that never
// fold (with "(you)", "Last seen ..." since spec 0144, and a word instead of
// a faded Invite), the invitation as the gold
// card at the top of Open rooms (and nowhere else on the Lobby), Games being
// played apart from Open rooms, Around the Arena from STANDINGS alone, and the
// chat's empty line. The browser specs drive the same things between two real
// players (e2e/lobby.spec.ts).

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthState } from "./auth";
import { EMPTY_LOBBY, reduceLobby, type DirectoryRoom, type LobbyState } from "./lobby";
import { forgetKept } from "./kept";
import { invitationPopUpOn } from "./notices";

interface Held {
  auth: AuthState;
  lobby: LobbyState;
  sent: unknown[];
}

const held: Held = vi.hoisted(() => ({
  auth: { status: "loading" },
  lobby: {} as LobbyState,
  sent: [],
}));

const send = (message: unknown) => held.sent.push(message);
const setLobby = () => {};

vi.mock("./AuthContext", () => ({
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
vi.mock("./shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({ lobby: held.lobby, setLobby, send }),
}));

import LobbyPage from "./LobbyPage";
import { PageNoticesProvider, usePageNotices } from "./shell/PageNotices";
import { NoticeStack } from "./NoticeStack";

const NOW = Date.now();
const me = { userId: "u-pat", displayName: "Pat", role: "PLAYER" };
const rude = { userId: "u-rude", displayName: "RudeLeft" };
const ash = { userId: "u-ash", displayName: "Ash" };
const cole = { userId: "u-cole", displayName: "Cole" };
const dana = { userId: "u-dana", displayName: "Dana" };
const bree = {
  userId: "u-bree",
  displayName: "Bree",
  lastSeenAt: new Date(NOW - 26 * 3_600_000).toISOString(),
};
const eli = { userId: "u-eli", displayName: "Eli" };

const room = (over: Partial<DirectoryRoom>): DirectoryRoom => ({
  roomId: "r",
  name: "Room",
  hostUserId: "u",
  status: "OPEN",
  desiredPlayerCount: 2,
  seats: [],
  clearsAt: null,
  held: null,
  ...over,
});

const friday = room({
  roomId: "r-friday",
  name: "Friday night",
  hostUserId: rude.userId,
  seats: [
    { seatNumber: 1, userId: rude.userId, displayName: "RudeLeft", ready: false, isHost: true },
  ],
  held: { userId: me.userId, displayName: "Pat", asked: false },
});
const ashRoom = room({
  roomId: "r-ash",
  name: "Ash's room",
  hostUserId: ash.userId,
  seats: [{ seatNumber: 1, userId: ash.userId, displayName: "Ash", ready: true, isHost: true }],
});
const lateGame = room({
  roomId: "r-late",
  name: "Late game",
  hostUserId: cole.userId,
  status: "IN_MATCH",
  spectatable: true,
  seats: [
    { seatNumber: 1, userId: cole.userId, displayName: "Cole", ready: true, isHost: true },
    { seatNumber: 2, userId: dana.userId, displayName: "Dana", ready: true, isHost: false },
  ],
});

/** Pat's lobby just after RudeLeft invites him, as on canvas 1. */
function patsLobby(over: Partial<LobbyState> = {}): LobbyState {
  const withStandings = reduceLobby(
    { ...EMPTY_LOBBY, players: [me, rude, ash, cole, dana, bree, eli] },
    {
      type: "STANDINGS",
      podium: [],
      belt: me.userId,
      // Five days from now, never a fixed date: a fixed one made the "defend by
      // tomorrow" reminder appear the day before it, and test 6 failed (2026-12-08).
      beltDefendBy: new Date(NOW + 5 * 86_400_000).toISOString(),
      beltDefences: 2,
      results: [
        { winner: me.userId, loser: rude.userId, turn: 12, draw: false, conceded: false },
        { winner: ash.userId, loser: cole.userId, turn: 9, draw: false, conceded: true },
        { winner: dana.userId, loser: bree.userId, turn: 15, draw: true, conceded: false },
      ],
    },
  );
  return {
    ...withStandings,
    connection: "open",
    presence: [me, rude, ash, cole, dana],
    rooms: [ashRoom, friday, lateGame],
    invitation: { roomId: friday.roomId, roomName: friday.name, from: rude },
    ...over,
  };
}

const serve = () =>
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      Promise.resolve(
        new Response(
          JSON.stringify(url === "/api/decks" ? { mine: [], sharedWithMe: [] } : { room: null }),
          { status: url === "/api/decks" || url.startsWith("/api/rooms") ? 200 : 404 },
        ),
      ),
    ),
  );

const settle = () =>
  act(async () => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
  });

const lobbyPage = async () => {
  serve();
  const view = render(
    <MemoryRouter initialEntries={["/play"]}>
      <LobbyPage />
    </MemoryRouter>,
  );
  await settle();
  return view;
};

beforeEach(() => {
  forgetKept();
  held.auth = { status: "authenticated", user: me };
  held.lobby = patsLobby();
  held.sent = [];
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("STANDINGS for Around the Arena (spec 0133)", () => {
  it("reads the defences and the results, newest first, and drops a malformed one", () => {
    const state = reduceLobby(EMPTY_LOBBY, {
      type: "STANDINGS",
      podium: [],
      belt: "u-pat",
      beltDefences: 2,
      results: [
        { winner: "u-pat", loser: "u-rude", turn: 12, draw: false, conceded: true },
        { winner: "u-ash" },
        { winner: "u-dana", loser: "u-bree", draw: true },
      ],
    });
    expect(state.standings?.beltDefences).toBe(2);
    expect(state.standings?.results).toEqual([
      { winner: "u-pat", loser: "u-rude", turn: 12, draw: false, conceded: true },
      { winner: "u-dana", loser: "u-bree", turn: null, draw: true, conceded: false },
    ]);
  });

  it("an older server's STANDINGS (no new fields) reads as none", () => {
    const state = reduceLobby(EMPTY_LOBBY, { type: "STANDINGS", podium: [] });
    expect(state.standings?.beltDefences).toBe(0);
    expect(state.standings?.results).toEqual([]);
  });
});

describe("the Lobby page (spec 0133)", () => {
  it("1: one title row; no 'Play a game' panel (spec 0140: no count line; spec 0159: Open a room in Open Rooms)", async () => {
    held.lobby = patsLobby({ invitation: null });
    await lobbyPage();
    expect(screen.getByRole("heading", { level: 1, name: "Lobby" })).toBeTruthy();
    // Spec 0140 (1): the title stands alone.
    expect(document.querySelector(".pa-page-sub")).toBeNull();
    expect(
      screen.queryByText("Five players online · two rooms open · one game being played"),
    ).toBeNull();
    // Spec 0159: "Lobby" stands alone; the room-name box and Open a room are
    // in the Open Rooms panel's title row, on the right of its title.
    const head = document.querySelector(".pa-page-head") as HTMLElement;
    expect(head.querySelector("form, input, button")).toBeNull();
    const rooms = screen.getByRole("region", { name: "Open Rooms" });
    const roomsHead = rooms.querySelector(":scope > .pa-panel-head") as HTMLElement;
    const form = roomsHead.querySelector("form.pa-panel-actions.pa-open-room") as HTMLElement;
    expect(form.previousElementSibling?.textContent).toBe("Open Rooms");
    expect(within(form).getByRole("button", { name: "Open a room" }).className).toBe(
      "pa-btn pa-btn-main pa-btn-sm",
    );
    const name = within(form).getByRole<HTMLInputElement>("textbox", {
      name: "Room name (optional)",
    });
    expect(name.maxLength).toBe(17); // spec 0259 item 7
    expect(screen.getAllByRole("button", { name: "Open a room" })).toHaveLength(1);
    expect(screen.queryByText("Play a game")).toBeNull();
  });

  it("0159: the form in the Open Rooms title row opens a room with its name, then empties", async () => {
    held.lobby = patsLobby({ invitation: null });
    await lobbyPage();
    const rooms = screen.getByRole("region", { name: "Open Rooms" });
    const name = within(rooms).getByRole<HTMLInputElement>("textbox", {
      name: "Room name (optional)",
    });
    fireEvent.change(name, { target: { value: "Friday fun" } });
    fireEvent.submit(name.form!);
    await settle();
    const calls = (fetch as unknown as { mock: { calls: [string, RequestInit?][] } }).mock.calls;
    const post = calls.find(([url, init]) => url === "/api/rooms" && init?.method === "POST");
    expect(post?.[1]?.body).toBe(JSON.stringify({ name: "Friday fun" }));
    expect(name.value).toBe("");
  });

  it("F-0133-A: Online and Offline always open, last seen, words not faded buttons, (you)", async () => {
    await lobbyPage();
    const players = screen.getByRole("region", { name: "Players" });
    const online = within(players).getByRole("list", { name: /^Online/ });
    const offline = within(players).getByRole("list", { name: /^Offline/ });
    expect(within(players).getByRole("heading", { name: "Online 5" })).toBeTruthy();
    expect(within(players).getByRole("heading", { name: "Offline 2" })).toBeTruthy();
    // Nothing to fold.
    expect(within(players).queryByRole("button", { name: /Offline/ })).toBeNull();
    expect(players.querySelector("[aria-expanded]")).toBeNull();
    // Offline: greyed, with the last-seen line from PLAYERS.
    expect(within(offline).getByText("Last seen yesterday")).toBeTruthy();
    expect(within(offline).getByText("Offline")).toBeTruthy();
    expect(offline.querySelectorAll(".pa-player-face-off").length).toBe(2);
    // A word, not a faded button.
    const row = (name: string) => within(online).getByText(name).closest("li")!;
    expect(within(row("RudeLeft")).getByText("In a room")).toBeTruthy();
    expect(within(row("Cole")).getByText("In a game")).toBeTruthy();
    expect(within(row("Cole")).queryByRole("button")).toBeNull();
    expect(players.querySelector("button[disabled]")).toBeNull();
    // You, in your place (by name: after Dana), marked.
    expect(within(row("Pat")).getByText("(you)")).toBeTruthy();
    const names = [...online.querySelectorAll(".pa-player-name")].map(
      (n) => n.firstChild?.textContent,
    );
    expect(names).toEqual(["Ash", "Cole", "Dana", "Pat", "RudeLeft"]);
  });

  it("F-0133-B: the invitation is the gold card at the top of Open rooms, and Accept and Decline send", async () => {
    await lobbyPage();
    const rooms = screen.getByRole("region", { name: "Open Rooms" });
    const cards = within(rooms).getAllByRole("article");
    expect(cards[0]!.getAttribute("aria-labelledby")).toBeTruthy();
    expect(within(cards[0]!).getByRole("heading", { name: "Friday night" })).toBeTruthy();
    expect(cards[0]!.className).toContain("pa-room-invited");
    expect(within(cards[0]!).getByText("Invitation for you")).toBeTruthy();
    expect(within(cards[0]!).getByText(/^RudeLeft invited you · your seat is held/)).toBeTruthy();
    expect(within(cards[0]!).getByText("Held for you")).toBeTruthy();
    fireEvent.click(within(cards[0]!).getByRole("button", { name: "Accept" }));
    fireEvent.click(within(cards[0]!).getByRole("button", { name: "Decline" }));
    expect(held.sent).toEqual([
      { type: "INVITE_ACCEPT", roomId: "r-friday" },
      { type: "INVITE_DECLINE" },
    ]);
    // Only one Accept on the page: the card's.
    expect(screen.getAllByRole("button", { name: "Accept" })).toHaveLength(1);
  });

  it("UI-004: an invitation whose room the list has not brought yet is still a gold card", async () => {
    held.lobby = patsLobby({ rooms: [ashRoom] });
    await lobbyPage();
    const rooms = screen.getByRole("region", { name: "Open Rooms" });
    const first = within(rooms).getAllByRole("article")[0]!;
    expect(within(first).getByText("Invitation for you")).toBeTruthy();
    fireEvent.click(within(first).getByRole("button", { name: "Accept" }));
    expect(held.sent).toEqual([{ type: "INVITE_ACCEPT", roomId: "r-friday" }]);
  });

  it("F-0133-D: a running game is under Games being played, not Open rooms", async () => {
    await lobbyPage();
    const rooms = screen.getByRole("region", { name: "Open Rooms" });
    const games = screen.getByRole("region", { name: "Games Being Played" });
    expect(within(rooms).queryByText("Late game")).toBeNull();
    const game = within(games).getByRole("article", { name: "Late game" });
    expect(game.textContent).toContain("Cole vs Dana");
    expect(within(game).getByText("Live")).toBeTruthy();
    expect(
      within(game)
        .getByRole("link", { name: /Spectate/ })
        .getAttribute("href"),
    ).toBe("/watch/r-late");
  });

  it("F-0133-E: Around the Arena shows the holder, defences, defend-by and the last three results", async () => {
    await lobbyPage();
    const around = screen.getByRole("region", { name: "Around the Arena" });
    expect(around.querySelector(".pa-around-holder")!.textContent).toContain("Pat");
    expect(within(around).getByText(/^Defended twice · defend by /)).toBeTruthy();
    const lines = [...around.querySelectorAll(".pa-around-result")].map((li) => li.textContent);
    expect(lines).toEqual([
      "WPat beat RudeLeft on turn\u00a012",
      "WAsh beat Cole on turn\u00a09 · Cole conceded",
      "DDana and Bree drew on turn\u00a015",
    ]);
    // Spec 0140 (3, F-0140-C): a link styled as a second button, no arrow.
    const hallLink = within(around).getByRole("link", { name: "Open Hall of Champions" });
    expect(hallLink.getAttribute("href")).toBe("/hall");
    expect(hallLink.className).toBe("pa-btn pa-btn-sm pa-btn-second pa-btn-hall");
    expect(hallLink.textContent).toBe("Open Hall of Champions");
  });

  it("F-0133-E: Around the Arena reads nothing of its own (no /api/hall)", async () => {
    await lobbyPage();
    const asked = (globalThis.fetch as unknown as { mock: { calls: [string][] } }).mock.calls.map(
      (call) => call[0],
    );
    expect(asked.filter((url) => url.startsWith("/api/hall"))).toEqual([]);
  });

  it("7: the chat's title is a panel title, and an empty chat says so", async () => {
    await lobbyPage();
    const chat = screen.getByRole("region", { name: "Chat" });
    expect(chat.querySelector("h2")!.className).toContain("pa-panel-title");
    expect(within(chat).getByText("No messages posted.")).toBeTruthy();
  });

  it("6: your own room is the hero at the top of the middle column, and Open a room goes", async () => {
    held.lobby = patsLobby({
      invitation: null,
      room: {
        roomId: "r-mine",
        name: "Pat's room",
        hostUserId: me.userId,
        presetId: "open-format",
        desiredPlayerCount: 2,
        status: "OPEN",
        revision: 1,
        everyoneReady: false,
        members: [
          {
            ...me,
            seatNumber: 1,
            ready: false,
            isHost: true,
            deckSelected: false,
            selectedDeckId: null,
            selectedDeckName: null,
          },
        ],
      },
    });
    await lobbyPage();
    const main = document.querySelector(".pa-lobby-main")!;
    const hero = main.firstElementChild!;
    expect(hero.className).toContain("pa-room-mine");
    expect(within(hero as HTMLElement).getByText("Your room")).toBeTruthy();
    expect(within(hero as HTMLElement).getByRole("heading", { name: "Pat's room" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Open a room" })).toBeNull();
    expect(screen.getByRole("list", { name: "Getting the game going" })).toBeTruthy();
  });
});

describe("the invitation's pop-up (spec 0133, question A; UI-004)", () => {
  it("is not shown on the Lobby, and is on every other page", () => {
    expect(invitationPopUpOn("/play")).toBe(false);
    for (const path of ["/hall", "/decks", "/account", "/admin", "/game", "/watch/r"]) {
      expect(invitationPopUpOn(path), path).toBe(true);
    }
  });

  function Titles() {
    return (
      <ul>
        {usePageNotices().map((n) => (
          <li key={n.key}>{n.title}</li>
        ))}
      </ul>
    );
  }
  const noticesOn = (path: string) => {
    serve();
    render(
      <MemoryRouter initialEntries={[path]}>
        <PageNoticesProvider>
          <Routes>
            <Route path="*" element={<Titles />} />
          </Routes>
        </PageNoticesProvider>
      </MemoryRouter>,
    );
  };

  it("the provider leaves it off while the Lobby is the page shown", () => {
    noticesOn("/play");
    expect(screen.queryByText("RudeLeft invited you to Friday night")).toBeNull();
  });

  it("the provider shows it on the Hall", () => {
    noticesOn("/hall");
    expect(screen.getByText("RudeLeft invited you to Friday night")).toBeTruthy();
  });
});

describe("the Lobby page while an update is coming (spec 0146; spec 0153)", () => {
  it("Open a room is off, with no line beside it; it comes back when the hold ends", async () => {
    held.lobby = patsLobby({ invitation: null, updateWaiting: true });
    const view = await lobbyPage();
    // Spec 0159: the button is in the Open Rooms title row.
    const head = screen
      .getByRole("region", { name: "Open Rooms" })
      .querySelector(":scope > .pa-panel-head") as HTMLElement;
    const open = within(head).getByRole<HTMLButtonElement>("button", { name: "Open a room" });
    expect(open.disabled).toBe(true);
    // Spec 0153 — the reason is the page's Update notice, not a line here.
    expect(head.querySelector(".pa-room-warning")).toBeNull();
    expect(within(head).queryByRole("status")).toBeNull();
    expect(head.textContent).not.toContain("An update is coming");
    expect(open.getAttribute("aria-describedby")).toBeNull();

    held.lobby = patsLobby({ invitation: null, updateWaiting: false });
    view.rerender(
      <MemoryRouter initialEntries={["/play"]}>
        <LobbyPage />
      </MemoryRouter>,
    );
    await settle();
    expect(
      within(head).getByRole<HTMLButtonElement>("button", { name: "Open a room" }).disabled,
    ).toBe(false);
    expect(within(head).queryByRole("status")).toBeNull();
  });
});

describe("the Update notice on every page (spec 0153)", () => {
  afterEach(() => vi.useRealTimers());

  const stackOn = (path: string) => {
    serve();
    const tree = () => (
      <MemoryRouter initialEntries={[path]}>
        <PageNoticesProvider>
          <Routes>
            <Route path="*" element={<Stack />} />
          </Routes>
        </PageNoticesProvider>
      </MemoryRouter>
    );
    const view = render(tree());
    return { view, again: () => view.rerender(tree()) };
  };
  function Stack() {
    return <NoticeStack notices={usePageNotices()} place="page" />;
  }
  const card = () => document.querySelector<HTMLElement>('[data-notice="update-waiting"]');

  for (const path of ["/play", "/hall", "/decks", "/account", "/admin", "/game", "/watch/r"]) {
    it(`is on ${path} while the hold is on, with no close and no fade, and goes when it ends`, () => {
      vi.useFakeTimers();
      held.lobby = patsLobby({ invitation: null, updateWaiting: true });
      const { view, again } = stackOn(path);
      const shown = card();
      expect(shown).not.toBeNull();
      expect(shown?.className).toContain("pa-note-blue");
      expect(shown?.querySelector(".pa-note-label")?.textContent).toBe("Update");
      expect(shown?.querySelector(".pa-note-title")?.textContent).toBe("An update is coming");
      expect(shown?.querySelector(".pa-note-line")?.textContent).toBe(
        "New games start again in a few minutes. A game already being played finishes as usual.",
      );
      expect(shown?.querySelector(".pa-note-close")).toBeNull();
      expect(shown?.querySelector(".pa-note-bar")).toBeNull();
      // News fades after NEWS_MS (8 s); this one is still there well after.
      act(() => {
        vi.advanceTimersByTime(30_000);
      });
      expect(card()).not.toBeNull();

      held.lobby = patsLobby({ invitation: null, updateWaiting: false });
      again();
      expect(card()).toBeNull();
      view.unmount();
    });
  }
});
