// @vitest-environment jsdom

// Spec 0149 -- the Hall's leaderboard the whole width, the Records box below
// it, then the Badges. Read off the real page from a served /api/hall: the
// order, "Season N Standings" (the server's number), the leaderboard as tall
// as its header and five rows (useFiveRows), the rival as one pill. The look
// itself is CSS, so the rules that make it are read from app.css; the
// browser half is lobby.spec.ts's spec 0149 test.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, render, screen } from "@testing-library/react";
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

import HallPage, { BOARD_ROWS } from "./HallPage";
import type { Hall, HallRow } from "./hall";

const NOW = Date.parse("2026-12-15T12:00:00Z");
const me = { userId: "u-me", username: "me", displayName: "Me", role: "PLAYER" };
const pat = { userId: "u-pat", username: "pat", displayName: "Pat" };

const row = (rank: number): HallRow => ({
  userId: rank === 1 ? pat.userId : `u-${rank}`,
  rank,
  move: null,
  rating: 1100 - rank * 10,
  change: 0,
  wins: 6,
  losses: 3,
  draws: 0,
  form: "WWLWL",
  badges: [],
  deck: { name: "Basic_Mono_Red_65_Card_Deck", icon: null, colors: "R" },
});

function hall(over: Partial<Hall> = {}): Hall {
  return {
    season: {
      number: 3,
      month: "2026-12",
      lastMonth: "2027-01",
      endsAt: "2027-02-01T00:00:00Z",
      places: [],
    },
    belt: { holder: null, since: null, defences: 0 },
    board: [],
    allTime: [],
    qualifying: [],
    records: [],
    rivalries: [],
    rival: null,
    latest: [],
    past: [],
    avatars: { [pat.userId]: "avatar-03", [me.userId]: null },
    badges: [],
    progress: [],
    ...over,
  };
}

const json = (body: unknown) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } }),
  );

async function open(served: Hall) {
  held.auth = { status: "authenticated", user: me };
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => (url === "/api/hall" ? json(served) : json({}))),
  );
  render(
    <MemoryRouter>
      <HallPage />
    </MemoryRouter>,
  );
  await act(async () => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
  });
}

/**
 * jsdom lays nothing out: each body row is drawn 60 px tall under a 40 px
 * header, the list's box starting at [top].
 */
function drawRows(top = 100) {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
    this: HTMLElement,
  ) {
    const rect = (y: number, h: number) =>
      ({ top: y, bottom: y + h, left: 0, right: 900, width: 900, height: h, x: 0, y }) as DOMRect;
    if (this.dataset.testid === "hall-board-rows") return rect(top, 500);
    if (this instanceof HTMLTableRowElement && this.parentElement?.tagName === "TBODY") {
      const i = [...this.parentElement.children].indexOf(this);
      return rect(top + 40 + i * 60, 60);
    }
    return rect(0, 0);
  });
}

