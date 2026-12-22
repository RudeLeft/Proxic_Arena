# 0134 — The Hall of Champions: Belt and podium, a leaderboard that's never empty, record cards

**Status:** **Approved by the owner 2026-12-03 (by prompt)**: canvas
`local/canvases/redesign-1203-2-hall.html` (the page picture, pins 1-5). Built on spec 0132's
style, and bound by its **Phase 11 limits** section. The badge wall (pin 6) and the new
badges and records are specs 0135 and 0136. *(2026-12-22, a documentation check: released in 1.81.0.)*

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

## As built (2026-12-03, branch p0134)

Built on branch `p0134` from `e81fdc49` (0132's shared style and 0133's Lobby). "RUN" = run here on this
tree; "SOURCE" = read from the code; "INFERENCE" = not proven (EVID-001). Evidence pictures and numbers are
in the owner's git-ignored `local/notes/p0134/`.

### What changed, by scope item

| Item | Where |
|---|---|
| 1 Title row | `HallPage.tsx`: `.pa-page-head` with "Hall of Champions" (`.pa-page-title`, now visible), the season line ("Season 2 · December · trophies are handed out in 28 days, then everyone starts again at 1000"; the countdown keeps its `.pa-hp-left b`, spec 0131), and on the right "You" with your place and rating ("#1 · 1,140") and today's badge count ("four badges"); a qualifying player reads "Playing your way in · three of five games", anyone else "Not ranked yet · five games to be ranked" (`hall.ts` `standingText`). *(2026-12-06, a documentation check: the season line was removed by spec 0140, 7dd6d673, its countdown now under the podium, `HallPage.tsx` `Podium` `hall-countdown`.)* |
| 2 Belt hero | `BeltPanel`: the gold hero panel (the Lobby's hero look), today's belt picture at 250 px, "The Champion's Belt" label, the holder's face (56 px) and name in the card-title face (32 px, `FitName`), "Held for nine days · defended **four times**", "Defend by **Mon, Dec 21** · six days left" with the date in gold (the `belt-defend` line, same words as before), spec 0048's bar kept, and the rule in the canvas's words: "Beat the holder to take the Belt. If the holder doesn't finish a game for seven days, it passes to the top-rated active player." *(2026-12-06, a documentation check: since spec 0142, 7b494b3e, the rule reads "Finish a game every three days, or the Belt passes to the top-rated active player.", `HallPage.tsx` `BeltPanel`.)* |
| 2 Podium | `Podium`: a panel titled "December standings", note "trophies on Jan 1" (from the season's month, so it is the 1st whatever the browser's zone), the places in the order Second, First, Third, Last, First in the middle, raised and tallest (trophy 150 px, Second and Third 120, Last 96; 116/92/76 on a screen under 1,000 px high), each with its label, face (40 px, with today's rank ring), name in the card-title face and rating. An empty place keeps its dimmed trophy and "Nobody yet". *(2026-12-06, a documentation check: the title is "Season N Standings" since specs 0149 and 0151, 34cd6126 and 5fa363e6; the "trophies on Jan 1" note was removed by spec 0140, 7dd6d673.)* |
| 3 Leaderboard | `Board`: panel head "Leaderboard", note "rating · five games to be ranked", This season / All time as the family's small buttons (second when chosen, quiet otherwise; still `aria-pressed`), and **How rating works** as a quiet button opening today's words (hover, focus or click, as before). Columns: # (read as "Rank"), Player, Rating, Won · Lost · Drawn, Win %, Last five, **Badges**, Favorite deck (in the card-title face). The badge column shows today's chips restyled as soft pills, the first two and "+N" with the rest in its tooltip (medallions are 0135's). Qualifying players are full rows under a "Playing their way in · five games to be ranked" group label: face and name, a progress bar with "three of five" (across Rating and Won · Lost · Drawn, as the canvas draws it), their won · lost · drawn under Win %, their last five, and "Last: beat Cole on turn nine · yesterday". With nobody ranked, "Nobody is ranked yet: …" is the table's first line and the qualifying rows follow. *(2026-12-06, a documentation check: the note "rating · five games to be ranked" was removed by spec 0140, 7dd6d673; the leaderboard was reshaped by spec 0149, 34cd6126.)* *(2026-12-06, a documentation check: since spec 0141, ca9f6217, the badge column shows every badge as small medallions, with no "+N"; the group label reads "Playing Their Way In" since spec 0151, 5fa363e6, `HallPage.tsx` `Board`.)* |
| 4 Records | `Records` / `RecordCard`: two columns of cards: the record's name as a label, the value big (Barlow 32 px: "Turn 4", "5"), the holder's face and name in the card-title face, a detail line ("Mono Red Burn · Nov 30", "Nov 16 to Dec 1", "beat Ash · Dec 1", "different decks") and a mark drawn in the page (bolt, flame, hourglass, cards: inline SVG, no file). Eight cards show, then "Show all N records" (none today: four records). The tabs (Records, Rivalries, Latest, Past seasons) are Barlow capitals with the gold underline; Rivalries, Latest, Past seasons and Your rival are unchanged lists. *(2026-12-06, a documentation check: since spec 0141, ca9f6217, every record is a card in a panel that scrolls, with no "Show all", and Rivalries, Latest and Past seasons are cards too (`HallPage.tsx` `Records`); the tab reads "Past Seasons" since spec 0151, 5fa363e6.)* |
| 5 Concessions | **Server**, `hall/Highlights.kt`: `HallGame.playedOut` (`HallGames.kt`: `concededSeat == null`, the already-parsed result). Records (Fastest win, Longest game, Longest win streak, Most decks won with) and badges (Speed Demon, Giant Slayer, Deck Master, On Fire) count only played-out games. The two runs (On Fire's current run and the Longest win streak) are worked out together in one pass (`runs`): a conceded **win** is passed over (it neither adds to the run nor ends it); a conceded **loss** ends it, as a loss. Giant Slayer: the rating table still plays every game, but only a played-out win over the leader counts. **Never Conceded** still reads every game: it is about the player's own concessions, so the other player conceding to them is still a game played (checked: it makes sense as is). Rating, wins, form, the boards, the Belt, Latest and the rivalries still count every game (`Hall.kt`, `RatingTable`, `Belt` untouched). *(2026-12-06, a documentation check: since spec 0135, fe342ea5, `Belt.kt` also keeps each reign's played-out defences (`Reign`) for badges and records; who holds the Belt still counts every game.)* *(2026-12-06, a documentation check: the runs moved into `hall/HallWalk.kt` `HallWalk` with spec 0135, fe342ea5; `Highlights.kt` has no `runs` now.)* |

**Server data for the page (one read, still).** `HallView.kt`: `QualifyingView` gains `losses`, `draws`, `form` and `last` (`LastGameView`: result, opponent, turn, at), worked out in `Hall.kt` `qualifyingRows` with one pass over the season's games, only when somebody is qualifying; `RecordView` gains `at` and `from`. The last opponent is sent only for an active account and is not added to `named()`: they played this season, so they are already on the board or qualifying, and `avatars` gains nobody (tested). `docs/architecture/LOBBY_PROTOCOL.md` says so. `frontend/src/hall.ts`: the new fields (optional, so an older answer still reads), `recordDetail`, `recordValue`, `lastGameText`, `standingText`, `dayText`.

**CSS.** `shell/app.css`, the Hall section rewritten on 0132's pieces (`.pa-page-head`, `.pa-panel-head` + `.pa-panel-title`, `.pa-panel-note`, `.pa-panel-actions`, `.pa-btn` family, `.pa-group`, `.pa-name`); the old Hall rules in the spec 0019 section went with it (the help mark, the place fades, the hidden "+N"). Every size is on the 0017 scale; Barlow is drawn at 700 only (the weight `index.html` preloads), so the Hall fetches no other font file. Still one screen on a desktop (owner H6): rows title / hero / lower, and the table and tab body scroll inside their panels.

### Departures from canvas 2

- Faces are the app's two sizes (F-0020-A): 40 px on the podium, rows and record cards (canvas 26-32), 56 px for the Belt holder.
- Card-title sizes snap to the scale: holder 32 px (canvas 30), First's name 24 (22), others 18 (17), deck and record names 16 (15).
- "Won · Lost · Drawn" stays (today's column; the canvas shows "Won · Lost"); "Favorite deck" stays American (W2 wording rule).
- No Belt mark beside the holder's name in the table (it would be a picture the Hall does not load today); the "Belt Holder" chip says it.
- "Defend by" (today's words, which e2e and the lobby share), not "Must defend by"; spec 0048's thin countdown bar is kept under it.
- "Held for nine days" in words (PLAYER_WORDS), not "Held 9 days"; "three of five" in words, not "3 of 5"; the qualifying row's rank cell is empty, not an en dash (no dashes in our sentences).
- The badge chips are today's word chips restyled (medallions are 0135).
- No width cap (spec Out): at 2,560 the page spans the screen, as the Hall did before (`main.pa-main` already overrode the old 1,500 px cap).

### Phase 11 limits (RUN, this tree)

- **One read (F-0134-D).** Unit: `hall0134.test.tsx` (one `/api/hall` per load) beside `fetchOnce.test.tsx`
  (unchanged, passes); browser on stack B: `hallReads: 1` per load at both sizes (`*-facts-*.json`); the
  loading measure's Hall `apiCalls` 2 / 1 / 1 as before.
- **No new pictures (F-0134-D).** The Hall fetches the same pictures as before: avatar fetches 1 (before 1)
  on every Hall visit in the measure, 0 swaps; faces drawn 3 (before 7: today's records came from concession
  games on stack B, which no longer count, so their faces are not drawn). Server: the qualifying rows'
  opponents add nobody to `named()` (`HallConcessionTest` F-0134-B: `named()` identical with and without the
  new fields). Record marks are inline SVG.
- **HallMeasure (F-0134-E)**, `-PmeasureHall=0,500,2000,10000`, two runs each, `local/notes/p0134/hallmeasure-*.txt`.
  At 10,000 games: `view()` 19.78 / 19.94 ms before, 19.23 / 18.78 after (−4%); `GET /api/hall` 20.33 / 22.13
  before, 20.83 / 20.68 after; `standings()` 34.58 / 36.50 before, 34.54 / 34.09 after. Inside ±10% at every
  size. The concession check reads the parsed `concededSeat`; On Fire's and the streak record's runs now share
  one pass (two before). (The measure's eight players are all ranked, so the qualifying rows' extra pass over the
  season is not exercised there; it runs only when somebody is qualifying.)
- **Loading (F-0134-F)**: `ci/measure.mjs loading`, 3 runs, Chromium, local and slow 4G, stack B,
  `PROXIC_LOAD_GAME=0`, compared `--against local/notes/p0133/loading-run` (`local/notes/p0134/loading-run/summary.md`).
  - Hall usable inside ±10%: local cold 386 ms (384), reload 331 (332), in-app first 60 (58), in-app again 45 (52);
    slow 4G cold 2,254 (2,236), reload 693 (692), in-app first 230 (230), in-app again 47 (48).
  - Hall cold bytes +37 KB, +1 request: the card-title font (`card-title.woff2`, 35,724 B, the file 0132
    allows; RUN: the Hall's cold load fetched it and Barlow 700, and no other font) now used on the Hall for its
    headings and names, plus 1.5 KB of script (local `jsKb` 147.9 → 149.4). CSS unchanged at 21 KB.
  - Avatar timing: on slow 4G the one avatar lands 1,288 ms after usable (1,092 before, +18%): it now queues
    behind the 35.7 KB font. Local: 18 ms after usable (8). Usable is unchanged.
  - Other pages: every cold and reload usable time inside ±10%. Some in-app and Admin tab-click times move
    10-50% either way on numbers of 10-70 ms (one or two frames; the same pages move both ways, and this spec
    does not touch them).
- No new timer (the page still uses `useMinute`, hidden-aware); `earlyPages.ts` untouched; type sizes all on the
  0017 scale (`typeScale.test.ts`); no new font, weight or dependency.

### Acceptance tests (RUN, this tree)

- **F-0134-A** (server unit, `HallConcessionTest`): RudeLeft concedes to Pat on turn 1 after Pat's W L W W:
  Pat's wins +1, rating up (and equal to the played-out case), form "WLWWW", the Belt and Latest count it; Fastest
  win stays turn 8, no Speed Demon, no On Fire, Longest win streak 2. The same game played out gives turn 1,
  Speed Demon and On Fire (so the checks can fail). Also: a conceded win is passed over in a run and a conceded
  loss ends it; Longest game, Most decks won with, Deck Master and Giant Slayer pass over concessions (and the
  same win played out is a Giant Slayer); Never Conceded counts games the other player conceded; records carry
  their dates. `HallTest`'s badges-and-records test now ends on a played-out game (it tests the badges, not
  concessions). In a **real game** (TEST-012): `match-concede.spec.ts` reads the Hall before, concedes through the
  game menu, and checks the winner's wins +1, the records unchanged, and the Latest tab's first line "Pat beat
  RudeLeft on turn …" after clicking to the Hall. And on stack B's own data: every finished game there was a
  concession (several on turn 1), and the Hall shows "No records yet" while Latest lists them
  (`nobody-ranked-simulated-*.png`, `nobody-ranked-3-latest-*.png` in `earlier-build/`).
- **F-0134-B**: unit (`hall0134.test.tsx`: with `board: []`, "Nobody is ranked yet" then a full row: face and
  name, bar at 60% and "three of five", "2 · 0 · 1", "WDW", "Last: beat Cole on turn nine · yesterday";
  `wording0114pages.test.tsx`); server (`HallConcessionTest` F-0134-B: losses, draws, form, last). Browser:
  `earlier-build/nobody-ranked-1-records-*.png` is stack B's real nobody-ranked Hall, taken before two fixes
  (the progress then was cut to "four of…" in the Rating column; now across two columns, as the canvas draws
  it); after the fixes two more games had ranked Pat and RudeLeft, so `nobody-ranked-simulated-*.png` is the
  server's real answer with those two moved back to qualifying by the test (labelled simulated).
- **F-0134-C**: unit (the podium's order Second, First, Third, Last; empty places; the Belt's words, gold date
  and rule); browser `lobby.spec.ts` "the Hall: Belt hero, podium with First centred and tallest, one screen" at
  1920×1080, 1920×947 and 2560×1440: the order, First's middle between Second's and Third's, First's trophy the
  tallest, the Belt panel ≥ 500 px, no name cut, one screen. Screenshots below, read by eye beside canvas 2.
- **F-0134-D**, **E**, **F**: see "Phase 11 limits" above.
- **Bites (TEST-004), RUN**: server: `playedOut` always true → 3 tests fail; runs counting conceded wins → 2;
  Giant Slayer counting concessions → 1; Speed Demon counting concessions → 1; decks counting concessions → 1;
  Fastest/Longest counting concessions → 2; a disabled opponent sent → 1. Page: the podium in plain order → 2;
  qualifying rows hidden with nobody ranked → 2; the record holder not in the card-title face → 1; no "Show
  all" → 1.
- **Browser specs on stack B** (Edge, no retries): `belt-records`, `lobby`, `kept-data`, `auth`,
  `match-concede` (a real game ended by a concession): 41 with the warm-up, 39 passed, 2 failed on the first run (`lobby.spec.ts`:
  the old "This season" region, and the season/all buttons 4 px apart where the test wants 6); both fixed
  (the season line is read from the title row; the buttons are 8 px apart, as the canvas's panel actions), and
  `lobby` + `belt-records` then passed 21 of 21.
- **Gates**: the full local gate set (worker both orders, server ktlint/detekt/tests, npm ci, tsc, eslint,
  prettier, vitest, vite build, doc refs, check-deltas, as-sent-traces, test-switch): **0 FAIL**
  (`local/notes/p0134/gates-2.txt`; the first run, `gates.txt`, failed detekt's TooManyFunctions on `Hall` and one
  eslint assertion; the qualifying rows moved to the top-level `qualifyingRows`). `check-wording.py --source`:
  1,665 strings, 0 hits; `check-software-index.py`: OK.

### Screenshots (`local/notes/p0134/`, read by eye)

- `season-{1-records,2-rivalries,3-latest,4-past-seasons,5-how-rating-works,6-all-time}-{1920x1080,2560x1440,1920x947}.png`:
  a populated season (42 finished games written into stack B's own database for the pictures, marked and removed
  afterwards; 4 ranked, 2 qualifying, one November season for Past seasons, two of the games concessions).
- `nobody-ranked-simulated-*.png` (above) and `earlier-build/` (the first build's pictures, real data).
- `*-facts-*.json`: the Hall's reads and fetches on each load.

### Not done, or open

- The badge wall, medallions and the new badges and records (0135, 0136), by scope.
- At 1920×947 the record cards and the qualifying rows scroll inside their panels (one screen, owner H6); at
  1920×1080 the second qualifying row is just below the fold of the table when four are ranked.
- On slow 4G the Hall's one avatar lands about 200 ms later than before (behind the card-title font); usable is
  unchanged.
- The loading compare first overwrote `local/notes/p0133/loading-run/summary.md` (a wrong `compare` call); it was
  written again with `--against local/notes/p0132/loading-run` from its unchanged runs.
- WebKit and Firefox were not measured (as the baseline).
