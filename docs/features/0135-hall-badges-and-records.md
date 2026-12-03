# 0135 — The Hall's badge wall, 15 new badges and 7 new records from the games already saved

**Status:** **Approved by the owner 2026-12-03 (by prompt)**: canvas
`local/canvases/redesign-1203-2-hall.html` (pin 6 and the two lists marked "Today" and
"Have the data"). Built on specs 0132 and 0134, and bound by 0132's **Phase 11 limits** section.
The badges and records marked "New recording" are spec 0136.

**Owner decisions** (2026-12-03, by prompt):

1. The brief, verbatim: "I know we have some badges players can get kind of like achievements we
   need more of these. I want you to list all of the ones that currently exist and come up with
   some other ones. for records we should have some more like most damage done to an opponent,
   highest health count, etc."
2. **"All of them"** (question C): every badge and record on canvas 2's lists.
3. **"Drawn medallions"** (question E): each badge is a symbol in a ring drawn in the page:
   bronze for Common, silver for Rare, violet for Epic, glowing gold for Legendary. The tier is
   also written in words, never colour alone. No picture files.
4. Concessions don't count for records or badges (spec 0134, decision 2).

## What the player sees

Pat opens the Hall and scrolls to **Badges**: "You have 7 of 30". Each badge is a medallion with
its name in the card-title font, one line on how to earn it, its tier in words, and the faces of
who has it.

Badges Pat hasn't earned are greyed. Where a badge counts towards something, it shows how far he
is ("31 / 100" for Centurion). Hovering a face says when that player earned it. Filters show
**Everyone's**, **Mine** and **Still to earn**.

On the leaderboard, each row shows that player's best three badges as small medallions, then "+N".

## Scope

In:

1. **The badge wall** (canvas pin 6). The order is: earned first (newest first), then closest to
   earned, then the rest.
2. **Today's six badges, unchanged except for concessions:**

   | Badge | Tier |
   |---|---|
   | Belt Holder | Legendary |
   | On Fire | Epic |
   | Giant Slayer | Rare |
   | Speed Demon | Rare |
   | Never Conceded | Rare |
   | Deck Master | Epic |

   Belt Holder and On Fire stay "right now" badges. The others keep today's rules.
3. **15 new badges**, worked out from what every finished game already saves (who played, who won,
   the turn, the decks, the start and end times, a concession, an alternate win's card):

   | Badge | Earned by | Tier |
   |---|---|---|
   | First Blood | winning your first game | Common |
   | Regular → Veteran → Centurion | playing 10 / 25 / 100 games (one badge that levels up, with a progress count) | Common → Rare → Epic |
   | Usurper | taking the Belt from its holder | Rare |
   | Iron Wall | defending the Belt 3 times in one reign | Epic |
   | Season Champion | finishing a season first | Legendary |
   | Podium | finishing a season in the top three | Rare |
   | Wooden Spoon | finishing a season last (only when a season has a "Last" place, 4+ ranked) | Common |
   | Marathon | winning a game that reached turn 20 | Rare |
   | Upset | beating a player rated 100+ above you at the time | Rare |
   | Nemesis | beating the same player 5 times in a row | Epic |
   | Loyal | winning 10 games with the same deck | Rare |
   | Alternate Ending | winning through a card's own "you win the game" (the card name already in the summary) | Epic |
   | Night Owl | finishing a game between 00:00 and 04:59, server time (the zone seasons use) | Common |
   | Iron Man | finishing 5 games in one day, server time | Common |
   | Peacemaker | drawing a game | Rare |

   Season badges count finished seasons only. New badges, once earned, are kept for ever.
   Belt Holder and On Fire stay "right now". The others keep today's rules.
4. **7 new records** (as cards, spec 0134), all time:

   | Record | What it shows |
   |---|---|
   | Most games played | games finished |
   | Most wins in a season | the best single month |
   | Highest rating ever | the peak, and when |
   | Biggest upset | the largest rating gap a lower-rated player overcame |
   | Longest Belt reign | the most days held |
   | Most Belt defences | the most wins while holding the Belt, in one reign |
   | Longest game (time) | from start to end; a game with no start time is skipped |

   A tie goes to whoever set it first.
5. **Leaderboard badge column**: the best three by tier, then "+N".

Out: the "New recording" ones (0136); painted badge art (owner decision 3).

## Phase 11 limits (from 0132), and what this spec adds

- **One pass.** Every new badge and record is worked out in the same walk over the games that
  `Hall`, `Belt` and `Seasons` already make, with per-player running counts. Never one filter over
  all games per player (that is today's cost in `Highlights.badges`, the explore report of
  2026-12-03, and it is removed, not copied).
- `HallMeasure` at 0, 500, 2,000 and 10,000 games: the view time stays within 10% of today's. If it
  doesn't, the badge part is kept with the Hall's cached generation (`HallCache`), worked out once
  per game end rather than per request.
- `/api/hall` stays one read. Its size grows by the badge list (a key and earn date per player
  per badge). It is measured at 10,000 games and written in the spec's As built.
- Medallions are inline SVG symbols defined once in the page. No picture requests.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0135-A | Each of the 15 new badges and 7 records: a server unit test with a game list that just earns it, and one that just misses it | unit |
| F-0135-B | Concession games never earn a badge or set a record | unit |
| F-0135-C | The wall's order, filters, progress counts and earn dates on hover | browser |
| F-0135-D | `HallMeasure` within 10% of today's at 10,000 games, and `/api/hall`'s size there recorded | measure |
| F-0135-E | No picture requests from the medallions, and avatar timings inside the baseline's band | network log, `ci/measure.mjs compare` |
| F-0135-F | Screenshots of the wall and the leaderboard beside canvas 2 | owner |

## Amendments

None.
