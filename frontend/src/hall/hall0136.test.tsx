// @vitest-environment jsdom

// Spec 0136 -- the ten badges and seven records from each game's numbers, on
// the real page from a served /api/hall: the ten medallions are on the wall,
// each drawn from the page's own symbols, "Nobody yet" until somebody earns
// one (games from before have no numbers: they start empty), and each new
// record's card says its figure and line as the canvas does.

import { act, render } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthState } from "../account/auth";
import { EMPTY_LOBBY, type LobbyState } from "../lobby/state";
import { forgetKept } from "../early/kept";

const held: { auth: AuthState; lobby: LobbyState } = vi.hoisted(() => ({
  auth: { status: "loading" },
  lobby: {} as LobbyState,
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

import HallPage from "./HallPage";
import type { Hall } from "./hall";
import { recordDetail, recordValue } from "./recordWords";
import { BADGES } from "./hallBadges";
import { peopleOf } from "../base/people";

const NOW = Date.parse("2026-12-15T12:00:00Z");
const pat = { userId: "u-pat", displayName: "Pat", role: "PLAYER" };
const ash = { userId: "u-ash", displayName: "Ash" };

// Spec 0141 re-tiered four of them (Back from the Brink and Against the Odds to
// Legendary, Library Burner to Epic, Swarm to Common).
const NEW = [
  ["haymaker", "Haymaker", "Epic", "burst"],
  ["overkill", "Overkill", "Rare", "overkill"],
  ["flawless", "Flawless", "Legendary", "gem"],
  ["back-from-the-brink", "Back from the Brink", "Legendary", "brink"],
  ["fountain-of-youth", "Fountain of Youth", "Rare", "fountain"],
  ["venomous", "Venomous", "Rare", "vial"],
  ["library-burner", "Library Burner", "Epic", "books"],
  ["swarm", "Swarm", "Common", "swarm"],
  ["spellslinger", "Spellslinger", "Epic", "sparkle"],
  ["against-the-odds", "Against the Odds", "Legendary", "dice"],
] as const;

function hall(over: Partial<Hall> = {}): Hall {
  return {
    season: { number: 2, month: "2026-12", endsAt: "2027-01-01T00:00:00Z", places: [], games: 0 },
    belt: { holder: null, since: null, defences: 0, defendBy: null, idleDays: 3 },
    board: [],
    allTime: [],
    qualifying: [],
    records: [],
    rivalries: [],
    rival: null,
    latest: [],
    past: [],
    avatars: { [pat.userId]: "avatar-03", [ash.userId]: null },
    badges: [{ key: "haymaker", holders: [{ userId: ash.userId, at: "2026-12-12T21:00:00Z" }] }],
    progress: [],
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

const card = (key: string) => document.querySelector<HTMLElement>(`[data-badge="${key}"]`)!;

beforeEach(() => {
  forgetKept();
  held.lobby = { ...EMPTY_LOBBY, players: [pat, ash] };
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("spec 0136 · the ten badges from each game's numbers", () => {
  it("F-0136-C: all ten are on the wall, with their tier in words and their own drawn symbol", async () => {
    await open(hall());
    for (const [key, name, tier, symbol] of NEW) {
      const medal = card(key);
      expect(medal, key).not.toBeNull();
      expect(medal.querySelector(".pa-hp-medal-name")!.textContent).toBe(name);
      expect(medal.querySelector(".pa-hp-tier")!.textContent).toBe(tier);
      expect(medal.querySelector(".pa-hp-medal use")!.getAttribute("href")).toBe(
        `#pa-sym-${symbol}`,
      );
      expect(document.querySelectorAll(`symbol#pa-sym-${symbol}`), symbol).toHaveLength(1);
      expect(medal.querySelector("img.pa-hp-medal, .pa-hp-medal img")).toBeNull();
    }
    // Ten symbols no other badge draws: each medallion looks like itself.
    const keys = new Set<string>(NEW.map(([key]) => key));
    const older = new Set(BADGES.filter((b) => !keys.has(b.key)).map((b) => b.symbol));
    expect(NEW.filter(([, , , symbol]) => older.has(symbol))).toEqual([]);
  });

  it("F-0136-C: nobody has one yet -- the wall says so; a holder shows with the date", async () => {
    await open(hall());
    expect(card("flawless").textContent).toContain("Nobody yet");
    expect(card("flawless").classList.contains("pa-hp-locked")).toBe(true);
    expect(card("haymaker").textContent).not.toContain("Nobody yet");
    expect(card("haymaker").querySelector(".pa-hp-face-tip")!.textContent).toBe(
      "Ash earned it on Dec 12",
    );
  });
});

describe("spec 0136 · the seven records from each game's numbers", () => {
  const people = peopleOf([ash, { userId: "u-dana", displayName: "Dana" }]);
  const at = "2026-12-12T21:00:00Z";
  const rec = (key: string, value: number, detail = "") => ({
    key,
    label: key,
    userId: "u-pat",
    value,
    detail,
    at,
    from: null,
  });
  it.each([
    [rec("damage-game", 47, "u-ash"), "47", "vs Ash · Dec 12"],
    [rec("damage-turn", 17, "u-ash"), "17", "vs Ash · Dec 12"],
    [rec("highest-life", 63, "Boros Rush"), "63 life", "Boros Rush · Dec 12"],
    [rec("closest-call", 1, "u-dana"), "Won at 1", "beat Dana · Dec 12"],
    [rec("life-gained", 24, "Boros Rush"), "24 life", "Boros Rush · Dec 12"],
    [rec("spells-turn", 7, "Storm"), "7 spells", "Storm · Dec 12"],
    [rec("biggest-army", 31, "Goblins"), "31 tokens", "Goblins · Dec 12"],
  ])("%o", (record, value, detail) => {
    expect(recordValue(record)).toBe(value);
    expect(recordDetail(record, people)).toBe(detail);
  });

  it("each draws its mark from the page's symbols", async () => {
    const records = [
      "damage-game",
      "damage-turn",
      "highest-life",
      "closest-call",
      "life-gained",
      "spells-turn",
      "biggest-army",
    ].map((key) =>
      rec(key, 3, key.startsWith("damage") || key === "closest-call" ? "u-ash" : "A deck"),
    );
    await open(hall({ records }));
    const marks = [...document.querySelectorAll(".pa-hp-rec-card .pa-hp-rec-mark use")].map((u) =>
      u.getAttribute("href"),
    );
    expect(marks).toEqual(
      ["fist", "burst", "heart", "brink", "fountain", "sparkle", "swarm"].map(
        (m) => `#pa-sym-${m}`,
      ),
    );
    for (const href of marks) expect(document.querySelectorAll(`symbol${href}`)).toHaveLength(1);
  });
});
