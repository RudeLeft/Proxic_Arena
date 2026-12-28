// The Admin page's numbers: the five tiles and the counts beside the sections.

import { primedFetch } from "../early/firstReads";
import { adminOverviewAddress, dayStart } from "../early/earlyPages";
import { adminRead } from "./adminCall";
import type { ServerState } from "./serverState";

/**
 * The five tiles' and the tab counts' numbers, counted by the
 * server by the same rules as `signInsByPerson` (server `AdminOverview.kt`), with the server's state.
 */
export interface AdminOverview {
  accounts: number;
  disabled: number;
  rooms: number;
  playing: number;
  games: number;
  gamesToday: number;
  didNotStart: number;
  signInNames: number;
  signedInToday: number;
  failedToday: number;
  reports: number;
  newReports: number;
  keepDays: number;
  server: ServerState;
  /** The listed games that started (the Games section's count). */
  gamesStarted?: number;
  /** Invitations waiting for an answer ("1 invite waiting" beside Accounts). */
  invitesWaiting?: number;
}

/** The overview for the day that began at [since] (the viewer's midnight). */
export const fetchOverview = (since = dayStart(), fetchFn: typeof fetch = primedFetch) =>
  adminRead(adminOverviewAddress(since), (b) => b as unknown as AdminOverview, fetchFn);

/**
 * The five tiles' numbers from the server's overview (none yet: all
 * nought, as the page drew them before its lists arrived).
 */
export function overviewNumbers(counted: AdminOverview | undefined, online: number, away: number) {
  return {
    online,
    away,
    active: counted?.accounts ?? 0,
    disabled: counted?.disabled ?? 0,
    rooms: counted?.rooms ?? 0,
    playing: counted?.playing ?? 0,
    gamesToday: counted?.gamesToday ?? 0,
    didNotStart: counted?.didNotStart ?? 0,
    signedIn: counted?.signedInToday ?? 0,
    failed: counted?.failedToday ?? 0,
  };
}
