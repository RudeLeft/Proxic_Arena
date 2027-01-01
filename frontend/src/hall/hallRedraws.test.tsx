// @vitest-environment jsdom

// What the Hall draws again when something elsewhere changes: a chat line, a
// player coming or going and the clock leave its board and badge wall alone.

import { act, cleanup, render } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { BADGES } from "./hallBadges";
import { forgetKept } from "../early/kept";
import { EMPTY_LOBBY, type LobbyState } from "../lobby/state";
import { LobbyConnectionContext } from "../shell/LobbyConnection";
import { hallOf, qualifyingRow, rankedRow, recordOf } from "../testing/test-hall";
import { countRenders } from "../testing/test-renders";

vi.mock("../account/AuthContext", () => ({
  useAuth: () => ({
    state: { status: "authenticated", user: { userId: "u-pat", displayName: "Pat" } },
  }),
}));

import HallPage from "./HallPage";

const pat = { userId: "u-pat", displayName: "Pat" };
const at = "2026-12-15T11:59:00Z";
const hall = hallOf({
  board: [rankedRow(pat.userId, 1, { badges: [{ key: "belt" }] })],
  qualifying: [
    qualifyingRow("u-ash", { last: { result: "win", opponents: [pat.userId], turn: 9, at } }),
  ],
  records: [recordOf("deck-count", 3)],
  badges: BADGES.map(({ key }) => ({ key, holders: [{ userId: pat.userId, at }] })),
});

let setLobby: (next: (now: LobbyState) => LobbyState) => void;
function Page() {
  const [lobby, set] = useState<LobbyState>({ ...EMPTY_LOBBY, players: [pat] });
  setLobby = set;
  return (
    <LobbyConnectionContext.Provider value={{ lobby, setLobby: set, send: () => {} }}>
      <HallPage />
    </LobbyConnectionContext.Provider>
  );
}

const renders = countRenders();
const drawn = () =>
  Object.fromEntries(
    ["RankedRow", "QualifyingRow", "BadgeChips", "RecordCard", "WallBadge"].map((name) => [
      name,
      renders.of(name),
    ]),
  );
const NONE = { RankedRow: 0, QualifyingRow: 0, BadgeChips: 0, RecordCard: 0, WallBadge: 0 };

beforeEach(async () => {
  forgetKept();
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse("2026-12-15T12:00:00Z"));
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(new Response(JSON.stringify(hall)))),
  );
  render(<Page />);
  await act(() => vi.advanceTimersByTimeAsync(5));
  // The page is drawn, so the counts below are of what is drawn AGAIN.
  expect(renders.of("WallBadge")).toBe(48);
  renders.clear();
});
afterEach(() => {
  cleanup();
  renders.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("a chat line redraws no row, badge or record", () => {
  act(() => setLobby((now) => ({ ...now, chat: [...now.chat] })));
  expect(renders.of("HallPage")).toBe(1);
  expect(drawn()).toEqual(NONE);
});

it("nor does a player coming or going", () => {
  act(() => setLobby((now) => ({ ...now, presence: [pat] })));
  expect(drawn()).toEqual(NONE);
});

it("nor does the clock, though the words that count time move", async () => {
  const last = () => document.querySelector(".pa-hp-last")!.textContent;
  const before = last();
  renders.clear();
  await act(() => vi.advanceTimersByTimeAsync(5 * 60_000));
  expect(last()).not.toBe(before);
  expect(drawn()).toEqual(NONE);
});

it("a player's new name does redraw them", () => {
  act(() => setLobby((now) => ({ ...now, players: [{ ...pat, displayName: "Patricia" }] })));
  expect(document.querySelector(".pa-hp-player")!.textContent).toBe("Patricia");
});
