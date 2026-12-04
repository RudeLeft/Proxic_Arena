# 0142 — The Belt's clock is three days, and a season is two months

**Status:** **Approved by the owner 2026-12-03 (by prompt)**: canvas `local/canvases/redesign-1203-7-hall2.html`,
items 5 and 6. The analysis is there: the Belt's rules are read from `hall/Belt.kt`. The season
simulation is a scratch script (six players of known strength, 4,000 seasons per rule); its results are
in the canvas and below. Bound by spec 0132's **Phase 11 limits**.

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
it. The Hall's Belt panel and the lobby's reminder say "Defend by Thu, Dec 11", and the rule line reads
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

None.
