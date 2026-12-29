// @vitest-environment jsdom

// Account in two columns. "Your Season" reads /api/hall once,
// through the Hall's own kept entry, and not at all after a Hall visit in the
// same tab; it is not one of Account's early reads; its tiles hold
// their space before the answer lands. The picker's pictures are fetched only
// once it is opened. The layout itself (two columns, fits 1920x1080)
// is checked in the browser.

import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthState } from "./auth";
import { EMPTY_LOBBY } from "../lobby/state";
import { HALL_KEY, forgetKept, keepFor } from "../early/kept";

const held: { auth: AuthState } = vi.hoisted(() => ({ auth: { status: "loading" } }));

vi.mock("./AuthContext", () => ({
  useAuth: () => ({
    state: held.auth,
    signOut: () => Promise.resolve(),
    signOutEverywhere: () => Promise.resolve(1),
    setUser: () => {},
  }),
}));
const lobby: { value: unknown } = vi.hoisted(() => ({ value: null }));
vi.mock("../shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({ lobby: lobby.value, setLobby: () => {}, send: () => {} }),
}));

import { AccountPage, DISPLAY_NAME_HINT } from "./AccountPage";
import { AVATARS } from "../ui/avatars";
import { earlyPageFor } from "../early/earlyPages";
import type { Hall } from "../hall/hall";

const me = { userId: "u-pat", email: "pat@example.com", displayName: "Pat", role: "PLAYER" };

const row = (userId: string, rank: number, rating: number, badges: number) => ({
  userId,
  rank,
  move: null,
  rating,
  change: 0,
  wins: 1,
  losses: 0,
  draws: 0,
  form: "W",
  badges: Array.from({ length: badges }, (_, i) => ({ key: `b${i}`, label: `B${i}` })),
  deck: null,
});

const hall = (board: ReturnType<typeof row>[], qualifying: Hall["qualifying"] = []): Hall => ({
  season: { number: 1, month: "2026-12", endsAt: "2027-01-01T00:00:00Z", places: [], games: 0 },
  belt: { holder: null, since: null, defences: 0, defendBy: null, idleDays: 3 },
  board,
  allTime: [],
  qualifying,
  records: [],
  rivalries: [],
  rival: null,
  latest: [],
  past: [],
  avatars: {},
  progress: [],
  badges: [
    { key: "first-win", holders: [{ userId: "u-pat", at: "2026-12-01T00:00:00Z" }] },
    { key: "regular", holders: [{ userId: "u-sam", at: "2026-12-01T00:00:00Z" }] },
  ],
});

let hallReads = 0;
let answer: () => Promise<Response>;
const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();
const signedIn = [
  { sessionId: "s1", device: "WINDOWS", browser: "Chrome", lastUsedAt: ago(0), here: true },
  { sessionId: "s2", device: "IPHONE", browser: "Safari", lastUsedAt: ago(2), here: false },
  { sessionId: "s3", device: null, browser: null, lastUsedAt: ago(72), here: false },
];
let endAnswer = 204;

function serve(body: Hall) {
  hallReads = 0;
  answer = () => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      if (url === "/api/hall") {
        hallReads += 1;
        return answer();
      }
      if (url === "/api/auth/email")
        return Promise.resolve(new Response(JSON.stringify({ email: null })));
      if (url === "/api/auth/sessions")
        return Promise.resolve(new Response(JSON.stringify({ signedIn })));
      if (url.startsWith("/api/auth/sessions/"))
        return Promise.resolve(new Response(null, { status: endAnswer }));
      return Promise.resolve(new Response(null, { status: 404 }));
    }),
  );
}

const page = () =>
  render(
    <MemoryRouter>
      <AccountPage />
    </MemoryRouter>,
  );

const settle = () =>
  act(async () => {
    for (let i = 0; i < 8; i++) await Promise.resolve();
  });

// Each tile's words, label first (the badges tile's medallions
// are counted on their own, not read as words).
const tiles = () =>
  [...document.querySelectorAll(".pa-season-tile")].map((tile) =>
    [...tile.querySelectorAll(".pa-season-label, .pa-season-value, .pa-season-sub")]
      .map((part) => part.textContent)
      .filter(Boolean)
      .join(" | "),
  );
const RANK_ONE = [
  "Your place | 1st of 1 | Top of the leaderboard",
  "Rating | 1,086 | Everyone starts at 1,000",
  "Badges · 7",
];
const RANK_TWO = [
  "Your place | 2nd of 2 | 114 points behind 1st",
  "Rating | 1,086 | Everyone starts at 1,000",
  "Badges · 7",
];