beforeEach(() => {
  forgetKept();
  held.lobby = { ...EMPTY_LOBBY, players: [me, pat] };
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("spec 0149 · the order: leaderboard, Records box, Badges", () => {
  it("the leaderboard closes the first screen; the Records box follows it, then the wall", async () => {
    await open(hall({ board: [row(1)] }));
    const screenEl = document.querySelector(".pa-hp-screen")!;
    const board = screen.getByRole("region", { name: "Leaderboard" });
    const side = document.querySelector(".pa-hp-side")!;
    const wall = screen.getByRole("region", { name: "Badges" });
    expect(screenEl.lastElementChild).toBe(board);
    expect(screenEl.nextElementSibling).toBe(side);
    expect(side.nextElementSibling).toBe(wall);
    expect(screenEl.contains(side)).toBe(false);
    expect(document.querySelector(".pa-hp-lower")).toBeNull();
  });
});

describe("spec 0149 (6) · the standings by the season's number", () => {
  it("a two-month season: Season 3 Standings", async () => {
    await open(hall());
    expect(screen.getByRole("heading", { name: "Season 3 Standings" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: /December/ })).toBeNull();
  });

  it("the number is the server's, whatever the month", async () => {
    await open(
      hall({
        season: { number: 12, month: "2028-04", endsAt: "2028-06-01T00:00:00Z", places: [] },
      }),
    );
    expect(screen.getByRole("heading", { name: "Season 12 Standings" })).toBeTruthy();
  });
});

describe("spec 0149 (4) · the leaderboard shows five rows, the rest scroll", () => {
  it("eight players: the list ends at the fifth row's foot", async () => {
    drawRows();
    await open(hall({ board: [1, 2, 3, 4, 5, 6, 7, 8].map(row) }));
    const list = screen.getByTestId("hall-board-rows");
    expect(list.querySelectorAll("tbody tr")).toHaveLength(8);
    expect(BOARD_ROWS).toBe(5);
    // Header 40 + five rows of 60.
    expect(list.style.maxHeight).toBe("340px");
  });

  it("five players or fewer: no limit", async () => {
    drawRows();
    await open(hall({ board: [1, 2, 3, 4, 5].map(row) }));
    expect(screen.getByTestId("hall-board-rows").style.maxHeight).toBe("");
  });

  it("players still playing their way in count as rows too", async () => {
    drawRows();
    await open(
      hall({
        board: [1, 2, 3].map(row),
        qualifying: ["u-q1", "u-q2", "u-q3"].map((userId) => ({
          userId,
          games: 2,
          wins: 1,
          losses: 1,
          draws: 0,
          form: "WL",
        })),
      }),
    );
    // Three ranked, the "Playing Their Way In" heading row, then three: seven rows.
    const list = screen.getByTestId("hall-board-rows");
    expect(list.querySelectorAll("tbody tr")).toHaveLength(7);
    expect(list.style.maxHeight).toBe("340px");
  });
});

describe("spec 0149 (3) · Your rival, one compact pill", () => {
  it("the label beside one pill: You, the score, the rival", async () => {
    await open(hall({ rival: { a: me.userId, b: pat.userId, aWins: 6, bWins: 16, draws: 0 } }));
    const strip = document.querySelector(".pa-hp-side .pa-hp-rival")!;
    const parts = [...strip.children];
    expect(parts.map((p) => p.className)).toEqual(["pa-hp-rival-label", "pa-hp-h2h"]);
    expect(parts[0]!.textContent).toBe("Your rival");
    const pill = parts[1]!;
    expect([...pill.children].map((c) => c.textContent)).toEqual(["You", "6 to 16", "Pat"]);
    // The two faces the Hall already names: no new picture.
    expect(pill.querySelectorAll("img.pa-avatar")).toHaveLength(2);
  });
});

/** app.css without comments, and each rule's selector and body, media queries included. */
const css = readFileSync(join(__dirname, "shell", "app.css"), "utf-8").replace(
  /\/\*[\s\S]*?\*\//g,
  "",
);
function rule(selector: string): string {
  const bodies = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter((m) => m[1]!.split(",").some((s) => s.trim() === selector))
    .map((m) => m[2]!);
  expect(bodies.length, selector).toBeGreaterThan(0);
  return bodies.join("\n");
}

describe("spec 0149 · the look, in app.css", () => {
  it("(2) the Records box has a fixed height on a desktop, its list scrolling inside", () => {
    const desktop = /@media \(min-width: 1100px\) \{([\s\S]*?)\n\}/.exec(css)![1]!;
    expect(desktop).toMatch(/\.pa-hall-page \.pa-hp-side \{\s*height: 470px;\s*\}/);
    expect(rule(".pa-hp-tab-body")).toMatch(/overflow-y: auto;/);
    expect(rule(".pa-hp-tab-body")).toMatch(/flex: 1;/);
  });

  it("(2) record cards stay narrow, six to a row at 1920; the other tabs' cards 360 px or more", () => {
    expect(rule(".pa-hp-rec-cards")).toMatch(
      /grid-template-columns: repeat\(auto-fill, minmax\(270px, 1fr\)\);/,
    );
    expect(rule(".pa-hp-cards")).toMatch(
      /grid-template-columns: repeat\(auto-fill, minmax\(360px, 1fr\)\);/,
    );
  });

  it("(4) the header stays put while the rows scroll", () => {
    const th = rule(".pa-hp-table th");
    expect(th).toMatch(/position: sticky;/);
    expect(th).toMatch(/top: 0;/);
    expect(th).toMatch(/background: /);
    expect(rule(".pa-hp-table-wrap")).toMatch(/overflow-y: auto;/);
    expect(rule(".pa-hp-table-wrap")).toMatch(/flex: none;/);
  });

  it("(5) the columns size to their content; only a very long deck name ends in an ellipsis", () => {
    expect(rule(".pa-hp-table")).toMatch(/table-layout: auto;/);
    expect(css).not.toMatch(/\.pa-hp-c-/);
    const name = rule(".pa-hp-deck .pa-name");
    expect(name).toMatch(/max-width: 340px;/);
    expect(name).toMatch(/white-space: nowrap;/);
    expect(name).toMatch(/text-overflow: ellipsis;/);
  });

  it("(3) the rival strip centres one pill", () => {
    expect(rule(".pa-hp-rival")).toMatch(/justify-content: center;/);
    const pill = rule(".pa-hp-rival .pa-hp-h2h");
    expect(pill).toMatch(/display: flex;/);
    expect(pill).toMatch(/border-radius: 999px;/);
    expect(rule(".pa-hp-rival .pa-hp-h2h-side")).toMatch(/flex: none;/);
  });

  it("is real rules: nothing on the Hall forced with !important", () => {
    const forced = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(
      (m) => /\.pa-hp-/.test(m[1]!) && /!important/.test(m[2]!),
    );
    expect(forced.map((m) => m[1]!.trim())).toEqual([]);
  });
});
