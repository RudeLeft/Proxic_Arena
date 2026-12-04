// @vitest-environment jsdom

// Spec 0135 -- the badge wall (canvas 2, pin 6) and the leaderboard's
// medallions, read off the real page from a served /api/hall. F-0135-C's
// unit half: the order (earned newest first, then closest, then the rest),
// the three filters, the progress counts and the earn dates on a face's
// hover. F-0135-E's unit half: the medallions are drawn in the page (no
// <img>), and a face only for a player the Hall's avatars already name.

import { act, fireEvent, render, screen } from "@testing-library/react";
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

import HallPage from "./HallPage";
import { recordDetail, recordValue, type Hall } from "./hall";
import { BADGES, rowBadges, wallEntries } from "./hallBadges";
import { avatarUrl } from "./avatars";

const NOW = Date.parse("2026-12-15T12:00:00Z");
const pat = { userId: "u-pat", username: "pat", displayName: "Pat", role: "PLAYER" };
const ash = { userId: "u-ash", username: "ash", displayName: "Ash" };
const old = { userId: "u-old", username: "old", displayName: "Old" };

function hall(over: Partial<Hall> = {}): Hall {
  return {
    season: { number: 2, month: "2026-12", endsAt: "2027-01-01T00:00:00Z", places: [] },
    belt: { holder: null, since: null, defences: 0 },
    board: [],
    allTime: [],
    qualifying: [],
    records: [],
    rivalries: [],
    rival: null,
    latest: [],
    past: [],
    // Old is on the wall but named nowhere else: no avatar, so no face.
    avatars: { [pat.userId]: "avatar-03", [ash.userId]: null },
    badges: [
      {
        key: "first-blood",
        holders: [
          { userId: ash.userId, at: "2026-12-10T10:00:00Z" },
          { userId: pat.userId, at: "2026-11-03T10:00:00Z" },
          { userId: old.userId, at: "2026-10-03T10:00:00Z" },
        ],
      },
      { key: "night-owl", holders: [{ userId: pat.userId, at: "2026-12-01T02:00:00Z" }] },
      { key: "games", holders: [{ userId: pat.userId, at: "2026-11-20T10:00:00Z", level: 2 }] },
    ],
    progress: [
      { key: "games", have: 31, need: 100 },
      { key: "iron-man", have: 4, need: 5 },
      { key: "loyal", have: 3, need: 10 },
      { key: "nemesis", have: 0, need: 5 },
    ],
    ...over,
  };
}

const json = (body: unknown) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } }),
  );

