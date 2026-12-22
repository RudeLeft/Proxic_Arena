# 0142 — The Belt's clock is three days, and a season is two months

**Status:** **Approved by the owner 2026-12-03 (by prompt)**: canvas `local/canvases/redesign-1203-7-hall2.html`,
items 5 and 6. The analysis is there: the Belt's rules are read from `hall/Belt.kt`. The season
simulation is a scratch script (six players of known strength, 4,000 seasons per rule); its results are
in the canvas and below. Bound by spec 0132's **Phase 11 limits**. *(2026-12-22, a documentation check: released in 1.82.0.)*

**Owner decisions** (2026-12-03, by prompt):

1. The brief: "if someone wins it and logs off for multiple days no on can get it until they come back
   online" → **"5A Defend every 3 days"**. This amends spec 0048's seven days (which amended spec 0018's
   fourteen).
2. "an analysis on how long a season should be and how the seasons work As well as the points given
   when people beat each other" → **"Two months"**. Points (Elo, K = 32, start 1000, five games to be
   ranked) are unchanged.

## What the player sees

**The Belt.** Pat takes the Belt on Monday night and leaves on a trip. On Thursday night, three days
without a finished game, the Belt passes to Ash, the season's leader. Cole beats Ash on Friday and takes
it. The Hall's Belt panel and the lobby's reminder say "Defend by Thu, Dec 11" *(2026-12-06, a documentation check: 11 December 2026 is a Friday, so `hall.ts` `shortDate` writes "Fri, Dec 11" for that date; a Thursday that week is "Thu, Dec 10".)*, and the rule line reads
"Finish a game every three days, or the Belt passes to the top-rated active player."

**Seasons.** The season running now (December) continues to the end of January. From then on, each
season is two calendar months: Feb-Mar, Apr-May, Jun-Jul, Aug-Sep, Oct-Nov, Dec-Jan. Trophies are handed
out when a season ends, and everyone starts again at 1000. The Hall says "December and January
standings" and "Trophies are handed out in 58 days…". Past seasons already played (one month each) stay
as they were.

## Why (the analysis)

- **The Belt:** today a holder must finish any game every 7 days. While they are away, nobody can take
  the Belt, because the only way to take it is to beat them. Three days keeps the same rule with a
  shorter clock, and the lobby already reminds the holder before it falls due.
- **Seasons:** with six players of known strength, the simulation counted how often the truly best
  player won the trophy:

  | Games a week per player | One month | Two months | Three months |
  |---|---|---|---|
  | 2 | 46% | 57% | 61% |
  | 4 | 56% | 64% | 69% |
  | 8 | 64% | 70% | 70% |

  - Two months removes most of the luck if players play 2-4 games a week. Three months adds little.
  - A lower K (16) or ranking only at 10 games barely changes the result.
  - "Most wins" instead of rating would reward volume: an average player playing four times as often
    wins 89% of the time.
  - Elo's points are sound and stay: 16 between equals; +20 / +24 for beating someone 100 / 200 above
    you; +12 / +8 for 100 / 200 below.

## Scope

In:

1. **Belt:** `Belt.IDLE` 7 days → 3 days. Every word that says seven days changes too: the Hall's rule
   line, the "Defend by" countdown, the lobby reminder's timing, help texts, and Admin's Belt and
   records section. The lobby reminder ("two days before it's due") becomes one day before.
2. **Seasons of two months:** `Seasons` maps a month to its season. Each season is two calendar
   months, pairing Dec-Jan, Feb-Mar, … Oct-Nov.
   - Months before the change (through November 2026) stay one-month seasons with their numbers and
     trophies, so Past seasons and earned badges are unchanged.
   - The first two-month season is December 2026 + January 2027.

   Season numbering, "ends at", the countdown, the standings' title ("December and January
   standings"), Past seasons (a two-month season shows both months), and every season-based badge or
   record (Speed Demon "this season", Giant Slayer, Podium, Season Champion, Perfect Season, Clean
   Sweep, Dynasty, Wooden Spoon, Most wins in a season) follow the new seasons. The lobby's STANDINGS
   and Account's Your season follow too.
