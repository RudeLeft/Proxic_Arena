// @vitest-environment jsdom

// The Hall of Champions' words and numbers, as its page shows them.

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Hall } from "./hall";
import { forgetKept } from "../early/kept";
import { EMPTY_LOBBY, type LobbyState } from "../lobby/state";
import { hallOf, qualifyingRow, rankedRow, recordOf } from "../testing/test-hall";

const held: { lobby: LobbyState } = vi.hoisted(() => ({ lobby: {} as LobbyState }));
vi.mock("../account/AuthContext", () => ({
  useAuth: () => ({
    state: { status: "authenticated", user: { userId: "u-pat", displayName: "Pat" } },
  }),
}));
vi.mock("../shell/LobbyConnection", () => ({
  useLobbyConnection: () => ({ lobby: held.lobby, setLobby: () => {}, send: () => {} }),
}));

import HallPage from "./HallPage";

const NOW = Date.parse("2026-12-15T12:00:00Z");
const pat = { userId: "u-pat", displayName: "Pat" };
const mike = { userId: "u-mike", displayName: "big mike" };
const GONE = "u-gone";

async function open(served: Hall) {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(new Response(JSON.stringify(served)))),
  );
  const { rerender } = render(<HallPage />);
  await act(async () => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
  });
  return () => rerender(<HallPage key="again" />);
}
const tab = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const words = (selector: string) =>
  [...document.querySelectorAll(selector)].map((el) => el.textContent.trim());

it("Latest says who the Belt passed on to, and why", async () => {
  await open(
    hallOf({
      latest: [
        {
          at: "2026-12-14T12:00:00Z",
          kind: "belt",
          players: [pat.userId, mike.userId],
          turn: null,
          change: null,
          beltTaken: false,
        },
      ],
    }),
  );
  tab("Latest");
  const card = document.querySelector(".pa-hp-lt")!;
  expect(card.querySelector("b")!.textContent).toBe("Pat took over the Belt");
  expect(card.querySelector("small")!.textContent).toContain("ig mike hadn't played for 3 days");
  // No game was won: no W or D, and no rating beside it.
  expect(card.querySelector(".pa-hp-lt-change")).toBeNull();
});

beforeEach(() => {
  forgetKept();
  held.lobby = { ...EMPTY_LOBBY, players: [pat, mike] };
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the Hall's numbers", () => {
  it("records say thousands with a comma, and one of a thing as one", async () => {
    await open(
      hallOf({
        records: [
          recordOf("highest-life", 1_000_000),
          recordOf("damage-game", 12_345, { detail: mike.userId }),
          recordOf("biggest-army", 2_000),
          recordOf("spells-turn", 1),
          recordOf("deck-count", 1),
          recordOf("deck-count-2", 3),
          recordOf("most-games", 1),
        ],
      }),
    );
    expect(words(".pa-hp-rec-value")).toEqual([
      "1,000,000 life",
      "12,345",
      "2,000 tokens",
      "1 spell",
      "1",
      "3",
      "1",
    ]);
    expect(words(".pa-hp-rec-detail")).toEqual([
      "vs big mike",
      "different deck",
      "game played out",
    ]);
  });

  it("a win share is 100% or 0% only when it is exactly that; a falling rating has a true minus", async () => {
    const shares = [
      { wins: 199, losses: 1 },
      { wins: 1, losses: 299 },
      { wins: 5, losses: 0 },
      { wins: 0, losses: 5 },
    ];
    await open(
      hallOf({
        board: shares.map((share, i) => rankedRow(`u-${i}`, i + 1, { ...share, change: i - 2 })),
      }),
    );
    expect(words("tbody tr td:nth-child(5)")).toEqual(["99%", "1%", "100%", "0%"]);
    expect(words(".pa-hp-rating small")).toEqual(["−2", "−1", "+1"]);
  });
});

describe("the Belt's words", () => {
  const belt = (over: Partial<Hall["belt"]>) => hallOf({ belt: { ...hallOf().belt, ...over } });

  it("held for less than a day, never 'since today'", async () => {
    await open(belt({ holder: pat.userId, since: "2026-12-14T23:00:00Z" }));
    expect(words(".pa-hp-held")).toEqual(["Held for less than a day"]);
  });

  it("says once that nobody holds it, and who takes it next", async () => {
    await open(belt({}));
    expect(words(".pa-hp-belt-text")).toEqual([
      "The Champion's BeltNobody holds the BeltThe next game's winner takes it.",
    ]);
  });
});

describe("a season's name", () => {
  it("has its years, so the same months of two years differ", async () => {
    const past = (number: number, month: string, lastMonth?: string) => ({
      ...hallOf().season,
      number,
      month,
      lastMonth: lastMonth ?? null,
    });
    await open(
      hallOf({
        past: [past(1, "2026-11"), past(2, "2026-12", "2027-01"), past(8, "2027-12", "2028-01")],
      }),
    );
    tab("Past Seasons");
    expect(words(".pa-hp-ps-month")).toEqual([
      "December 2027 and January 2028",
      "December 2026 and January 2027",
      "November 2026",
    ]);
  });
});

describe("a player who has gone", () => {
  const served = () =>
    hallOf({
      belt: { ...hallOf().belt, holder: GONE, since: "2026-12-10T12:00:00Z" },
      board: [rankedRow(GONE, 1)],
      qualifying: [
        qualifyingRow(mike.userId, {
          last: { result: "loss", opponent: GONE, turn: 9, at: "2026-12-14T12:00:00Z" },
        }),
      ],
      records: [recordOf("longest-game", 22, { detail: GONE })],
      latest: [
        {
          at: "2026-12-15T11:00:00Z",
          kind: "win",
          players: [pat.userId, GONE],
          turn: null,
          change: 16,
          beltTaken: false,
        },
        {
          at: "2026-12-14T11:00:00Z",
          kind: "win",
          players: [GONE, mike.userId],
          turn: null,
          change: 16,
          beltTaken: false,
        },
      ],
    });

  it("is 'a former player' in a sentence and 'A former player' at a start; a player's name stays as written", async () => {
    await open(served());
    expect(words(".pa-hp-holder")).toEqual(["A former player"]);
    expect(words(".pa-hp-player")).toEqual(["A former player", "big mike"]);
    expect(words(".pa-hp-last")).toEqual(["Last: lost to a former player on turn 9 · yesterday"]);
    expect(words(".pa-hp-rec-detail")).toEqual(["beat a former player"]);
    tab("Latest");
    expect(words(".pa-hp-lt b")).toEqual([
      "Pat beat a former player",
      "A former player beat big mike",
    ]);
  });

  it("nobody is called that before the player list has arrived", async () => {
    held.lobby = EMPTY_LOBBY;
    const arrive = await open(served());
    expect(document.body.textContent).not.toMatch(/former player|A player\b/);
    expect(words(".pa-hp-player")).toEqual(["", ""]);
    held.lobby = { ...EMPTY_LOBBY, players: [pat, mike] };
    arrive();
    expect(words(".pa-hp-player")).toEqual(["A former player", "big mike"]);
  });
});
