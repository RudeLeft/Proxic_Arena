// @vitest-environment jsdom

// Spec 0134 -- the Hall's layout (canvas 2, pins 1-5): the title row with
// your own place, the Belt hero, the podium's order, the leaderboard's badge
// column and its full qualifying rows (F-0134-B), "How rating works" as a
// quiet button, the record cards (every one, with no "Show all" since spec
// 0141), and spec 0142's two-month season. Read off the real
// page from a served /api/hall, which it reads once (F-0134-D's unit half).

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthState } from "./auth";
import { EMPTY_LOBBY, type LobbyState } from "./lobby";
import { forgetKept } from "./kept";

const held: { auth: AuthState; lobby: LobbyState } = vi.hoisted(() => ({
  auth: { status: "loading" },
  lobby: {} as LobbyState,
}));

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
  LobbyConnectionProvider: ({ children }: { children: unknown }) => children,
  useLobbyConnection: () => ({ lobby: held.lobby, setLobby: () => {}, send: () => {} }),
}));

import HallPage, { placeTip } from "./HallPage";
import { lastGameText, recordDetail, standingText, type Hall, type HallRecord } from "./hall";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-15T12:00:00Z");
const me = { userId: "u-me", displayName: "Me", role: "PLAYER" };
const pat = { userId: "u-pat", displayName: "Pat", role: "PLAYER" };
const rude = { userId: "u-rude", displayName: "RudeLeft" };
const dana = { userId: "u-dana", displayName: "Dana" };
const cole = { userId: "u-cole", displayName: "Cole" };

const at = (daysAgo: number) => new Date(NOW - daysAgo * DAY).toISOString();

const row = (userId: string, rank: number, badges: { key: string; label: string }[] = []) => ({
  userId,
  rank,
  move: null,
  rating: 1086 - rank * 10,
  change: 16,
  wins: 9,
  losses: 3,
  draws: 0,
  form: "WWWLW",
  badges,
  deck: { name: "green-deck", icon: null, colors: "G" },
});

const record = (key: string, over: Partial<HallRecord> = {}): HallRecord => ({
  key,
  label: key,
  userId: pat.userId,
  value: 4,
  detail: "",
  ...over,
});

function hall(over: Partial<Hall> = {}): Hall {
  return {
    season: {
      number: 1,
      month: "2026-12",
      endsAt: "2027-01-01T00:00:00Z",
      places: [
        { place: 1, userId: pat.userId, rating: 1086, wins: 9, games: 12 },
        { place: 2, userId: rude.userId, rating: 1051, wins: 8, games: 13 },
      ],
    },
    belt: { holder: pat.userId, since: at(9), defences: 4, defendBy: at(-6), idleDays: 3 },
    board: [
      row(pat.userId, 1, [
        { key: "belt", label: "Belt Holder" },
        { key: "on-fire", label: "On Fire: three wins in a row" },
        { key: "giant-slayer", label: "Giant Slayer" },
      ]),
      row(rude.userId, 2),
    ],
    allTime: [],
    qualifying: [
      {
        userId: dana.userId,
        games: 3,
        wins: 2,
        losses: 0,
        draws: 1,
        form: "WDW",
        last: { result: "win", opponent: cole.userId, turn: 9, at: at(1) },
      },
    ],
    records: [
      record("fastest-win", { label: "Fastest win", detail: "green-deck", at: at(17) }),
      record("win-streak", { label: "Longest win streak", value: 6, at: at(13), from: at(25) }),
      record("longest-game", {
        label: "Longest game",
        value: 22,
        detail: rude.userId,
        at: at(15),
      }),
      record("deck-count", { label: "Most decks won with", value: 5 }),
    ],
    rivalries: [],
    rival: null,
    latest: [],
    past: [],
    avatars: {},
    ...over,
  };
}

const json = (body: unknown) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } }),
  );

async function open(served: Hall, who = me) {
  held.auth = { status: "authenticated", user: { ...who, role: "PLAYER" } };
  const fetchMock = vi.fn((url: string) => (url === "/api/hall" ? json(served) : json({})));
  vi.stubGlobal("fetch", fetchMock);
  render(
    <MemoryRouter>
      <HallPage />
    </MemoryRouter>,
  );
  await act(async () => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
  });
  return fetchMock;
}