beforeEach(() => {
  forgetKept();
  held.auth = { status: "authenticated", user: me };
  lobby.value = EMPTY_LOBBY;
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("Account", () => {
  it("has the title row, the 2 columns' panels in order, and the new hint", async () => {
    serve(hall([row("u-pat", 1, 1086, 7)]));
    page();
    await settle();
    expect(screen.getByRole("heading", { level: 1, name: "Account" })).toBeTruthy();
    // The title stands alone (the role is the Profile's tag).
    expect(screen.queryByText("Signed in as Pat · Player")).toBeNull();
    const columns = [...document.querySelectorAll(".pa-account-column")].map((column) =>
      [...column.querySelectorAll("h2")].map((h) => h.textContent),
    );
    expect(columns).toEqual([
      ["Profile", "Your Season", "Sounds"],
      ["Email", "Password", "Where You’re Signed In"],
    ]);
    expect(screen.getByText(DISPLAY_NAME_HINT)).toBeTruthy();
    // (Open Hall of Champions) is a link with the button classes, to /hall, no arrow.
    const hallLink = screen.getByRole("link", { name: "Open Hall of Champions" });
    expect(hallLink.className).toBe("pa-btn pa-btn-sm pa-btn-second pa-btn-hall");
    expect(hallLink.getAttribute("href")).toBe("/hall");
    expect(hallLink.textContent).toBe("Open Hall of Champions");
    // (unit) no panel note on Account at all.
    expect(document.querySelector(".pa-panel-note")).toBeNull();
    expect(DISPLAY_NAME_HINT).toBe(
      "Up to 12 characters. Shown in the lobby, at the table and in chat.",
    );
    // "Email: …" where the username was; no username anywhere.
    expect(screen.getByText("Email:", { exact: false }).textContent).toBe("Email: pat@example.com");
    expect(document.body.textContent).not.toMatch(/username/i);
  });

  it("lists each device you are signed in on, and signs one of them out", async () => {
    serve(hall([row("u-pat", 1, 1086, 7)]));
    page();
    await settle();
    const lines = () =>
      [...document.querySelectorAll<HTMLElement>(".pa-signed-in > li")].map(
        (li) => li.innerText || li.textContent,
      );
    expect(lines()).toEqual([
      "Windows · ChromeThis device",
      "iPhone · SafariLast used 2 hours agoSign Out",
      "Unknown deviceLast used 3 days agoSign Out",
    ]);

    endAnswer = 500;
    const phone = () =>
      document.querySelectorAll(".pa-signed-in > li")[1]!.querySelector("button")!;
    fireEvent.click(phone());
    await settle();
    expect(screen.getByText("That device could not be signed out. Try again.")).toBeTruthy();
    expect(lines()).toHaveLength(3);

    endAnswer = 204;
    fireEvent.click(phone());
    await settle();
    expect(lines().join()).not.toContain("iPhone");
    expect(lines()).toHaveLength(2);
    expect(screen.queryByText("That device could not be signed out. Try again.")).toBeNull();
  });

  it("Your season reads the Hall once, and shows place, rating and badges", async () => {
    serve(hall([row("u-sam", 1, 1200, 2), row("u-pat", 2, 1086, 7)]));
    const first = page();
    await settle();
    expect(hallReads).toBe(1);
    expect(tiles()).toEqual(RANK_TWO);
    // Back to Account later in the tab: drawn from what was kept, nothing read.
    first.unmount();
    page();
    expect(tiles()).toEqual(RANK_TWO);
    await settle();
    expect(hallReads).toBe(1);
  });

  it("after a Hall visit in the same tab, Account reads nothing new", async () => {
    serve(hall([row("u-pat", 1, 1086, 7)]));
    // What the Hall page keeps under its own key when it is visited.
    keepFor("u-pat", HALL_KEY, hall([row("u-pat", 1, 1086, 7)]));
    page();
    await settle();
    expect(hallReads).toBe(0);
    expect(tiles()).toEqual(RANK_ONE);
  });

  it("the tiles hold their space while the Hall is read", async () => {
    serve(hall([row("u-pat", 1, 1086, 7)]));
    let land: () => void = () => {};
    const body = JSON.stringify(hall([row("u-pat", 1, 1086, 7)]));
    answer = () =>
      new Promise((resolve) => {
        land = () => resolve(new Response(body, { status: 200 }));
      });
    page();
    await settle();
    // Not landed: the three tiles and their labels are already drawn, and
    // the place says it is loading.
    expect(tiles()).toEqual(["Your place | Loading…", "Rating", "Badges"]);
    expect(document.querySelectorAll(".pa-season-tile")).toHaveLength(3);
    expect(document.querySelectorAll(".pa-season-sub")).toHaveLength(2);
    land();
    await settle();
    expect(tiles()).toEqual(RANK_ONE);
  });

  it('a player still playing their way in ("your"): the games of 5, and the badges they hold', async () => {
    serve(
      hall(
        [row("u-sam", 1, 1200, 2)],
        [{ userId: "u-pat", games: 3, wins: 1, losses: 2, draws: 0, form: "LWL", last: null }],
      ),
    );
    page();
    await settle();
    // "your", not "their"; the same two rows as a ranked
    // player (the ring shows 3/5), so the panel's height never changes.
    expect(tiles()).toEqual([
      "Your place | 3 of 5 games | Playing your way in",
      "Rating | — | Shown after 5 games",
      "Badges · 1",
    ]);
    expect(document.querySelector(".pa-season-ring")!.textContent).toBe("3/5");
    expect(document.querySelectorAll(".pa-season-badges .pa-hp-chip")).toHaveLength(1);
  });

  it("a failed read says so in the panel, and the page still works", async () => {
    serve(hall([]));
    answer = () => Promise.resolve(new Response(null, { status: 500 }));
    page();
    await settle();
    // A body line under the tiles now, not the panel's note.
    const failed = screen.getByText("The Hall could not be read just now.");
    expect(failed.closest(".pa-panel-note")).toBeNull();
    expect(failed.closest("section")!.querySelector("h2")!.textContent).toBe("Your Season");
    expect(tiles()).toEqual(["Your place", "Rating", "Badges"]);
  });

  it("is not one of Account's early reads", () => {
    expect(earlyPageFor("/account")?.data("/account")).toEqual([]);
  });

  it("one avatar on arrival; the picker's pictures only once it is opened", async () => {
    serve(hall([]));
    page();
    await settle();
    expect(document.querySelectorAll("img")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: /^Change Avatar/ }));
    expect(document.querySelectorAll("#avatar-choices img")).toHaveLength(AVATARS.length);
    expect(screen.getByRole("button", { name: /^Close/ })).toBeTruthy();
  });
});

