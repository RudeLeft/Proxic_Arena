// @vitest-environment jsdom

// The Hall's leaderboard the whole width, the Records box below
// it, then the Badges. Read off the real page from a served /api/hall: the
// order, "Season N Standings" (the server's number), the leaderboard as tall
// as its header and five rows (useFiveRows), the rival as one pill. The look
// itself (heights, widths, scrolling) is measured in the browser:
// e2e/lobby.spec.ts.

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

import { BOARD_PLAYERS } from "./Leaderboard";
import { hallOf, openHall, qualifyingRow, rankedRow } from "../testing/test-hall";
import type { Hall } from "./hall";

const NOW = Date.parse("2026-12-15T12:00:00Z");
const me = { userId: "u-me", displayName: "Me", role: "PLAYER" };
const pat = { userId: "u-pat", displayName: "Pat" };

const row = (rank: number) => rankedRow(rank === 1 ? pat.userId : `u-${rank}`, rank);

function hall(over: Partial<Hall> = {}): Hall {
  return hallOf({
    avatars: { [pat.userId]: "avatar-03", [me.userId]: null },
    ...over,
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
  held.auth = { status: "authenticated", user: me };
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

describe("the order: leaderboard, Records box, Badges", () => {
  it("the leaderboard closes the first screen; the Records box follows it, then the wall", async () => {
    await openHall(hall({ board: [row(1)] }));
    const screenEl = document.querySelector(".pa-hp-screen")!;
    const board = screen.getByRole("heading", { name: "Leaderboard" }).closest("section");
    const side = document.querySelector(".pa-hp-side")!;
    const wall = screen.getByRole("heading", { name: "Badges" }).closest("section");
    expect(screenEl.lastElementChild).toBe(board);
    expect(screenEl.nextElementSibling).toBe(side);
    expect(side.nextElementSibling).toBe(wall);
    expect(screenEl.contains(side)).toBe(false);
  });
});

describe("the standings by the season's number", () => {
  it("the number is the server's, whatever the month", async () => {
    await openHall(
      hall({
        season: {
          number: 12,
          month: "2028-04",
          endsAt: "2028-06-01T00:00:00Z",
          places: [],
          games: 0,
        },
      }),
    );
    expect(screen.getByRole("heading", { name: "Season 12 Standings" })).toBeTruthy();
  });
});

describe("All Time", () => {
  it("shows every season's players in their own order, and none still playing their way in", async () => {
    await openHall(
      hall({
        board: [rankedRow("u-me", 1)],
        allTime: [rankedRow("u-pat", 1), rankedRow("u-me", 2)],
        qualifying: [qualifyingRow("u-new")],
      }),
    );
    const names = () =>
      [...screen.getByTestId("hall-board-rows").querySelectorAll("tbody .pa-hp-player")].map(
        (el) => el.textContent,
      );
    expect(names()[0]).toBe("Me");
    expect(screen.queryByText("Playing Their Way In")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "All Time" }));
    expect(names()).toEqual(["Pat", "Me"]);
    expect(screen.queryByText("Playing Their Way In")).toBeNull();
  });
});

describe("the leaderboard shows five players, the rest scroll", () => {
  it("eight players: the list ends at the fifth row's foot", async () => {
    drawRows();
    await openHall(hall({ board: [1, 2, 3, 4, 5, 6, 7, 8].map(row) }));
    const list = screen.getByTestId("hall-board-rows");
    expect(list.querySelectorAll("tbody tr")).toHaveLength(8);
    expect(BOARD_PLAYERS).toBe(5);
    // Header 40 + five rows of 60.
    expect(list.style.maxHeight).toBe("340px");
  });

  it("five players or fewer: no limit", async () => {
    drawRows();
    await openHall(hall({ board: [1, 2, 3, 4, 5].map(row) }));
    expect(screen.getByTestId("hall-board-rows").style.maxHeight).toBe("");
  });

  it("counts players only: a heading row among them is one row more", async () => {
    drawRows();
    await openHall(
      hall({
        board: [1, 2, 3].map(row),
        qualifying: ["u-q1", "u-q2", "u-q3"].map((userId) => qualifyingRow(userId)),
      }),
    );
    // Three ranked, the "Playing Their Way In" heading row, then three: seven rows.
    const list = screen.getByTestId("hall-board-rows");
    expect(list.querySelectorAll("tbody tr")).toHaveLength(7);
    // Down to the second player under the heading: header 40, six rows of 60.
    expect(list.style.maxHeight).toBe("400px");
  });

  it("nobody ranked: the empty line and the heading are not counted as players either", async () => {
    drawRows();
    await openHall(
      hall({
        qualifying: [1, 2, 3, 4, 5, 6].map((n) => qualifyingRow(`u-q${n}`)),
      }),
    );
    // The line, the heading, then five players: header 40, seven rows of 60.
    expect(screen.getByTestId("hall-board-rows").style.maxHeight).toBe("460px");
  });
});

describe("Your rival, one compact pill", () => {
  it("the label beside one pill: You, the score, the rival", async () => {
    await openHall(
      hall({
        rival: {
          a: me.userId,
          b: pat.userId,
          aWins: 6,
          bWins: 16,
          draws: 0,
          lastWinner: null,
          lastTurn: null,
          lastAt: null,
        },
      }),
    );
    const strip = document.querySelector(".pa-hp-side .pa-hp-rival")!;
    const parts = [...strip.children];
    expect(parts.map((p) => p.className)).toEqual([
      "pa-small-label pa-hp-rival-label",
      "pa-hp-h2h",
    ]);
    expect(parts[0]!.textContent).toBe("Your rival");
    const pill = parts[1]!;
    expect([...pill.children].map((c) => c.textContent)).toEqual(["You", "6 to 16", "Pat"]);
    // The two faces the Hall already names: no new picture.
    expect(pill.querySelectorAll("img.pa-avatar")).toHaveLength(2);
  });
});