beforeEach(() => {
  forgetKept();
  held.lobby = { ...EMPTY_LOBBY, players: [me, pat, rude, dana, cole] };
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  // Unmount first: "How rating works" draws its words in <body>, and React must
  // take them out itself before the page is cleared.
  cleanup();
  document.body.innerHTML = "";
});

describe("spec 0134 · the title row", () => {
  it("names the page and your place with today's badge count (spec 0140: no sub-line)", async () => {
    const fetched = await open(hall(), pat);
    expect(screen.getByRole("heading", { level: 1, name: "Hall of Champions" })).toBeTruthy();
    // Spec 0140 (1): the title stands alone; the countdown moved under the podium.
    expect(document.querySelector(".pa-page-sub")).toBeNull();
    expect(screen.getByTestId("hall-you").textContent).toBe("You#1 · 1,076three badges");
    // F-0134-D (unit): one read of the Hall.
    expect(fetched.mock.calls.filter(([url]) => url === "/api/hall")).toHaveLength(1);
  });

  it("says how close you are when you are not ranked", () => {
    const h = hall();
    expect(standingText(h, dana.userId)).toEqual({
      main: "Playing your way in",
      sub: "three of five games",
    });
    expect(standingText(h, "u-nobody")).toEqual({
      main: "Not ranked yet",
      sub: "five games to be ranked",
    });
    expect(standingText(h, rude.userId)?.sub).toBe("no badges");
  });
});

describe("spec 0134 · the Belt and the podium (F-0134-C)", () => {
  it("the Belt: the holder in the card-title face, days and defences, the date in gold, the rule", async () => {
    await open(hall());
    const belt = screen.getByRole("region", { name: "The Champion's Belt" });
    expect(belt.querySelector(".pa-hp-holder-name")!.textContent).toBe("Pat");
    expect(belt.querySelector(".pa-hp-held")!.textContent).toBe(
      "Held for nine days · defended four times",
    );
    expect(screen.getByTestId("belt-defend").textContent).toMatch(
      /^Defend by \w{3}, Dec 21 · six days left$/,
    );
    expect(screen.getByTestId("belt-defend").querySelector("b")!.textContent).toMatch(/Dec 21$/);
    expect(belt.textContent).toContain(
      "Beat the holder to take the Belt. Finish a game every three days, or the Belt passes to the top-rated active player.",
    );
  });

  it("the podium: Second, First in the middle, Third, Last at the end; empty places say so", async () => {
    await open(hall());
    const places = [...document.querySelectorAll(".pa-hp-places > li")];
    expect(places.map((li) => li.className.match(/pa-hp-p(\d)/)![1])).toEqual(["2", "1", "3", "4"]);
    // The ring on the face says the place too ("1").
    expect(places[1]!.textContent).toBe("First1Pat1,086");
    expect(places[0]!.textContent).toBe("Second2RudeLeft1,051");
    expect(places[2]!.classList.contains("pa-hp-place-empty")).toBe(true);
    expect(places[2]!.textContent).toBe("ThirdNobody yet");
    // Spec 0149 (6): the standings title names the season by its number.
    expect(screen.getByRole("heading", { name: "Season 1 Standings" })).toBeTruthy();
    // Spec 0140 (1): no note beside the standings' title.
    expect(document.querySelector(".pa-hp-podium-panel .pa-panel-note")).toBeNull();
  });

  it("F-0140-B: the trophy countdown is a centred line under the podium, the days in gold", async () => {
    await open(hall());
    const panel = document.querySelector(".pa-hp-podium-panel")!;
    const line = screen.getByTestId("hall-countdown");
    expect(line.textContent).toBe(
      "Trophies are handed out in 16 days, then everyone starts again at 1000.",
    );
    // In the standings panel, after the podium.
    expect(line.parentElement).toBe(panel);
    expect(panel.lastElementChild).toBe(line);
    expect(line.previousElementSibling!.classList.contains("pa-hp-places")).toBe(true);
    expect(line.querySelector("b")!.textContent).toBe("16 days");
  });
});