3. **The rule texts and help** ("How rating works", the Belt panel) say the new numbers.

Out: the points (Elo) themselves; Belt challenges (5B); "up for grabs" (5C).

## Rules and boundaries

- Specs 0018 and 0048 are amended by these decisions. Their texts stay as approved, and this spec is
  the record.
- No migration: seasons and the Belt are worked out from the saved games, as today.

## Phase 11 limits

- No new read. The Hall's kept walk (spec 0136) is redone per game end as today. It must also be redone
  when a two-month season ends (the existing "season ends" check).
- `HallMeasure` per-request time within 10% of today's.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0142-A | A holder idle three days hands the Belt to the season leader; at two days and 23 hours they still hold it; "Defend by" is three days after their last game | unit |
| F-0142-B | Every player-facing "seven days" about the Belt now says three (wording scan) | unit |
| F-0142-C | November 2026 stays a one-month season; Dec 2026 + Jan 2027 is one season; Feb-Mar 2027 the next; season numbers and trophies are right across the change | unit |
| F-0142-D | Season-based badges and records use the new seasons (e.g. Podium earned at the end of Jan 2027, not Dec 2026) | unit |
| F-0142-E | The Hall, lobby and Account show the new countdown and titles | browser |
| F-0142-F | HallMeasure inside the band | measure |

## Amendments

### Amendment 1 (owner, 2026-12-03, by prompt: "Keep history, 3 days from now on")

The Belt is worked out again from the saved games each time, so a plain 7 → 3 would have rewritten its
history since 27 October: a holder who went four to six days without a game in November would now lose the
Belt back then, and its holders, reigns, defences and records would change. The owner chose to keep the
history:

- The three days count from **4 December 2026, 00:00 UTC** (`Belt.THREE_DAYS_FROM`). A holder last active
  (taking the Belt, or their last finished game) from then on must finish a game within three days.
- A holder last active before then had seven days, as before, but never later than three days after the
  switch (7 December, 00:00 UTC).
- Example: RudeLeft took the Belt on 10 November and played nothing for five days. Under the seven-day rule
  he kept it, and he still does: November's history is as it was. Pat, last active on 2 December, must
  play by 7 December (the earlier of 9 December and 7 December); last active on 5 December, by the 8th.

The player-facing words are unchanged: "Finish a game every three days, or the Belt passes to the top-rated
active player."

## As built (2026-12-03, branch p0142)

Built on branch `p0142` from `ca9f6217` (0140 and 0141 built). "RUN" = run here on this tree; "SOURCE" = read
from the code; "INFERENCE" = not proven (EVID-001). Evidence pictures, logs and numbers are in the owner's
git-ignored `local/notes/p0142/`.

### Server (SOURCE, RUN)

