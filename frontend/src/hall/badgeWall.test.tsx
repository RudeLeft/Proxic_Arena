// @vitest-environment jsdom

// The badge wall and the leaderboard's
// medallions, read off the real page from a served /api/hall:
// the order (earned newest first, then closest, then the rest),
// the three filters, the progress counts and the earn dates on a face's
// hover. The medallions are drawn in the page (no <img>), and a player the
// Hall's avatars do not name has the default face.

import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthState } from "../account/auth";
import { EMPTY_LOBBY, type LobbyState } from "../lobby/state";
import { forgetKept } from "../early/kept";

const held: { auth: AuthState; lobby: LobbyState } = vi.hoisted(() => ({
  auth: { status: "loading" },
  lobby: {} as LobbyState,
}));

vi.mock("../account/AuthContext", () => ({
  useAuth: () => ({ state: held.auth }),
}));
vi.mock("../shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({ lobby: held.lobby }),
}));

import { badgeHall, openHall, rankedRow, recordOf } from "../testing/test-hall";
import { recordDetail, recordValue } from "./recordWords";
import { BADGES, rowBadges } from "./hallBadges";
import { avatarUrl } from "../ui/avatars";
import { peopleOf } from "../base/people";

const NOW = Date.parse("2026-12-15T12:00:00Z");
const pat = { userId: "u-pat", displayName: "Pat", role: "PLAYER" };
const ash = { userId: "u-ash", displayName: "Ash" };
const old = { userId: "u-old", displayName: "Old" };

const cards = () =>
  [...document.querySelectorAll<HTMLElement>(".pa-hp-wall-grid > li")].map(
    (li) => li.dataset["badge"],
  );
const drawn = (selector: string) => [...document.querySelectorAll(selector)];
const card = (key: string) => document.querySelector<HTMLElement>(`[data-badge="${key}"]`)!;

