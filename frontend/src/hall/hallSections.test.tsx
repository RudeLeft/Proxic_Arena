// @vitest-environment jsdom

// The Hall, round two, read off the real page from a served
// /api/hall. The wall's four sections, 12 badges each in the
// owner's tiers and words, the filters within the sections. A row
// with 13 badges shows every one, by tier, with no "+N"; a badge with many
// holders shows every face, overlapped to fit. The four tabs as
// cards, every record shown.

import { fireEvent, screen, within } from "@testing-library/react";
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
import { BADGES } from "./hallBadges";

const NOW = Date.parse("2026-12-15T12:00:00Z");
const pat = { userId: "u-pat", displayName: "Pat", role: "PLAYER" };
const ash = { userId: "u-ash", displayName: "Ash" };
const old = { userId: "u-old", displayName: "Old" };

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

// The owner's 48 badges: key, name, words, tier, in order.
const OWNERS: readonly (readonly [string, string, string, string])[] = [
  ["belt", "Belt Holder", "Holds the Champion's Belt right now.", "legendary"],
  ["season-champion", "Season Champion", "Finished a season in first place.", "legendary"],
  ["flawless", "Flawless", "Won without losing a single life.", "legendary"],
  ["nemesis", "Nemesis", "Beat the same player 5 times in a row.", "legendary"],
  ["iron-wall", "Iron Wall", "Defended the Belt 3 times in one reign.", "legendary"],
  [
    "against-the-odds",
    "Against the Odds",
    "Mulliganed down to 5 cards and still won.",
    "legendary",
  ],
  [
    "back-from-the-brink",
    "Back from the Brink",
    "Won after falling to 3 life or less.",
    "legendary",
  ],
  [
    "perfect-season",
    "Perfect Season",
    "Went a whole season unbeaten, 5 games or more.",
    "legendary",
  ],
  ["grand-slam", "Grand Slam", "Won with a one-color deck in each of the 5 colors.", "legendary"],
  ["dynasty", "Dynasty", "Won 2 seasons.", "legendary"],
  ["clean-sweep", "Clean Sweep", "Beat every other ranked player in one season.", "legendary"],
  ["infinite", "Infinite", "Dealt 100 damage or gained 100 life in one game.", "legendary"],
  ["speed-demon", "Speed Demon", "Won by turn 5 this season.", "epic"],
  ["giant-slayer", "Giant Slayer", "Beat the season's leader, this season.", "epic"],
  ["loyal", "Loyal", "Won 10 games with the same deck.", "epic"],
  ["library-burner", "Library Burner", "Won by emptying the opponent's library.", "epic"],
  ["haymaker", "Haymaker", "Dealt 15 or more damage in one turn.", "epic"],
  ["spellslinger", "Spellslinger", "Cast 5 or more spells in one turn.", "epic"],
  ["deck-master", "Deck Master", "Won with 5 different decks.", "epic"],
  [
    "alternate-ending",
    "Alternate Ending",
    "Won through a card that says you win the game.",
    "epic",
  ],
  ["by-a-thread", "By a Thread", "Won with exactly one life left.", "epic"],
  ["pacifist", "Pacifist", "Won without attacking once.", "epic"],
  ["board-wipe", "Board Wipe", "5 or more creatures died at the same time.", "epic"],
  ["mana-screwed", "Mana Screwed", "Won with 2 lands or fewer on the battlefield.", "epic"],
  ["on-fire", "On Fire", "3 wins in a row, and counting.", "rare"],
  ["podium", "Podium", "Finished a season in the top 3.", "rare"],
  ["upset", "Upset", "Beat a player rated 100 or more above you.", "rare"],
  ["fountain-of-youth", "Fountain of Youth", "Reached 40 life, or 60 in Commander.", "rare"],
  ["overkill", "Overkill", "Won with your opponent at −10 life or below.", "rare"],
  ["usurper", "Usurper", "Took the Belt from its holder.", "rare"],
  ["peacemaker", "Peacemaker", "Drew a game. It's rarer than you think.", "rare"],
  ["venomous", "Venomous", "Won with poison counters.", "rare"],
  ["domain", "Domain", "Had all 5 basic land types on the battlefield at once.", "rare"],
  ["hat-trick", "Hat-Trick", "Won 3 games in one day.", "rare"],
  ["old-rivals", "Old Rivals", "Played 25 games against the same player.", "rare"],
  ["blackjack", "Blackjack", "Dealt exactly 21 damage in a game.", "rare"],
  ["first-blood", "First Blood", "Won a first game.", "common"],
  ["games", "Regular", "Played 10 games, then 25 for Veteran and 100 for Centurion.", "common"],
  ["night-owl", "Night Owl", "Finished a game after midnight.", "common"],
  ["iron-man", "Iron Man", "Played 5 games in one day.", "common"],
  ["wooden-spoon", "Wooden Spoon", "Finished a season dead last. Wear it proudly.", "common"],
  ["never-conceded", "Never Conceded", "Played 10 games and never conceded one.", "common"],
  ["marathon", "Marathon", "Won a game that reached turn 20.", "common"],
  ["swarm", "Swarm", "Made 10 or more tokens in one game.", "common"],
  ["mono-mage", "Mono Mage", "Won with a one-color deck.", "common"],
  ["life-to-spare", "Life to Spare", "Won with 30 life or more, or 50 in Commander.", "common"],
  ["generous", "Generous", "Shared a deck with another player.", "common"],
  ["mana-flooded", "Mana Flooded", "Won with 12 or more lands on the battlefield.", "common"],
];