describe("Account: Your season", () => {
  const board = [
    row("u-ash", 1, 1140, 0),
    row("u-bree", 2, 1096, 1),
    row("u-pat", 3, 1073, 3),
    row("u-rude", 4, 927, 0),
    row("u-cole", 5, 905, 0),
    row("u-dana", 6, 880, 0),
  ];
  const as = async (userId: string, rows = board) => {
    held.auth = { status: "authenticated", user: { ...me, userId } };
    serve(hall(rows));
    page();
    await settle();
    return document.querySelector(".pa-season-ring")!;
  };

  it("the place in a ring: gold 1st, silver 2nd, bronze 3rd, plain after", async () => {
    const rings: string[] = [];
    for (const who of ["u-ash", "u-bree", "u-pat", "u-rude"]) {
      const ring = await as(who);
      rings.push(`${ring.className} ${ring.textContent}`);
      document.body.innerHTML = "";
      forgetKept();
    }
    expect(rings).toEqual([
      "pa-season-ring pa-season-ring-1 1st",
      "pa-season-ring pa-season-ring-2 2nd",
      "pa-season-ring pa-season-ring-3 3rd",
      "pa-season-ring pa-season-ring-n 4th",
    ]);
  });

  it('"3rd of 6", the points behind the place above, the rating and its line', async () => {
    await as("u-pat");
    expect(tiles()).toEqual([
      "Your place | 3rd of 6 | 23 points behind 2nd",
      "Rating | 1,073 | Everyone starts at 1,000",
      "Badges · 3",
    ]);
  });

  it("one to 10 points in words; top of the board says so", async () => {
    await as("u-bree", [row("u-ash", 1, 1100, 0), row("u-bree", 2, 1099, 0)]);
    expect(tiles()[0]).toBe("Your place | 2nd of 2 | one point behind 1st");
    document.body.innerHTML = "";
    forgetKept();
    await as("u-ash", [row("u-ash", 1, 1100, 0), row("u-bree", 2, 1099, 0)]);
    expect(tiles()[0]).toBe("Your place | 1st of 2 | Top of the leaderboard");
  });

  it("the badges as the Hall's mini medallions, each naming itself", async () => {
    await as("u-pat");
    const chips = [...document.querySelectorAll(".pa-season-badges .pa-hp-chip")];
    expect(chips).toHaveLength(3);
    // The wall is one Tab stop, the first badge.
    expect(chips.map((c) => c.getAttribute("tabindex"))).toEqual(["0", "-1", "-1"]);
    for (const chip of chips) {
      expect(chip.querySelector(".pa-hp-chip-tip")!.textContent).toBeTruthy();
      expect(chip.querySelector("use")!.getAttribute("href")).toMatch(/^#/);
    }
    // The symbols they draw are on the page, once.
    const symbol = chips[0]!.querySelector("use")!.getAttribute("href")!;
    expect(document.querySelectorAll(symbol)).toHaveLength(1);
  });

  it("no badges yet: says so", async () => {
    await as("u-rude");
    expect(document.querySelector(".pa-season-badges")!.textContent).toBe(
      "No badges yet: win a game for your first.",
    );
  });

  it("reads nothing more than the Hall it already read", async () => {
    await as("u-pat");
    expect(hallReads).toBe(1);
  });
});
