# 0299 — The Hall of Champions: faults, five choices and a tidy-up

**Status:** Built, released in 1.139.0 (2026-12-27). Approved by the owner 2026-12-26, by prompt, Canvas 95, every question as recommended (Decision 176). Phase 15's pilot.

**Rules:** Presentation only -- standings, badges and the Belt; no Magic rule changes.

The findings, with file and line, are in the owner's private audit notes. This page says what is built.

## Part A — the server

1. **An overdue holder's own game counts first.** When nobody could take the Belt on the date it fell due and the holder
   then plays, that game is a defense (they win) or a taking (they lose). Never a hand-over first.
2. **A quiet Belt (Q3 A).** A Belt that falls due passes to the best rated other player who finished a game in the 3 days
   before that moment. If nobody did, the holder keeps it, still due, until others finish a game: then it passes to the best
   rated of those active in the last 3 days. One game this season is enough to receive it, as now. This applies from
   2026-12-28T07:00:00Z on, or later if the release is later; hand-overs before it stay as they were made.
3. **Finished seasons are kept for good (Q2 A).** A finished season's places and badges, and past Belt hand-overs, count
   every account, disabled or not. Current boards, the badge wall and rivalries leave disabled accounts out, as now.
4. **A disabled account on show** (Belt holder, Latest, a record's opponent, a past season's place): it is sent, and the
   page says "a former player".
5. **Ties:** the date a player "got there first" moves only when their rating changes. A draw moves nothing.
6. **Giant Slayer's leader** is the leader the board shows (disabled accounts left out).
7. **Badges keep their deck (Q4 A).** Migration V063: each player of a finished game keeps the deck's id and colors as
   played, without a link that a deleted deck empties. Deck counts and color badges read them. Games already
   played keep their deck's id where the deck still exists; their colors were never saved, so those follow the deck, as today. Generous stays a rule of its own (a share taken back takes it), read at once.
8. **Refreshing.** The kept Hall is dropped right after a result is saved, before anybody is told; after a share is taken
   back; and when an account is switched by `arena-admin` (noticed within a minute). One timer re-sends STANDINGS when a
   season ends or the Belt falls due. A name or picture change no longer reads every game again. One load at a time.
9. **The holder on the badge wall** carries On Fire's run. `BadgeView.tier`, a place's `wins` and `games`, `gamesTier`,
   `LEVEL_TIERS` and `Highlights.badges` go.
10. **Admin's match list** reads the winning card's name with the Hall's own rule ("Thassa's Oracle").
11. Past seasons come from the replay, not a second count. Latest is sorted by time, not by text.
12. **The install guide** says what `TZ` decides and why not to change it later.

## Part B — the page

1. **Files:** `frontend/src/hall/` holds the page in parts (reading and layout, Belt and podium, leaderboard, rating help,
   records box, badge wall, names); `hall.ts` splits into the answer, the Belt's words, the records' words and a player's
   season facts. The Hall's styles move out of `shell/app.css` to a sheet that loads with the Hall; the badge chips the
   Account page shares go with `hallChips.tsx`.
2. **Redraws:** a chat line, a presence change or the clock redraws only what shows it.
3. **One name for a player who has gone:** "a former player" ("A former player" at a start). Blank until the list is in.
4. **Account's "Your Season"** reads the Hall again after a game, and shows the right level and run.
5. **The Lobby** says nothing of the Belt or results until the answer is in.
6. **The leaderboard shows five players (Q5 A)**, headings and empty lines not counted.
7. **Words and numbers:** thousands separators and right plurals in records; 99% and 1% unless it is exactly all or none;
   the true minus; "Level with 1st"; "Held for less than a day"; no holder said once, with "Belt"; past seasons with
   their years ("December 2026 and January 2027").
8. One copy of each badge's words, of "5 games", and of the panel and label looks. Unused classes and code go.

## Part C — the guide

`docs/architecture/HALL_OF_CHAMPIONS.md`: the Hall's current rules in one page. The old specs stay until Phase 15's Epic 8.

## What proves it

| # | Check |
|---|---|
| F-0299-A | Belt: overdue holder wins, loses, or is not in the game; two quiet weeks; history before the date unchanged |
| F-0299-B | A finished season with its champion disabled: places, badges and Belt history the same before and after |
| F-0299-C | A draw does not lose a tie; Giant Slayer with a disabled leader |
| F-0299-D | Earn Loyal, Deck Master, Mono Mage; rename, update, delete the deck: still held |
| F-0299-E | A failing announcement at a game's end: the game is in the next read |
| F-0299-F | A lobby open across a season's end and the Belt's date is told |
| F-0299-G | The page: one name, five players, the words and numbers above |
| F-0299-H | One chat line: components redrawn before and after, measured |
| F-0299-I | The page looks the same before and after, but for the items above |