const sectionCards = (tier: string) =>
  [...document.querySelectorAll<HTMLElement>(`[data-tier="${tier}"] .pa-hp-wall-grid > li`)].map(
    (li) => li.dataset["badge"],
  );

describe("the wall in 4 tier sections", () => {
  it("the catalogue is the owner's 48 badges, 12 per tier", () => {
    expect(BADGES.map((b) => [b.key, b.name, b.how, b.tier])).toEqual(OWNERS.map((c) => [...c]));
    for (const tier of ["legendary", "epic", "rare", "common"]) {
      expect(
        BADGES.filter((b) => b.tier === tier),
        tier,
      ).toHaveLength(12);
    }
  });

  it("draws Legendary, Epic, Rare and Common, each a title and its count (no line), then its 12", async () => {
    await openHall(badgeHall());
    const sections = [...document.querySelectorAll<HTMLElement>(".pa-hp-tier-sec")];
    expect(sections.map((s) => s.dataset["tier"])).toEqual(["legendary", "epic", "rare", "common"]);
    expect(sections.map((s) => s.querySelector("h3")!.textContent)).toEqual([
      "Legendary",
      "Epic",
      "Rare",
      "Common",
    ]);
    expect(sections.map((s) => s.querySelector(".pa-hp-tier-count")!.textContent)).toEqual(
      Array(4).fill("12 badges"),
    );
    // A tier keeps its name and count, with no line under it, and the wall
    // has no bottom note.
    for (const section of sections) {
      expect(section.querySelector(".pa-hp-tier-head")!.children).toHaveLength(3);
    }
    for (const section of sections) {
      const tier = section.dataset["tier"]!;
      const cards = [...section.querySelectorAll<HTMLElement>(".pa-hp-medal-card")];
      expect(cards).toHaveLength(12);
      // Each medallion's ring matches its section, and its tier is in words.
      for (const c of cards) {
        expect(c.className).toContain(`pa-tier-${tier}`);
        expect(c.querySelector(".pa-hp-tier")!.textContent.toLowerCase()).toBe(tier);
        const words = OWNERS.find(([key]) => key === c.dataset["badge"])!;
        expect(c.querySelector(".pa-hp-medal-how")!.textContent).toBe(words[2]);
      }
    }
  });

  it("the filters work within each section; a section they empty is not drawn", async () => {
    await openHall(badgeHall());
    fireEvent.click(screen.getByRole("button", { name: "Mine" }));
    // Pat's three are all Common.
    expect(
      [...document.querySelectorAll<HTMLElement>(".pa-hp-tier-sec")].map((s) => s.dataset["tier"]),
    ).toEqual(["common"]);
    expect(sectionCards("common")).toEqual(["night-owl", "games", "first-blood"]);
    fireEvent.click(screen.getByRole("button", { name: "Still to Earn" }));
    expect(sectionCards("common")).toHaveLength(9);
    expect(sectionCards("legendary")).toHaveLength(12);
    // Inside a section: the closest first (Loyal, three of ten, heads Epic).
    expect(sectionCards("epic")[0]).toBe("loyal");
  });
});

