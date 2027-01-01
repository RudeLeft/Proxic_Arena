// @vitest-environment jsdom

// The owner's choice: the pages' items read off the real
// components, by what a player sees: the deck check's red card and its OPEN
// DECK DEPOT button, Deck Depot's marks, a bad watch link, Account while it
// loads, the stale "could not be reached" notice, and "turn 41" kept whole.
// The keyboard items (1, 3, 4) and the room name (7) are browser tests
// (e2e/pages-keyboard.spec.ts): jsdom has no Tab key and no letters' widths.

import { act, fireEvent, render, screen } from "@testing-library/react";
import { useSyncExternalStore } from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { json, settle } from "./test-page";
import { EMPTY_LOBBY, type LobbyState, type RoomView } from "../lobby/state";
import { forgetKept } from "../early/kept";
import { wordsOf } from "./test-screen";

// The shell's lobby connection, as a little store a test changes.
const store = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  return {
    lobby: null as unknown as LobbyState,
    listeners,
    set(next: LobbyState) {
      store.lobby = next;
      for (const tell of listeners) tell();
    },
  };
});
vi.mock("../shell/LobbyConnection", () => ({
  useLobbyConnection: () => {
    const lobby = useSyncExternalStore(
      (tell) => {
        store.listeners.add(tell);
        return () => store.listeners.delete(tell);
      },
      () => store.lobby,
    );
    return {
      lobby,
      setLobby: (change: LobbyState | ((previous: LobbyState) => LobbyState)) =>
        store.set(typeof change === "function" ? change(store.lobby) : change),
      send: () => {},
    };
  },
}));
vi.mock("../account/AuthContext", () => ({
  useAuth: () => ({
    state: { status: "authenticated", user: { userId: "u-me", displayName: "Me" } },
    signOut: () => Promise.resolve(),
    setUser: () => {},
  }),
}));
// The watch page's table is not under test here.
vi.mock("../battlefield/GameScreen", () => ({
  SPECTATE_LOADING_WORDS: ["Finding the game…"],
  GameScreen: () => <div>a game</div>,
}));

import DecksPage from "../depot/DecksPage";
import WatchPage from "../match/WatchPage";
import { AccountEmail } from "../account/AccountEmail";
import { NoticeStack } from "../shell/NoticeStack";
import { PageNoticesProvider, usePageNotices } from "../shell/PageNotices";
import { resultWords } from "../lobby/lobbyView";
import { peopleOf } from "../base/people";

/** Where the page went. */
function Where() {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{pathname + search}</output>;
}