describe("spec 0134 · the leaderboard", () => {
  it("has a badge column (spec 0141: every badge as a mini medallion, by tier, no +N)", async () => {
    await open(hall());
    const first = document.querySelector("tbody tr.pa-hp-r1")!;
    // The tooltip (hover or focus) says it all; the name (a screen reader's) is the badge and its tier.
    const chips = [...first.querySelectorAll(".pa-hp-chip")].map(
      (b) => b.querySelector(".pa-hp-chip-tip")!.textContent,
    );
    expect(chips).toEqual([
      "Belt Holder, Legendary: Holds the Champion's Belt right now.",
      // Spec 0141's tiers: Giant Slayer up to Epic, On Fire down to Rare.
      "Giant Slayer, Epic: Beat the player leading the season, this season.",
      "On Fire, Rare: Three wins in a row (a loss or a draw ends the run).",
    ]);
    expect(first.querySelector(".pa-hp-chip")!.getAttribute("aria-label")).toBe(
      "Belt Holder, Legendary",
    );
    expect(first.querySelector(".pa-hp-badge-more")).toBeNull();
  });

  it("F-0134-B: with nobody ranked, a qualifying player is a full row", async () => {
    await open(hall({ board: [] }));
    expect(
      screen.getByText("Nobody is ranked yet: five finished games put a player on the board."),
    ).toBeTruthy();
    const q = document.querySelector("tr.pa-hp-q")!;
    const cells = [...q.querySelectorAll("td")].map((td) => td.textContent);
    expect(cells).toEqual([
      "",
      "Dana",
      "three of five",
      "2 · 0 · 1",
      "WDW",
      "Last: beat Cole on turn nine · yesterday",
    ]);
    expect(q.querySelector<HTMLElement>(".pa-hp-bar i")!.style.width).toBe("60%");
    expect(q.querySelector('[aria-label="Last five: won, drawn, won"]')).toBeTruthy();
  });

  it("the last line says a loss, a draw and a player who has gone", () => {
    const name = (id: string) => (id === pat.userId ? "Pat" : "?");
    const ago = () => "three days ago";
    expect(
      lastGameText({ result: "loss", opponent: pat.userId, turn: 14, at: at(3) }, name, ago),
    ).toBe("Last: lost to Pat on turn 14 · three days ago");
    expect(lastGameText({ result: "draw", opponent: null, turn: null, at: at(3) }, name, ago)).toBe(
      "Last: drew with a former player · three days ago",
    );
  });

  it("'How rating works' is a quiet button opening today's words", async () => {
    await open(hall());
    const button = screen.getByRole("button", { name: "How rating works" });
    expect(button.className).toMatch(/\bpa-btn-quiet\b/);
    fireEvent.click(button);
    expect(screen.getByRole("tooltip").textContent).toContain(
      "You need five games in a season to be ranked.",
    );
    // This season / All time: the family's small buttons, the chosen one "second".
    expect(screen.getByRole("button", { name: "This season" }).className).toMatch(
      /\bpa-btn-second\b/,
    );
    expect(screen.getByRole("button", { name: "All time" }).className).toMatch(/\bpa-btn-quiet\b/);
  });

  // Owner 2026-12-07: the words were cut off by the Leaderboard's box when it was short.
  it("'How rating works' is drawn on top of the page, outside every box that could cut it off", async () => {
    await open(hall());
    fireEvent.click(screen.getByRole("button", { name: "How rating works" }));
    const tip = screen.getByRole("tooltip");
    expect(tip.parentElement).toBe(document.body);
    expect(tip.closest(".pa-panel")).toBeNull();
  });

  it("the words open under the button, or above it when the window has no room below", () => {
    const tip = { width: 340, height: 144 };
    const view = { width: 1920, height: 1080 };
    expect(placeTip({ top: 610, bottom: 642, right: 1864 }, tip, view)).toEqual({
      top: 650,
      left: 1524,
    });
    expect(placeTip({ top: 980, bottom: 1012, right: 1864 }, tip, view)).toEqual({
      top: 828,
      left: 1524,
    });
    // Never past the window's left edge.
    expect(placeTip({ top: 100, bottom: 132, right: 200 }, tip, view).left).toBe(8);
  });
});