describe("every badge, every face", () => {
  const thirteen = [
    "first-blood",
    "night-owl",
    "belt",
    "loyal",
    "on-fire",
    "season-champion",
    "games",
    "haymaker",
    "upset",
    "iron-man",
    "podium",
    "speed-demon",
    "venomous",
  ];

  it("a row with 13 badges shows all 13 as mini medallions, Legendary first, no +N", async () => {
    await openHall(
      badgeHall({
        board: [
          rankedRow(pat.userId, 1, {
            // As the server sends them now: the key, and a label only where it is not the name.
            badges: thirteen.map((key) =>
              key === "on-fire" ? { key, label: "On Fire: 4 wins in a row" } : { key },
            ),
          }),
        ],
      }),
    );
    const chips = [
      ...document.querySelectorAll<HTMLElement>('[data-testid="row-badges"] .pa-hp-chip'),
    ];
    expect(chips).toHaveLength(13);
    const tiers = chips.map((c) => /pa-tier-(\w+)/.exec(c.className)?.[1] ?? "");
    const rank: Record<string, number> = { legendary: 4, epic: 3, rare: 2, common: 1 };
    const ranks = tiers.map((t) => rank[t] ?? 0);
    expect(ranks).toEqual([...ranks].sort((a, b) => b - a));
    expect(tiers.slice(0, 2)).toEqual(["legendary", "legendary"]);
    expect(document.querySelector('[data-testid="row-badges"]')!.textContent).not.toMatch(/\+\d/);
    // Hover or focus names it: each can take the focus, and its tooltip says name and tier.
    // One Tab stop on the row, the first; the arrows reach the rest.
    expect(chips.map((c) => c.tabIndex)).toEqual(chips.map((_, i) => (i === 0 ? 0 : -1)));
    const fire = chips.find((c) => c.dataset["badge"] === "on-fire")!;
    expect(fire.querySelector(".pa-hp-chip-tip")!.textContent).toBe(
      "On Fire, Rare: 4 wins in a row (a loss or a draw ends the run).",
    );
    const games = chips.find((c) => c.dataset["badge"] === "games")!;
    expect(games.querySelector(".pa-hp-chip-tip")!.textContent).toMatch(/^Regular, Common: /);
  });

  it("a badge with many holders shows every face, told how many so they overlap to fit", async () => {
    const many = Array.from({ length: 14 }, (_, i) => ({
      userId: i === 0 ? pat.userId : `u-p${i}`,
      at: `2026-12-${String(i + 1).padStart(2, "0")}T02:00:00Z`,
    }));
    held.lobby = {
      ...EMPTY_LOBBY,
      players: [
        { ...pat, avatar: "avatar-03" },
        ...many.slice(1).map((h, i) => ({ userId: h.userId, displayName: `P${i}` })),
      ],
    };
    await openHall(badgeHall({ badges: [{ key: "night-owl", holders: many }] }));
    const owl = document.querySelector<HTMLElement>('[data-badge="night-owl"]')!;
    expect(owl.querySelectorAll(".pa-hp-face")).toHaveLength(14);
    expect(owl.querySelector<HTMLElement>(".pa-hp-medal-by")!.style.getPropertyValue("--n")).toBe(
      "14",
    );
    expect(owl.textContent).not.toMatch(/\+\d/);
    // Only Pat is named by this Hall: the other 13 are the default face, no picture of theirs.
    const pictures = new Set(
      [...owl.querySelectorAll("img")].map((img) => img.getAttribute("src")),
    );
    expect(pictures.size).toBe(2);
  });
});

