// The Belt and the purge on the Admin page (spec 0048): their requests, and what a purge will delete, in words.

import { gameDate } from "../base/dates";
import { andList, counted } from "../base/words";
import { adminAct, adminRead } from "./adminCall";

/** The Belt as it stands, for the Belt and records tab. */
export interface AdminBelt {
  holder: string | null;
  since: string | null;
  defences: number;
  defendBy: string | null;
}

/** What a purge deletes: shown before, returned after. */
export interface PurgeCounts {
  games: number;
  /** A player purge: their games against each opponent, by name. */
  against: Record<string, number>;
  decks: number;
  rooms: number;
  reports: number;
  signIns: number;
  accountsKept: number;
  /** Why it cannot be done now; null when it can. */
  refused: string | null;
}

export type PurgeScope =
  | { scope: "player"; userId: string }
  | { scope: "before"; before: string }
  | { scope: "everything" };

export const fetchAdminBelt = (fetchFn: typeof fetch = fetch) =>
  adminRead("/api/admin/belt", (b) => b as unknown as AdminBelt, fetchFn);

/** Reset the Belt: nobody holds it; the next game's winner takes it. */
export const resetBelt = (confirm: string, fetchFn: typeof fetch = fetch) =>
  adminAct(
    "/api/admin/belt/reset",
    "POST",
    { scope: "belt", confirm },
    (b) => b as unknown as AdminBelt,
    fetchFn,
  );

/** The server leaves out what is zero or empty: fill it in. */
const countsOf = (v: Partial<PurgeCounts>): PurgeCounts => ({
  games: v.games ?? 0,
  against: v.against ?? {},
  decks: v.decks ?? 0,
  rooms: v.rooms ?? 0,
  reports: v.reports ?? 0,
  signIns: v.signIns ?? 0,
  accountsKept: v.accountsKept ?? 0,
  refused: v.refused ?? null,
});

export const previewPurge = (scope: PurgeScope, fetchFn: typeof fetch = fetch) =>
  adminAct("/api/admin/purge/preview", "POST", scope, countsOf, fetchFn);

export const purge = (scope: PurgeScope, confirm: string, fetchFn: typeof fetch = fetch) =>
  adminAct("/api/admin/purge", "POST", { ...scope, confirm }, countsOf, fetchFn);

/** "Nov 1" from "2026-11-01" (spec 0232: the game's one date style, month first). */
export const dayText = (date: string) => gameDate(`${date}T12:00:00Z`, { utc: true });

/** Spec 0048 — what a purge will delete, in one sentence. */
export function purgeText(scope: PurgeScope, counts: PurgeCounts, who = "This player"): string {
  switch (scope.scope) {
    case "player": {
      if (counts.games === 0) return `${who} has no finished games to delete.`;
      const against = andList(
        Object.entries(counts.against).map(
          ([name, games], i) =>
            `${games} ${i === 0 ? (games === 1 ? "was" : "were") + " " : ""}against ${name}`,
        ),
      );
      return `Delete ${counted(counts.games, "game")} (${who} played them all${against ? `; ${against}` : ""}) and their recordings.`;
    }
    case "before":
      return counts.games === 0
        ? `No finished games ended before ${dayText(scope.before)}.`
        : `Delete ${counted(counts.games, "game")} that ended before ${dayText(scope.before)} and their recordings.`;
    default:
      return (
        `Delete ${counted(counts.games, "game")} and their recordings, ${counted(counts.decks, "deck")} and their ` +
        `pictures, ${counted(counts.rooms, "room")}, ${counted(counts.reports, "report")}, ` +
        `${counted(counts.signIns, "sign-in")}, and every chat message. ${counted(counts.accountsKept, "account")} ${counts.accountsKept === 1 ? "stays" : "stay"}.`
      );
  }
}
