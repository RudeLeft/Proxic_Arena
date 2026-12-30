// Tests only: a sample Hall, empty but for what a test gives it, and the page that shows it.

import { render } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter } from "react-router";
import { vi } from "vitest";
import HallPage from "../hall/HallPage";
import type { Hall, HallQualifying, HallRecord, HallRow } from "../hall/hall";
import { json, settle } from "./test-page";

export const hallOf = (over: Partial<Hall> = {}): Hall => ({
  season: {
    number: 3,
    month: "2026-12",
    lastMonth: "2027-01",
    endsAt: "2027-02-01T07:00:00Z",
    games: 0,
    places: [],
  },
  belt: { holder: null, since: null, defences: 0, defendBy: null, idleDays: 3 },
  board: [],
  allTime: [],
  qualifying: [],
  records: [],
  rivalries: [],
  rival: null,
  latest: [],
  past: [],
  avatars: {},
  badges: [],
  progress: [],
  ...over,
});

/** Three badges earned, by Pat, Ash and Old, and four on the way. */
export const badgeHall = (over: Partial<Hall> = {}): Hall =>
  hallOf({
    // Old is on the wall but named nowhere else: no avatar, so the default face.
    avatars: { "u-pat": "avatar-03", "u-ash": null },
    badges: [
      {
        key: "first-blood",
        holders: [
          { userId: "u-ash", at: "2026-12-10T10:00:00Z" },
          { userId: "u-pat", at: "2026-11-03T10:00:00Z" },
          { userId: "u-old", at: "2026-10-03T10:00:00Z" },
        ],
      },
      { key: "night-owl", holders: [{ userId: "u-pat", at: "2026-12-01T02:00:00Z" }] },
      { key: "games", holders: [{ userId: "u-pat", at: "2026-11-20T10:00:00Z", level: 2 }] },
    ],
    progress: [
      { key: "games", have: 31, need: 100 },
      { key: "iron-man", have: 4, need: 5 },
      { key: "loyal", have: 3, need: 10 },
      { key: "nemesis", have: 0, need: 5 },
    ],
    ...over,
  });

/** The Hall's page on what the server serves; the sign-in and the lobby are the test's own. */
export async function openHall(served: Hall) {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => json(url === "/api/hall" ? served : {})),
  );
  render(createElement(MemoryRouter, null, createElement(HallPage)));
  await settle();
}

export const rankedRow = (userId: string, rank: number, over: Partial<HallRow> = {}): HallRow => ({
  userId,
  rank,
  move: null,
  rating: 1200 - rank * 10,
  change: 0,
  wins: 6,
  losses: 3,
  draws: 0,
  form: "WWLWL",
  badges: [],
  deck: null,
  ...over,
});

export const qualifyingRow = (
  userId: string,
  over: Partial<HallQualifying> = {},
): HallQualifying => ({
  userId,
  games: 2,
  wins: 1,
  losses: 1,
  draws: 0,
  form: "WL",
  last: null,
  ...over,
});

export const recordOf = (
  key: string,
  value: number,
  over: Partial<HallRecord> = {},
): HallRecord => ({
  key,
  label: key,
  userId: "u-pat",
  value,
  detail: "",
  at: null,
  from: null,
  ...over,
});
