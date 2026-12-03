# 0134 — The Hall of Champions: Belt and podium, a leaderboard that's never empty, record cards

**Status:** **Approved by the owner 2026-12-03 (by prompt)**: canvas
`local/canvases/redesign-1203-2-hall.html` (the page picture, pins 1-5). Built on spec 0132's
style, and bound by its **Phase 11 limits** section. The badge wall (pin 6) and the new
badges and records are specs 0135 and 0136.

**Owner decisions** (2026-12-03, by prompt):

1. The brief, verbatim: "I want this page to be fun … overall i want a deep dive on the ui layout
   for improvements."
2. **"Only played-out games"** (question D): a game ended by a concession still counts for rating,
   wins and the leaderboard, but **not** for records or badges. This changes spec 0018's records
   and the Speed Demon badge, and settles review item B2.
3. **"Yes, as shown"** for the layout.

## What the player sees

Pat opens the Hall halfway through December:

- The **Belt** in a gold hero panel: Pat's face and name in the card-title font, "Held 9 days ·
  defended 4 times", and the defend-by date in gold.
- Beside it, a **podium**: First in the middle and tallest, Second and Third either side, Last at the end.
- Below it, the **leaderboard**. Players still playing their way in have full rows, with a progress
  bar ("3 of 5"), their record, their form and their last result. So even on day one the board
  isn't one line in an empty panel (review #9).
- On the right, the **records**, each as a card: what it is, the value in big numbers, the holder
  and the date.

RudeLeft concedes to Pat on turn 1. Pat gains rating and the win, but Fastest win and Speed Demon
don't move.

## Scope

In:

1. **Title row**: "Hall of Champions", the season line, and your place and badge count on the right.
2. **Belt hero panel** and **season podium**, using today's trophy and Belt pictures.
3. **Leaderboard**:
   - today's columns, plus a badge column;
   - qualifying players as full rows (progress bar, won · lost, last five, last result);
   - "How rating works" as a quiet button opening today's help text.
4. **Records as cards** in today's tabs (Records, Rivalries, Latest, Past seasons). Today's four
   records keep their place, and the new ones (0135, 0136) join as cards. "Show all N records" shows
   the rest.
5. **Concessions don't count for records or badges**:
   - `Highlights.kt` records and badges skip a game whose summary has "(seat S conceded)";
   - rating, wins, form, streaks for the leaderboard, the Belt and the Latest list still count it;
   - On Fire's run is a badge, so a concession win no longer extends it, and a concession loss still ends it.

Out (and why): the badge wall and new badges and records (0135, 0136); the width cap (not picked).

## Phase 11 limits (from 0132), and what this spec adds

- The Hall is still **one read** (`/api/hall`, prefetched, kept for the tab).
- **No new pictures.** The qualifying rows and record cards reuse faces already named in the
  Hall's `avatars` map, and the server names no new players for them.
- Hall view time at 0, 500, 2,000 and 10,000 games (`HallMeasure.kt`) stays within 10% of today's.
  The concession check reads the already-parsed `HallGame.result`.

## Rules and boundaries

Spec 0018 (the Hall) is amended by owner decision 2 above. The spec text stays as approved, and
this spec is the record of the change.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0134-A | A turn-1 concession win changes rating and wins, but not Fastest win, Speed Demon or On Fire | server unit |
| F-0134-B | With nobody ranked, qualifying players show as full rows with progress, record and last result | browser |
| F-0134-C | Podium order (First centred and tallest) and Belt panel, matching canvas 2 | screenshots |
| F-0134-D | `/api/hall` is read once per load, and the faces fetched are the same set as before | network log |
| F-0134-E | `HallMeasure` at 10,000 games is within 10% of today's | measure output |
| F-0134-F | Loading compare against the baseline (Hall usable time and avatar timings) | `ci/measure.mjs compare` |

## Amendments

None.