async function open(served: Hall) {
  held.auth = { status: "authenticated", user: pat };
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

const cards = () =>
  [...document.querySelectorAll<HTMLElement>(".pa-hp-wall-grid > li")].map(
    (li) => li.dataset["badge"],
  );
const card = (key: string) => document.querySelector<HTMLElement>(`[data-badge="${key}"]`)!;

beforeEach(() => {
  forgetKept();
  held.lobby = { ...EMPTY_LOBBY, players: [pat, ash, old] };
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("spec 0135 · the badge wall", () => {
  it("F-0135-C: earned first (newest first), then closest, then the rest", async () => {
    await open(hall());
    // Spec 0140 (1): no count beside the wall's title; three of 31 earned.
    expect(screen.queryByTestId("badge-count")).toBeNull();
    expect(document.querySelectorAll(".pa-hp-locked")).toHaveLength(45);
    // Spec 0141: the order holds inside each tier's section.
    const order = (tier: string) =>
      [
        ...document.querySelectorAll<HTMLElement>(`[data-tier="${tier}"] .pa-hp-wall-grid > li`),
      ].map((li) => li.dataset["badge"]);
    const common = order("common");
    expect(common.slice(0, 3)).toEqual(["night-owl", "games", "first-blood"]);
    // Closest: Iron Man 4/5 (Common); Loyal 3/10 heads Epic; Nemesis 0/5 is with the rest.
    expect(common[3]).toBe("iron-man");
    expect(order("epic")[0]).toBe("loyal");
    expect(order("legendary")).toEqual(
      BADGES.filter((b) => b.tier === "legendary").map((b) => b.key),
    );
    expect(cards()).toHaveLength(48); // 21, spec 0136's ten and spec 0141's 17
  });

  it("F-0135-C: Everyone's, Mine and Still to earn", async () => {
    await open(hall());
    fireEvent.click(screen.getByRole("button", { name: "Mine" }));
    expect(cards()).toEqual(["night-owl", "games", "first-blood"]);
    expect(screen.getByRole("button", { name: "Mine" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Still to earn" }));
    expect(cards()).toHaveLength(45);
    expect(cards()).not.toContain("first-blood");
    fireEvent.click(screen.getByRole("button", { name: "Everyone's" }));
    expect(cards()).toHaveLength(48);
  });

  it("F-0135-C: progress counts, greyed when not earned, tier in words", async () => {
    await open(hall());
    expect(card("iron-man").classList.contains("pa-hp-locked")).toBe(true);
    expect(card("iron-man").querySelector(".pa-hp-medal-prog")!.textContent).toBe("four of five");
    expect(card("iron-man").querySelector(".pa-hp-tier")!.textContent).toBe("Common");
    // Pat is a Veteran: the card says so, in bronze (spec 0141: Common at every
    // level), with the way to Centurion.
    const games = card("games");
    expect(games.classList.contains("pa-hp-locked")).toBe(false);
    expect(games.querySelector(".pa-hp-medal-name")!.textContent).toBe("Veteran");
    expect(games.className).toContain("pa-tier-common");
    expect(games.querySelector(".pa-hp-medal-prog")!.textContent).toBe("31 of 100 to Centurion");
    // A season badge nobody has yet says when this season ends.
    expect(card("season-champion").querySelector(".pa-hp-medal-prog")!.textContent).toBe(
      "This season ends Jan 1",
    );
    expect(card("season-champion").textContent).toContain("Nobody yet");
    expect(card("season-champion").querySelector(".pa-hp-tier")!.textContent).toBe("Legendary");
  });

  it("F-0135-C: a face's hover says when that player earned it; only faces the Hall already names", async () => {
    held.lobby = { ...EMPTY_LOBBY, players: [pat, ash, { ...old, avatar: "avatar-09" }] };
    await open(hall());
    const faces = [...card("first-blood").querySelectorAll(".pa-hp-face")];
    // Spec 0141: every holder, no "+N".
    expect(faces.map((f) => f.getAttribute("aria-label"))).toEqual([
      "Ash earned it on Dec 10",
      "Pat earned it on Nov 3",
      "Old earned it on Oct 3",
    ]);
    expect(faces[1]!.querySelector('[role="tooltip"]')!.textContent).toBe("Pat earned it on Nov 3");
    // Old has a picture, but the Hall names Old nowhere else: the default face, never Old's picture.
    expect(faces[2]!.querySelector("img")!.getAttribute("src")).toBe(avatarUrl(null));
    expect(faces[2]!.querySelector("img")!.getAttribute("src")).not.toBe(avatarUrl("avatar-09"));
    expect(card("first-blood").querySelector(".pa-hp-medal-more")).toBeNull();
    expect(card("first-blood").textContent).not.toMatch(/\+\d/);
    expect(card("games").querySelector(".pa-hp-face")!.getAttribute("aria-label")).toBe(
      "Pat: Veteran since Nov 20",
    );
  });

  it("F-0135-E: the medallions are drawn in the page, from one set of symbols", async () => {
    await open(hall());
    const wall = document.querySelector(".pa-hp-wall")!;
    for (const medal of wall.querySelectorAll(".pa-hp-medal")) {
      expect(medal.querySelector("img")).toBeNull();
      expect(medal.querySelector("use")!.getAttribute("href")).toMatch(/^#pa-sym-/);
    }
    // The symbols are defined once, and every one a medallion uses exists.
    expect(document.querySelectorAll("svg.pa-hp-symbols")).toHaveLength(1);
    for (const use of document.querySelectorAll("use")) {
      const id = use.getAttribute("href")!.slice(1);
      expect(document.querySelectorAll(`symbol#${id}`), id).toHaveLength(1);
    }
    // Pictures on the wall are only faces (three: two on First Blood, one each on Night Owl and Regular).
    expect(
      [...wall.querySelectorAll("img")].every((img) => img.classList.contains("pa-avatar")),
    ).toBe(true);
  });

  it("the first screen's faces are asked for ahead of the fonts and trophies; the wall's are not (Phase 11 fix)", async () => {
    await open(
      hall({
        belt: { holder: pat.userId, since: "2026-12-10T10:00:00Z", defences: 0 },
        season: {
          number: 2,
          month: "2026-12",
          endsAt: "2027-01-01T00:00:00Z",
          places: [{ place: 1, userId: pat.userId, rating: 1086, wins: 9, games: 12 }],
        },
      }),
    );
    // The Belt holder and the podium: high, and not lazy (always at the top).
    for (const img of document.querySelectorAll(".pa-hp-holder img, .pa-hp-who img")) {
      expect(img.getAttribute("fetchpriority")).toBe("high");
      expect(img.getAttribute("loading")).toBe("eager");
    }
    // The trophies and the Belt picture wait their turn.
    for (const img of document.querySelectorAll(".pa-hp-cup, .pa-hp-belt-art")) {
      expect(img.getAttribute("fetchpriority")).toBe("low");
    }
    // The wall's faces stay lazy, at the usual priority.
    expect(document.querySelectorAll(".pa-hp-wall img").length).toBeGreaterThan(0);
    for (const img of document.querySelectorAll(".pa-hp-wall img")) {
      expect(img.getAttribute("fetchpriority")).toBeNull();
      expect(img.getAttribute("loading")).toBe("lazy");
    }
  });

  it("an older server with no badges still draws the wall, every badge locked", async () => {
    const older = hall();
    delete older.badges;
    delete older.progress;
    await open(older);
    expect(screen.queryByTestId("badge-count")).toBeNull();
    expect(document.querySelectorAll(".pa-hp-locked")).toHaveLength(48);
  });
});

describe("spec 0135 · the leaderboard's medallions", () => {
  // Spec 0141 (3A) supersedes "the best three, then +N": every badge, by tier.
  it("lists every badge, Legendary first, no +N", () => {
    const shown = rowBadges([
      { key: "first-blood", label: "First Blood", tier: "common" as const },
      { key: "belt", label: "Belt Holder", tier: "legendary" as const },
      { key: "marathon", label: "Marathon", tier: "rare" as const },
      { key: "nemesis", label: "Nemesis", tier: "epic" as const },
      { key: "night-owl", label: "Night Owl", tier: "common" as const },
    ]);
    expect(shown.map((b) => b.key)).toEqual([
      "belt",
      "nemesis",
      "marathon",
      "first-blood",
      "night-owl",
    ]);
  });

  it("draws them all on the row, each named on hover or focus", async () => {
    const badges = [
      { key: "belt", label: "Belt Holder", tier: "legendary" as const },
      { key: "nemesis", label: "Nemesis", tier: "epic" as const },
      { key: "marathon", label: "Marathon", tier: "rare" as const },
      { key: "night-owl", label: "Night Owl", tier: "common" as const },
    ];
    await open(
      hall({
        board: [
          {
            userId: pat.userId,
            rank: 1,
            move: null,
            rating: 1086,
            change: 16,
            wins: 9,
            losses: 3,
            draws: 0,
            form: "WWWLW",
            badges,
            deck: null,
          },
        ],
      }),
    );
    const row = document.querySelector("tbody tr.pa-hp-r1")!;
    expect(row.querySelectorAll(".pa-hp-chip")).toHaveLength(4);
    expect(row.querySelector(".pa-tier-legendary")).toBeTruthy();
    expect(row.querySelector(".pa-hp-badge-more")).toBeNull();
    expect(row.querySelector('[data-testid="row-badges"]')!.textContent).not.toMatch(/\+\d/);
    const owl = row.querySelector('[data-badge="night-owl"]')!;
    expect(owl.querySelector(".pa-hp-chip-tip")!.textContent).toBe(
      "Night Owl, Common: Finished a game after midnight.",
    );
  });

  it("wallEntries reads an older Hall with no badges", () => {
    expect(wallEntries({}, "u-pat").every((e) => !e.mine)).toBe(true);
  });
});

describe("spec 0135 · the seven new records as cards", () => {
  const name = (id: string) => ({ "u-ash": "Ash" })[id] ?? "A player";
  const rec = (key: string, value: number, over: Record<string, string> = {}) => ({
    key,
    label: key,
    userId: "u-pat",
    value,
    detail: "",
    ...over,
  });
  it.each([
    [rec("most-games", 31, { at: "2026-11-29T21:00:00Z" }), "31", "games played out · Nov 29"],
    [rec("season-wins", 14, { detail: "2026-11" }), "14", "November 2026"],
    [rec("peak-rating", 1140, { at: "2026-11-22T20:00:00Z" }), "1,140", "reached Nov 22"],
    [
      rec("biggest-upset", 220, { detail: "u-ash", at: "2026-11-29T21:00:00Z" }),
      "220 points",
      "beat Ash · Nov 29",
    ],
    [
      rec("belt-reign", 9, { detail: "now", from: "2026-11-22T20:00:00Z" }),
      "9 days",
      "since Nov 22, and holding",
    ],
    [rec("belt-defences", 4, { from: "2026-11-03T20:00:00Z" }), "4", "in the reign from Nov 3"],
    [
      rec("longest-time", 95, { detail: "u-ash", at: "2026-11-12T20:00:00Z" }),
      "95 minutes",
      "beat Ash · Nov 12",
    ],
  ])("%o", (record, value, detail) => {
    expect(recordValue(record)).toBe(value);
    expect(recordDetail(record, name)).toBe(detail);
  });
});