describe("spec 0134 · records as cards", () => {
  it("each card: what, the value big, the holder in the card-title face, the detail and date", async () => {
    await open(hall());
    const cards = [...document.querySelectorAll(".pa-hp-rec-card")];
    const read = (card: Element) => ({
      label: card.querySelector(".pa-hp-rec-label")!.textContent,
      value: card.querySelector(".pa-hp-rec-value")!.textContent,
      holder: card.querySelector(".pa-hp-rec-holder .pa-name")!.textContent,
      detail: card.querySelector(".pa-hp-rec-detail")?.textContent ?? "",
    });
    expect(cards.map(read)).toEqual([
      { label: "Fastest win", value: "Turn 4", holder: "Pat", detail: "green-deck · Nov 28" },
      { label: "Longest win streak", value: "6", holder: "Pat", detail: "Nov 20 to Dec 2" },
      { label: "Longest game", value: "Turn 22", holder: "Pat", detail: "beat RudeLeft · Nov 30" },
      {
        label: "Most decks won with",
        value: "5",
        holder: "Pat",
        detail: "different decks",
      },
    ]);
    expect(screen.queryByRole("button", { name: /Show all/ })).toBeNull();
  });

  // Spec 0141 (F-0141-E) supersedes "eight, then Show all N records": every
  // record as a card, the panel scrolling inside itself.
  it("shows every record, with no 'Show all'", async () => {
    const many = Array.from({ length: 18 }, (_, i) =>
      record(`r-${i}`, { label: `Record ${i}`, value: i }),
    );
    await open(hall({ records: many }));
    expect(document.querySelectorAll(".pa-hp-rec-card")).toHaveLength(18);
    expect(screen.queryByRole("button", { name: /Show all|Show fewer/ })).toBeNull();
    expect(document.querySelector('[data-testid="hall-tab-body"] .pa-hp-rec-cards')).toBeTruthy();
  });

  it("an older server's record (no date) still reads", () => {
    expect(recordDetail(record("fastest-win", { detail: "Boros" }), () => "")).toBe("Boros");
    expect(recordDetail(record("win-streak"), () => "")).toBe("");
  });
});

describe("spec 0142 · the Belt's three days and two-month seasons (F-0142-B, F-0142-E unit half)", () => {
  const twoMonths = () =>
    hall({
      season: {
        number: 3,
        month: "2026-12",
        lastMonth: "2027-01",
        endsAt: "2027-02-01T00:00:00Z",
        places: [{ place: 1, userId: pat.userId, rating: 1086, wins: 9, games: 12 }],
      },
      belt: { holder: pat.userId, since: at(1), defences: 0, defendBy: at(-2), idleDays: 3 },
      past: [{ number: 1, month: "2026-11", endsAt: "2026-12-01T00:00:00Z", places: [], games: 4 }],
    });

  it("names the two-month season, counts down to its end, and says three days for the Belt", async () => {
    await open(twoMonths());
    // Spec 0149 (6): "Season 3 Standings", not the months' names.
    expect(screen.getByRole("heading", { name: "Season 3 Standings" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "December and January Standings" })).toBeNull();
    // 15 December noon to 1 February: 47 days and a half.
    expect(screen.getByTestId("hall-countdown").textContent).toBe(
      "Trophies are handed out in 47 days, then everyone starts again at 1000.",
    );
    const belt = screen.getByRole("region", { name: "The Champion's Belt" });
    expect(belt.textContent).toContain(
      "Finish a game every three days, or the Belt passes to the top-rated active player.",
    );
    expect(belt.textContent).not.toMatch(/seven/);
    expect(screen.getByTestId("belt-defend").textContent).toMatch(/· two days left$/);
    // A season badge not yet earned: the day after the season's second month.
    expect(screen.getAllByText("This season ends Feb 1").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "How rating works" }));
    expect(screen.getByRole("tooltip").textContent).toContain("A season is two months");
  });

  it("Past Seasons: a one-month season keeps its month, a two-month one shows both", async () => {
    const served = twoMonths();
    served.past = [
      ...served.past,
      {
        number: 2,
        month: "2026-12",
        lastMonth: "2027-01",
        endsAt: "2027-02-01T00:00:00Z",
        places: [],
        games: 9,
      },
    ];
    await open(served);
    fireEvent.click(screen.getByRole("tab", { name: "Past Seasons" }));
    const months = [...document.querySelectorAll(".pa-hp-ps-month")].map((m) => m.textContent);
    expect(months).toEqual(["December and January", "November"]);
  });

  it("Most wins in a season names both months of a two-month season", () => {
    const most = record("season-wins", {
      label: "Most wins in a season",
      detail: "2026-12/2027-01",
    });
    expect(recordDetail(most, () => "")).toBe("December 2026 and January 2027");
    expect(recordDetail({ ...most, detail: "2026-11" }, () => "")).toBe("November 2026");
  });
});
