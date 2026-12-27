// Tests only: a sample Hall, empty but for what a test gives it.

import type { Hall, HallQualifying, HallRecord, HallRow } from "../hall/hall";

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