describe("the side panel's tabs as cards", () => {
  const cole = { userId: "u-cole", displayName: "Cole" };
  const served = () =>
    badgeHall({
      avatars: { [pat.userId]: "avatar-03", [ash.userId]: null, [cole.userId]: null },
      rivalries: [
        {
          a: pat.userId,
          b: ash.userId,
          aWins: 11,
          bWins: 2,
          draws: 0,
          lastWinner: pat.userId,
          lastTurn: 9,
          lastAt: "2026-12-03T20:00:00Z",
        },
        {
          a: ash.userId,
          b: cole.userId,
          aWins: 1,
          bWins: 1,
          draws: 1,
          lastWinner: null,
          lastTurn: 15,
          lastAt: "2026-11-29T20:00:00Z",
        },
      ],
      latest: [
        {
          at: "2026-12-15T11:48:00Z",
          kind: "win",
          players: [pat.userId, ash.userId],
          turn: 9,
          change: 16,
          beltTaken: true,
        },
        {
          at: "2026-12-14T09:00:00Z",
          kind: "draw",
          players: [ash.userId, cole.userId],
          turn: 15,
          change: null,
          beltTaken: false,
        },
      ],
      past: [
        {
          number: 1,
          month: "2026-11",
          endsAt: "2026-12-01T00:00:00Z",
          games: 42,
          places: [
            { place: 2, userId: ash.userId, rating: 1040 },
            { place: 1, userId: pat.userId, rating: 1090 },
            { place: 3, userId: cole.userId, rating: 1010 },
            { place: 4, userId: "u-old", rating: 950 },
          ],
        },
      ],
    });

  beforeEach(() => {
    held.lobby = { ...EMPTY_LOBBY, players: [pat, ash, old, cole] };
  });

  it("Rivalries: both faces and names, the score, the games, and the last result", async () => {
    await openHall(served());
    fireEvent.click(screen.getByRole("button", { name: "Rivalries" }));
    const cards = [...document.querySelectorAll<HTMLElement>(".pa-hp-rv")];
    expect(cards).toHaveLength(2);
    expect(cards[0]!.querySelectorAll("img.pa-avatar")).toHaveLength(2);
    expect(cards[0]!.querySelector(".pa-hp-rv-score")!.textContent).toBe("11 to 2");
    expect(cards[0]!.querySelector(".pa-hp-rv-games")!.textContent).toBe("13 games");
    expect(cards[0]!.querySelector(".pa-hp-rv-last")!.textContent).toBe(
      "Last: Pat won on turn 9 · Dec 3",
    );
    expect(cards[1]!.querySelector(".pa-hp-rv-last")!.textContent).toBe(
      "Last: a draw on turn 15 · Nov 29",
    );
  });

  it("Latest: W or D, the winner's face, the line, turn, when, the Belt, the rating change", async () => {
    await openHall(served());
    fireEvent.click(screen.getByRole("button", { name: "Latest" }));
    const cards = [...document.querySelectorAll<HTMLElement>(".pa-hp-lt")];
    expect(cards.map((c) => c.querySelector(".pa-hp-lt-mark")!.textContent)).toEqual(["W", "D"]);
    expect(cards[0]!.querySelector("b")!.textContent).toBe("Pat beat Ash");
    expect(cards[0]!.querySelector("small")!.textContent).toBe(
      "turn 9 · takes the Belt · 12 minutes ago",
    );
    expect(cards[0]!.querySelector(".pa-hp-lt-change")!.textContent).toBe("+16");
    expect(cards[0]!.querySelectorAll("img.pa-avatar")).toHaveLength(1);
    expect(cards[1]!.querySelector("b")!.textContent).toBe("Ash and Cole drew");
    expect(cards[1]!.querySelector(".pa-hp-lt-change")!.textContent).toBe("±0");
  });

  it("Past Seasons: the month, its games, and the 3 trophy holders with their trophies", async () => {
    await openHall(served());
    fireEvent.click(screen.getByRole("button", { name: "Past Seasons" }));
    const card = document.querySelector<HTMLElement>(".pa-hp-ps")!;
    expect(card.querySelector(".pa-hp-ps-month")!.textContent).toBe("November 2026");
    expect(card.querySelector(".pa-hp-ps-games")!.textContent).toBe("42 games");
    const places = [...card.querySelectorAll(".pa-hp-ps-place")];
    expect(places.map((p) => p.textContent)).toEqual(["Pat", "Ash", "Cole"]);
    for (const p of places) {
      expect(p.querySelector("img.pa-hp-ps-cup")).toBeTruthy();
      expect(p.querySelector("img.pa-avatar")).toBeTruthy();
    }
  });

  it("Records: every card, in the panel that scrolls, with no button to show more", async () => {
    const records = Array.from({ length: 18 }, (_, i) => recordOf(`r-${i}`, i));
    await openHall({ ...served(), records });
    const body = screen.getByTestId("hall-tab-body");
    expect(body.querySelectorAll(".pa-hp-rec-cards .pa-hp-rec-card")).toHaveLength(18);
    expect(within(body).queryAllByRole("button")).toEqual([]);
    expect(within(body).queryByRole("heading")).toBeNull();
  });

  it("Records: Commander's own stand under a heading of their own", async () => {
    const records = [
      recordOf("fastest-win", 4),
      { ...recordOf("fastest-win", 7), commander: true },
    ];
    await openHall({ ...served(), records });
    const body = screen.getByTestId("hall-tab-body");
    expect(within(body).getByRole("heading").textContent).toBe("Commander");
    const [shared, own] = [...body.querySelectorAll(".pa-hp-rec-cards")].map((list) =>
      [...list.querySelectorAll(".pa-hp-rec-value")].map((value) => value.textContent),
    );
    expect([shared, own]).toEqual([["Turn 4"], ["Turn 7"]]);
  });
});