beforeEach(() => {
  forgetKept();
  held.auth = { status: "authenticated", user: pat };
  held.lobby = { ...EMPTY_LOBBY, players: [pat, ash, old] };
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("the badge wall", () => {
  it("earned first (newest first), then closest, then the rest", async () => {
    await openHall(badgeHall());
    // Three of 48 earned.
    expect(document.querySelectorAll(".pa-hp-locked")).toHaveLength(45);
    // The order holds inside each tier's section.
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
    expect(cards()).toHaveLength(48);
  });

  it("Everyone's, Mine and Still to earn", async () => {
    await openHall(badgeHall());
    fireEvent.click(screen.getByRole("button", { name: "Mine" }));
    expect(cards()).toEqual(["night-owl", "games", "first-blood"]);
    expect(screen.getByRole("button", { name: "Mine" }).className).toContain("pa-choice-on");
    fireEvent.click(screen.getByRole("button", { name: "Still to Earn" }));
    expect(cards()).toHaveLength(45);
    expect(cards()).not.toContain("first-blood");
    fireEvent.click(screen.getByRole("button", { name: "Everyone's" }));
    expect(cards()).toHaveLength(48);
  });

  it("progress counts, greyed when not earned, tier in words", async () => {
    await openHall(badgeHall());
    expect(card("iron-man").classList.contains("pa-hp-locked")).toBe(true);
    expect(card("iron-man").querySelector(".pa-hp-medal-prog")!.textContent).toBe("4 of 5");
    expect(card("iron-man").querySelector(".pa-hp-tier")!.textContent).toBe("Common");
    // Pat is a Veteran: the card says so, in bronze (Common at every
    // level), with the way to Centurion.
    const games = card("games");
    expect(games.classList.contains("pa-hp-locked")).toBe(false);
    expect(games.querySelector(".pa-hp-medal-name")!.textContent).toBe("Veteran");
    expect(games.className).toContain("pa-tier-common");
    expect(games.querySelector(".pa-hp-medal-prog")!.textContent).toBe("31 of 100 to Centurion");
    // A season badge nobody has yet says when this season ends.
    expect(card("season-champion").querySelector(".pa-hp-medal-prog")!.textContent).toBe(
      "This season ends Feb 1, 2027",
    );
    expect(card("season-champion").textContent).toContain("Nobody yet");
    expect(card("season-champion").querySelector(".pa-hp-tier")!.textContent).toBe("Legendary");
  });

  it("a face's hover says when that player earned it; only faces the Hall already names", async () => {
    held.lobby = { ...EMPTY_LOBBY, players: [pat, ash, { ...old, avatar: "avatar-09" }] };
    await openHall(badgeHall());
    const faces = [...card("first-blood").querySelectorAll(".pa-hp-face")];
    // Every holder, no "+N".
    expect(faces.map((f) => f.querySelector(".pa-hp-face-tip")!.textContent)).toEqual([
      "Ash earned it on Dec 10",
      "Pat earned it on Nov 3",
      "Old earned it on Oct 3",
    ]);
    // Old has a picture, but the Hall names Old nowhere else: the default face, never Old's picture.
    expect(faces[2]!.querySelector("img")!.getAttribute("src")).toBe(avatarUrl(null));
    expect(faces[2]!.querySelector("img")!.getAttribute("src")).not.toBe(avatarUrl("avatar-09"));
    expect(card("first-blood").textContent).not.toMatch(/\+\d/);
    expect(card("games").querySelector(".pa-hp-face-tip")!.textContent).toBe(
      "Pat: Veteran since Nov 20",
    );
  });

  it("the medallions are drawn in the page, from one set of symbols", async () => {
    await openHall(badgeHall());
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
    // Pictures on the wall are only faces (five: three on First Blood, one each on Night Owl and Veteran).
    expect(
      [...wall.querySelectorAll("img")].every((img) => img.classList.contains("pa-avatar")),
    ).toBe(true);
  });

  it("the first screen's faces are asked for ahead of the fonts and trophies; the wall's are not", async () => {
    await openHall(
      badgeHall({
        belt: {
          holder: pat.userId,
          since: "2026-12-10T10:00:00Z",
          defences: 0,
          defendBy: null,
          idleDays: 3,
        },
        season: {
          number: 2,
          month: "2026-12",
          lastMonth: "2027-01",
          endsAt: "2027-02-01T00:00:00Z",
          places: [{ place: 1, userId: pat.userId, rating: 1086 }],
          games: 0,
        },
      }),
    );
    // The Belt holder and the podium: high, and not lazy (always at the top).
    const first = [".pa-hp-holder img", ".pa-hp-who img"].map(drawn);
    expect(first.map((list) => list.length)).toEqual([1, 1]);
    for (const img of first.flat()) {
      expect(img.getAttribute("fetchpriority")).toBe("high");
      expect(img.getAttribute("loading")).toBe("eager");
    }
    // The trophies and the Belt picture wait their turn.
    const later = [".pa-hp-cup", ".pa-hp-belt-art"].map(drawn);
    expect(later.map((list) => list.length)).toEqual([4, 1]);
    for (const img of later.flat()) {
      expect(img.getAttribute("fetchpriority")).toBe("low");
    }
    // The wall's faces stay lazy, at the usual priority.
    expect(document.querySelectorAll(".pa-hp-wall img").length).toBeGreaterThan(0);
    for (const img of document.querySelectorAll(".pa-hp-wall img")) {
      expect(img.getAttribute("fetchpriority")).toBeNull();
      expect(img.getAttribute("loading")).toBe("lazy");
    }
  });

  it("nobody has a badge: the wall is still drawn, every badge locked", async () => {
    await openHall(badgeHall({ badges: [], progress: [] }));
    expect(document.querySelectorAll(".pa-hp-locked")).toHaveLength(48);
  });
});

describe("the leaderboard's medallions", () => {
  // The owner's choice: every badge by tier, not "the best three, then +N".
  it("lists every badge, Legendary first, no +N", () => {
    const shown = rowBadges([
      { key: "first-blood", label: "First Blood" },
      { key: "belt", label: "Belt Holder" },
      { key: "hat-trick", label: "Hat-Trick" },
      { key: "nemesis", label: "Nemesis" },
      { key: "night-owl", label: "Night Owl" },
    ]);
    expect(shown.map((b) => b.key)).toEqual([
      "belt",
      "nemesis",
      "hat-trick",
      "first-blood",
      "night-owl",
    ]);
  });

  it("draws them all on the row, each named on hover or focus", async () => {
    const badges = [
      { key: "belt", label: "Belt Holder" },
      { key: "nemesis", label: "Nemesis" },
      { key: "marathon", label: "Marathon" },
      { key: "night-owl", label: "Night Owl" },
    ];
    await openHall(
      badgeHall({
        board: [rankedRow(pat.userId, 1, { badges })],
      }),
    );
    const row = document.querySelector("tbody tr.pa-hp-r1")!;
    expect(row.querySelectorAll(".pa-hp-chip")).toHaveLength(4);
    expect(row.querySelector(".pa-tier-legendary")).toBeTruthy();
    expect(row.querySelector('[data-testid="row-badges"]')!.textContent).not.toMatch(/\+\d/);
    const owl = row.querySelector('[data-badge="night-owl"]')!;
    expect(owl.querySelector(".pa-hp-chip-tip")!.textContent).toBe(
      "Night Owl, Common: Finished a game after midnight.",
    );
  });
});

describe("the 7 new records as cards", () => {
  const people = peopleOf([ash]);
  it.each([
    [recordOf("most-games", 31, { at: "2026-11-29T21:00:00Z" }), "31", "games played out · Nov 29"],
    [recordOf("season-wins", 14, { detail: "2026-11" }), "14", "November 2026"],
    [recordOf("peak-rating", 1140, { at: "2026-11-22T20:00:00Z" }), "1,140", "reached Nov 22"],
    [
      recordOf("biggest-upset", 220, { detail: "u-ash", at: "2026-11-29T21:00:00Z" }),
      "220 points",
      "beat Ash · Nov 29",
    ],
    [
      recordOf("belt-reign", 9, { detail: "now", from: "2026-11-22T20:00:00Z" }),
      "9 days",
      "since Nov 22, and holding",
    ],
    [
      recordOf("belt-defences", 4, { from: "2026-11-03T20:00:00Z" }),
      "4",
      "in the reign from Nov 3",
    ],
    [
      recordOf("longest-time", 95, { detail: "u-ash", at: "2026-11-12T20:00:00Z" }),
      "95 minutes",
      "beat Ash · Nov 12",
    ],
  ])("%o", (record, value, detail) => {
    expect(recordValue(record)).toBe(value);
    expect(recordDetail(record, people)).toBe(detail);
  });
});