beforeEach(() => {
  forgetKept();
  store.lobby = EMPTY_LOBBY;
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("item 9: the deck check, marked in Deck Depot", () => {
  const room: RoomView = {
    roomId: "r1",
    name: "Me's room",
    hostUserId: "u-me",
    presetId: "open",
    desiredPlayerCount: 2,
    status: "OPEN",
    revision: 3,
    everyoneReady: true,
    members: [
      {
        userId: "u-me",
        displayName: "Me",
        seatNumber: 1,
        ready: true,
        isHost: true,
        deckSelected: true,
        selectedDeckId: "d-oracle",
        selectedDeckName: "interaction-deck",
      },
    ],
  };

  function Notices() {
    return <NoticeStack notices={usePageNotices()} place="page" />;
  }

  it("the red card says the sentence, names no card, and OPEN IN DECK DEPOT opens Deck Depot on that deck", () => {
    store.lobby = {
      ...EMPTY_LOBBY,
      connection: "open",
      room,
      setupProblem: {
        roomId: "r1",
        errorCode: "NOT_PLAYABLE_YET",
        detail: "Some cards in this deck can't be played yet. They're marked in Deck Depot.",
        computer: false,
      },
    };
    render(
      <MemoryRouter initialEntries={["/play"]}>
        <PageNoticesProvider>
          <Notices />
          <Where />
        </PageNoticesProvider>
      </MemoryRouter>,
    );
    const card = document.querySelector(".pa-note-red")!;
    expect(card.textContent).toContain("Your Deck Needs Attention");
    expect(card.textContent).toContain(
      "Some cards in this deck can't be played yet. They're marked in Deck Depot.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Open in Deck Depot" }));
    expect(screen.getByTestId("where").textContent).toBe("/decks?deck=d-oracle");
    // The card goes with the click, so it never covers the deck it opened.
    expect(screen.queryByText("Your Deck Needs Attention")).toBeNull();
  });

  it("the computer's deck is named as such, and the button opens that deck", () => {
    const [me] = room.members;
    store.lobby = {
      ...EMPTY_LOBBY,
      connection: "open",
      room: {
        ...room,
        members: [me!, { ...me!, userId: "c", computer: "EASY", selectedDeckId: "d-its" }],
      },
      setupProblem: { roomId: "r1", errorCode: "NOT_PLAYABLE_YET", detail: "x", computer: true },
    };
    render(
      <MemoryRouter initialEntries={["/play"]}>
        <PageNoticesProvider>
          <Notices />
          <Where />
        </PageNoticesProvider>
      </MemoryRouter>,
    );
    expect(screen.getByText("The Computer's Deck Needs Attention")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Open in Deck Depot" }));
    expect(screen.getByTestId("where").textContent).toBe("/decks?deck=d-its");
  });

  it("any other deck problem has no button", () => {
    store.lobby = {
      ...EMPTY_LOBBY,
      connection: "open",
      room,
      setupProblem: {
        roomId: "r1",
        errorCode: "DECK_REQUIRED",
        detail: "Choose a deck.",
        computer: false,
      },
    };
    render(
      <MemoryRouter>
        <PageNoticesProvider>
          <Notices />
        </PageNoticesProvider>
      </MemoryRouter>,
    );
    expect(document.querySelector(".pa-note-red")!.textContent).toContain("Choose a deck.");
    expect(screen.queryByRole("button", { name: "Open in Deck Depot" })).toBeNull();
  });

  const entry = (lineNumber: number, cardName: string, notPlayable = false) => ({
    lineNumber,
    quantity: 4,
    cardName,
    resolutionStatus: "RESOLVED",
    category: "CREATURE" as const,
    notPlayable,
  });
  const decks = {
    "d-oracle": [
      entry(1, "Raging Goblin"),
      entry(2, "Oracle of the Alpha", true),
      entry(3, "Faceless Agent", true),
    ],
    "d-fine": [entry(1, "Raging Goblin"), entry(2, "Gray Ogre")],
  } as const;

  function depotAt(path: string) {
    vi.stubGlobal("fetch", (url: string) => {
      if (url === "/api/decks") {
        const summary = (deckId: string, displayName: string) => ({
          deckId,
          displayName,
          totalCards: 60,
          distinctCards: 3,
          importedAt: "2026-12-18T00:00:00Z",
          ownerDisplayName: "Me",
        });
        return json({
          mine: [summary("d-oracle", "interaction-deck"), summary("d-fine", "fine-deck")],
          sharedWithMe: [],
        });
      }
      const id = /\/api\/decks\/([^/]+)$/.exec(url)?.[1] as keyof typeof decks | undefined;
      if (id && decks[id]) {
        return json({
          access: "OWNER",
          ownerDisplayName: "Me",
          deckId: id,
          displayName: id === "d-oracle" ? "interaction-deck" : "fine-deck",
          totalCards: 60,
          distinctCards: decks[id].length,
          importedAt: "2026-12-18T00:00:00Z",
          entries: decks[id],
        });
      }
      return json({ shares: [], candidates: [] });
    });
    return render(
      <MemoryRouter initialEntries={[path]}>
        <DecksPage />
      </MemoryRouter>,
    );
  }

  // The owner's choice: the words end each card's name line, not on its picture.
  it("opened from the button, the deck's line names every card and each name line says so", async () => {
    depotAt("/decks?deck=d-oracle");
    await settle();
    expect(screen.getByRole("heading", { name: "interaction-deck" })).toBeTruthy();
    expect(
      screen.getByText("Can't be played yet: Oracle of the Alpha and Faceless Agent"),
    ).toBeTruthy();
    const tagged = screen
      .getAllByText("Not playable yet")
      .map((tag) => wordsOf(tag.closest("figcaption")));
    expect(tagged).toEqual([
      "Oracle of the Alpha Not playable yet",
      "Faceless Agent Not playable yet",
    ]);
  });

  it("a playable deck has neither", async () => {
    depotAt("/decks?deck=d-fine");
    await settle();
    expect(screen.getByRole("heading", { name: "fine-deck" })).toBeTruthy();
    expect(screen.queryByText(/Can't be played yet/)).toBeNull();
    expect(screen.queryByText("Not playable yet")).toBeNull();
  });
});

describe("item 6: a bad watch link", () => {
  it("says the game wasn't found, and Back to Lobby opens the Lobby", async () => {
    vi.stubGlobal("fetch", () =>
      json({ errorCode: "INVALID_ROOM_ID", detail: "No such room." }, 400),
    );
    render(
      <MemoryRouter initialEntries={["/watch/nope"]}>
        <Routes>
          <Route path="/watch/:roomId" element={<WatchPage />} />
          <Route path="/play" element={<Where />} />
        </Routes>
      </MemoryRouter>,
    );
    await settle();
    expect(screen.getByRole("heading", { name: "That Game Wasn't Found" })).toBeTruthy();
    expect(screen.queryByText("Finding the game…")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Back to Lobby" }));
    expect(screen.getByTestId("where").textContent).toBe("/play");
  });
});

describe("item 8: Account while it loads", () => {
  it("the Email box says Loading…, never the sample address, until the address comes", async () => {
    let answer: (response: Response) => void = () => {};
    vi.stubGlobal("fetch", () => new Promise<Response>((resolve) => (answer = resolve)));
    render(<AccountEmail />);
    const box = screen.getByLabelText<HTMLInputElement>("Email Address");
    expect(box.placeholder).toBe("Loading…");
    expect(box.placeholder).not.toContain("example.com");
    await act(async () => {
      answer(new Response(JSON.stringify({ email: "me@proxic.test" }), { status: 200 }));
      for (let i = 0; i < 6; i++) await Promise.resolve();
    });
    expect(box.value).toBe("me@proxic.test");
  });
});

describe("item 11: 'could not be reached' goes when the connection is back", () => {
  it("is gone once Reconnecting ends", () => {
    store.lobby = { ...EMPTY_LOBBY, connection: "open" };
    render(
      <MemoryRouter>
        <PageNoticesProvider>
          <NoticesHere />
        </PageNoticesProvider>
      </MemoryRouter>,
    );
    act(() => store.set({ ...store.lobby, connection: "reconnecting" }));
    // A click made while the connection was down.
    act(() =>
      store.set({
        ...store.lobby,
        notice: { kind: "error", errorCode: "NETWORK", detail: "The server could not be reached." },
      }),
    );
    expect(document.body.textContent).toContain("The server could not be reached.");
    act(() => store.set({ ...store.lobby, connection: "open" }));
    expect(document.body.textContent).not.toContain("The server could not be reached.");
  });

  function NoticesHere() {
    return <NoticeStack notices={usePageNotices()} place="page" />;
  }
});

describe("item 10: 'turn' and its number never part", () => {
  it("joins them with a no-break space", () => {
    const words = resultWords(
      { winner: "u-a", losers: ["u-b"], draw: false, turn: 41, conceded: false },
      peopleOf([
        { userId: "u-a", displayName: "RudeLeft" },
        { userId: "u-b", displayName: "Pat" },
      ]),
    );
    expect(words.rest).toBe("beat Pat on turn\u00a041");
  });

  it("a game for 3 or 4 names everybody the winner beat, or who drew", () => {
    const people = peopleOf(
      ["Ash", "Pat", "Sam"].map((displayName) => ({ userId: displayName, displayName })),
    );
    const game = { winner: "Ash", losers: ["Pat", "Sam"], turn: null, conceded: false };
    expect(resultWords({ ...game, draw: false }, people).rest).toBe("beat Pat and Sam");
    expect(resultWords({ ...game, draw: true }, people).rest).toBe("drew with Pat and Sam");
  });
});