- **The Belt:** `hall/Belt.kt` `IDLE` = 3 days, `IDLE_BEFORE` = 7 days, `THREE_DAYS_FROM` = 2026-12-04T00:00Z
  (Amendment 1), and one `Belt.dueAt(active)` used by both the idle hand-over and `defendBy`: from the switch,
  `active` + 3 days; before it, the earlier of `active` + 7 days and the switch + 3 days (`active` = the later
  of taking it and the holder's last finished game). So everything that fell due before the switch falls due
  as it did, and nobody keeps it more than three days past the switch. The Hall's `belt.idleDays` says 3, and
  every Belt word on the pages is built from it. (The first build replayed three days over the whole history;
  Amendment 1 replaced that before release.)
- **Seasons:** `hall/Seasons.kt` names each season by its first month (a `YearMonth`). `Seasons.TWO_MONTHS_FROM`
  = 2026-12 (the change-over, cited to this spec): every month before it is its own season as before; from it
  `startOf(month)` pairs Dec-Jan, Feb-Mar, Apr-May, Jun-Jul, Aug-Sep, Oct-Nov. `seasonOf(at)` (was `monthOf`),
  `pastSeasons`, `endsAt` (the first moment after the season's last month, in the server's zone), `number`
  (counted one per month before the change and one per two months from it, so numbering runs on: October 1,
  November 2, December-January 3, February-March 4 when October 2026 was the first), `gamesIn` (now by the
  season's first and last instants, one comparison per game), `lastMonth`, `label` ("2026-11" or
  "2026-12/2027-01").
- Everything season-based follows from those, unchanged otherwise: `Hall.places` (the lobby's STANDINGS rings
  and Around the Arena), the Hall's board, the day-ago table, `steadyUntil`, `HallWalk` (one table per season;
  Speed Demon and Giant Slayer "this season"; the finished seasons' Season Champion, Podium, Wooden Spoon,
  Perfect Season, Clean Sweep, Dynasty, earned at the season's `endsAt`; "Most wins in a season" counted over
  both months, its detail the season's label), and `HallKept`, whose `until` already used `seasons.endsAt`,
  so the kept walk is redone at the end of a two-month season (and not at the end of December).
- `SeasonView.lastMonth` (new, left out for a one-month season): "2027-01" for December-January.

### Pages (SOURCE, RUN)

- `hall.ts`: `BELT_DAYS` 3, `REMIND_MS` one day (the lobby's "Defend your belt by …" now shows one day or less
  before the date; it was two), `seasonName` ("November", "December and January"), `seasonWords` for Most wins
  in a season ("December 2026 and January 2027").
- `HallPage.tsx`: the standings' title "December and January standings"; *(2026-12-06, a documentation check: "Season N Standings" since specs 0149 and 0151, 34cd6126 and 5fa363e6, `HallPage.tsx` `Podium`.)* the countdown under the podium reads
  the season's own `endsAt` (as before, now 58 days on 3 December); Past seasons' cards name both months of a
  two-month season; the badge wall's "This season ends Feb 1" (it worked the date out from the month, so it
  would have said Jan 1); the Belt's rule line "Beat the holder to take the Belt. Finish a game every three
  days, or the Belt passes to the top-rated active player." (was "If the holder doesn't finish a game for seven
  days, it passes to the top-rated active player."); "How rating works" now starts "A season is two months, and
  everyone starts it at 1000." The Latest line "X hadn't played for three days" and the Admin Belt line follow
  `idleDays` / `defendBy`. Elo, K = 32, start 1000 and five games to be ranked are unchanged.
- The standings' title fits: at 1920x1080 it is 308 px wide in a 1,210 px panel head (RUN, Edge,
  `local/notes/p0142/facts.json`), so Linux Chromium's wider fallback font has room.

### Tests (RUN)

- F-0142-A, C, D and the kept walk: `server/.../hall/HallSeasons0142Test.kt` (8 tests): idle at three days
  hands the Belt to the season leader, at two days 23 hours it does not, defend-by = last game + 3 days, a game
  in time moves it on; the month → season table across the change (Oct, Nov one month; Dec+Jan; Feb+Mar; …
  Dec 2027+Jan 2028) and each `endsAt`; numbers and trophies across the change (Oct 1, Nov 2, Dec-Jan 3 with 13
  games over both months and Ash first, Feb-Mar 4); a November view as before; Podium / Season Champion /
  Perfect Season / Wooden Spoon earned at 2027-02-01 and none at 2027-01-01; Most wins in a season counts both
  months ("2026-12/2027-01"); a December turn-four win is Speed Demon in January; `HallKept.holds` ends
  2027-02-01. Bites (TEST-004): with the change-over moved to 2099 and `IDLE` back to 7 days, 7 of the 8 fail
  (the November one is meant to pass on both); with `HallKept` given a one-month end, the kept-walk test fails.
