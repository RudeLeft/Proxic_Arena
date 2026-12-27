// One player's own season: the Hall's title row and Account's "Your Season".

import { RANKED_GAMES, type Hall, type HallRowBadge } from "../hall";
import { gamesLevel } from "../hallBadges";
import { countWords } from "../base/words";
import { ratingText } from "./recordWords";

export type SeasonFacts =
  | {
      kind: "ranked";
      place: number;
      /** How many are ranked. */
      of: number;
      rating: number;
      /** The points to the place above; null at the top. */
      behind: { points: number; place: number } | null;
      held: HallRowBadge[];
    }
  | { kind: "qualifying"; games: number; held: HallRowBadge[] };

/**
 * [me]'s place, rating and badges on the board; or, still playing their way in,
 * the games played and the wall's badges they hold, as a row would say them.
 */
export function seasonFacts(
  hall: Pick<Hall, "board" | "qualifying" | "badges">,
  me: string | null,
): SeasonFacts | null {
  if (!me) return null;
  const index = hall.board.findIndex((r) => r.userId === me);
  const row = hall.board[index];
  if (row) {
    const above = hall.board[index - 1];
    return {
      kind: "ranked",
      place: row.rank,
      of: hall.board.length,
      rating: row.rating,
      behind: above ? { points: above.rating - row.rating, place: above.rank } : null,
      held: row.badges,
    };
  }
  const held = hall.badges.flatMap(({ key, holders }) => {
    const mine = holders.find((h) => h.userId === me);
    return mine ? [{ key, label: gamesLevel(mine)?.name, run: mine.run }] : [];
  });
  const games = hall.qualifying.find((r) => r.userId === me)?.games ?? 0;
  return { kind: "qualifying", games, held };
}

/** "#1 · 1,086" and "3 badges" on the title row, or how close you are. */
export function standingText(
  hall: Pick<Hall, "board" | "qualifying">,
  me: string | null,
): { main: string; sub: string } | null {
  if (!me) return null;
  const row = hall.board.find((r) => r.userId === me);
  if (row) {
    return {
      main: `#${row.rank} · ${ratingText(row.rating)}`,
      sub: countWords(row.badges.length, "badge"),
    };
  }
  const q = hall.qualifying.find((r) => r.userId === me);
  if (q) return { main: "Playing your way in", sub: `${q.games} of ${RANKED_GAMES} games` };
  return { main: "Not ranked yet", sub: `${RANKED_GAMES} games to be ranked` };
}