- Amendment 1, in the same file (4 tests): `dueAt` before, across and after the switch (1 Nov → 8 Nov; 29 Nov
  10:00 → 6 Dec 10:00; 2 Dec → 7 Dec; 5 Dec → 8 Dec); RudeLeft idle five days in November keeps the Belt; a
  holder last active on 2 December holds it until 7 December 00:00 and loses it after; a 20 October - 3
  December history with holders idle four to six days gives the same holder, events, reigns (defences,
  Usurper, Iron Wall) and defences as the seven-day rule (a `Belt` given `it + 7 days`), while a pure three-day
  replay of it differs, and the Hall's Longest Belt reign and Most Belt defences come from those reigns.
  Bites: with the `min()` dropped 2 tests fail (the two 2 December ones); with three days applied before the
  switch 7 fail (the four Amendment 1 tests, and the untouched pre-switch `HallTest` seven-day test,
  `HallCacheTest`'s Belt falling due and `HallBadgesTest`'s Longest Belt reign).
- Updated for the new numbers (none deleted): `HallTest` (`idleDays` 3; its seven-day test is as it was, a
  pre-switch history), `HallKeptTest` (the next season starts in February). `HallCacheTest` and
  `HallBadgesTest` are back as they were at `ca9f6217` (their histories are before the switch).
- F-0142-B: `frontend/src/belt0142.test.ts` scans the page code and the server's Hall code for "seven days" /
  "7 days" / "7-day" / `ofDays(7)` about the Belt (none), and pins 3 days, the one-day reminder and "hadn't
  played for three days". F-0142-E (unit half): `hall0134.test.tsx` "spec 0142" block (the two-month title,
  "Trophies are handed out in 47 days" from 15 December, the rule line, "This season ends Feb 1", the help, Past
  seasons with both months, Most wins in a season). `hall.test.ts` reminds one day before, not two. Bites: the
  title and wall date put back to one month fail the first; `REMIND_MS` back to two days fails `hall.test.ts`.
- E2E on stack B (Edge, `local/notes/p0142/e2e-run-1.txt`): `belt-records.spec.ts` (updated: two days left of
  three, the bar about 0.68, the reminder at half a day and not at a day and a half, Admin's "two days left"),
  `lobby.spec.ts`, `account.spec.ts`, `pages0140.spec.ts`, `match-concede.spec.ts`: 29 passed.
- F-0142-E (browser, RUN): stack B seeded with marked games (`seed-0142`: October and November round robins,
  a December round robin, and Pat beating everyone just now), screenshots at 1920x1080, then the seed deleted
  and the server restarted: `1-hall-1920x1080.png` (the Belt panel with the rule and "Defend by Sun, Dec 6 · two
  days left", "December and January standings", "Trophies are handed out in 58 days"), `2-past-seasons.png`
  (November and October, one month each), `1d-how-rating-works-1920x1080.png`, `3-lobby-1920x1080.png` /
  `3b-around-the-arena.png` (Belt holder, "defend by Sun, Dec 6"), `4-account-1920x1080.png` /
  `4b-your-season.png` (#1, 1,158, the December season). A finished two-month season in Past seasons cannot be
  shown on a live server before February 2027: unit tests only.

### Phase 11 limits (RUN)

- No new read; no migration. **HallMeasure**, interleaved before (HEAD's Hall code) / after, three pairs,
  `-PmeasureHall=2000,10000`, `local/notes/p0142/hallmeasure-interleaved-2.txt`. At 10,000 games, ms: `GET
  /api/hall` 4.97 / 5.44 / 5.13 before, 4.76 / 4.46 / 4.75 after; `view()` 0.97 / 1.25 / 1.13 before, 0.83 /
  0.79 / 0.81 after. At 2,000: `GET` 6.32 / 6.44 / 6.63 against 6.33 / 6.18 / 6.55. **Inside 10%.** A first
  run (`hallmeasure-interleaved.txt`), with `gamesIn` still finding each game's season by its month, had
  `view()` 10-15% slower (1.17 against 1.02 ms at 10,000): that is why `gamesIn` compares instants now.

### Not done, or open

- Amendment 1 keeps the history as the seven-day rule made it; the holder on the live server on release day is
  due by 7 December 00:00 UTC at the latest. The UTC switch is 5 p.m. on 3 December for a server on Mountain
  time (the moment is the same everywhere).
- "How rating works" says "A season is two months" although the seasons before December 2026 were one month.
