# 0135 — The Hall's badge wall, 15 new badges and 7 new records from the games already saved

**Status:** **Approved by the owner 2026-12-03 (by prompt)**: canvas
`local/canvases/redesign-1203-2-hall.html` (pin 6 and the two lists marked "Today" and
"Have the data"). Built on specs 0132 and 0134, and bound by 0132's **Phase 11 limits** section.
The badges and records marked "New recording" are spec 0136. *(2026-12-22, a documentation check: released in 1.81.0.)*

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

## As built (2026-12-03, branch p0135)

Built on branch `p0135` from `ab78f9b9` (0132, 0133, 0134), rebased onto `b1847c05` (the Hall's
numbers face). "RUN" = run here on this tree; "SOURCE" = read from the code; "INFERENCE" = not proven
(EVID-001). Evidence pictures, logs and numbers are in the owner's git-ignored `local/notes/p0135/`.

### Server: one walk (SOURCE, RUN)

- `hall/HallWalk.kt` `HallWalk`: the Hall's one pass over the games, oldest first. In the same walk it
  plays each season's table (this season's board, the finished seasons' places, Latest's gains), the
  all-time table, and per-player running counts (`PlayerCounts`, `Nemeses`) and records (`Records.kt`
  `RecordCounts`). It replaced, in `Hall.view`, the per-month filters Latest and Past seasons made, the
  all-time table's own pass, `Highlights`' runs, deck and Giant Slayer passes, and the per-player filter
  in `Highlights.badges` (removed, not copied). `Belt.kt` keeps each reign (`Reign`: holder, from, to,
  played-out defences, taken from its holder in a played-out game) in the walk it already made.
- `hall/Badges.kt`: `BadgeKind` (the 21 badges, each with its tier), `BadgeLedger` (badges kept for ever,
  first earn date only; a levelled badge keeps the highest level and its date). *(2026-12-06, a documentation check: `BadgeKind` holds 48 badges since specs 0136 and 0141, 9e30a3ac and ca9f6217.)*
- `hall/Highlights.kt` puts each player's badges together: the ledger, plus the "right now" Belt Holder
  and On Fire, this season's Giant Slayer and Speed Demon (today's rules), and Never Conceded (lost by
  a concession, as before).
- `HallGames.kt`: `HallGame.startedAt` (`match.started_at`, already saved) and `HallGame.altWinCard`
  (from the summary's "(has won due to effect of 'X')", already saved, `HallGame.alternateWinCard`).
- `/api/hall` (`HallView.kt`): `badges` (the wall: per badge, its holders newest first, each `userId`,
  `at`, and `level` for the games badge), `progress` (the viewer's `have`/`need`), a `tier` on each row
  badge (rows best first), and the seven records. The wall's players are not added to `named()`, so
  `avatars` gains nobody (tested). `docs/architecture/LOBBY_PROTOCOL.md` says so.

### Badges as built

| Badge | Rule as built | Tier |
|---|---|---|
| Belt Holder | holds the Belt now (date: since) | Legendary |
| On Fire | three played-out wins in a row now (date: the third) | Epic |
| Giant Slayer | a played-out win over the season's leader, this season | Rare |
| Speed Demon | a played-out win by turn five, this season | Rare |
| Never Conceded | ten games (any) and never conceded (date: the tenth) | Rare |
| Deck Master | played-out wins with five decks (kept) | Epic |
| First Blood | first played-out win | Common |
| Regular, Veteran, Centurion | 10, 25, 100 played-out games (one badge, level 1-3) | Common, Rare, Epic |
| Usurper | took the Belt from its holder in a played-out game (not from nobody, not an idle hand-over) | Rare |
| Iron Wall | three played-out defences in one reign (date: the third) | Epic |
| Season Champion, Podium, Wooden Spoon | first; top three; Last place (four or more ranked), of each **finished** season (date: the season's end) | Legendary, Rare, Common |
| Marathon | a played-out win that reached turn 20 | Rare |
| Upset | a played-out win over a player rated 100 or more above you in the season's table just before | Rare |
| Nemesis | five played-out wins in a row over one player (a draw between them, or losing to them, ends it; a conceded win is passed over) | Epic |
| Loyal | ten played-out wins with one deck | Rare |
| Alternate Ending | a win whose summary names a card's "you win the game" | Epic |
| Night Owl | a played-out game finished 00:00-04:59 in the seasons' zone (both players) | Common |
| Iron Man | five played-out games in one day in that zone | Common |
| Peacemaker | a draw | Rare |

Builder's choices (not in the spec's words): "rated at the time" and "Highest rating ever" use the
**season** rating the board shows; Season Champion, Podium and Wooden Spoon follow the season's table,
which counts every game (a season's place is not one game); Longest Belt reign counts every reign
(the Belt counts concessions, spec 0134), while its defences, Iron Wall and Usurper count only
played-out games; the games badge counts played-out games only.

### Records as built

`most-games` (played-out games; detail "games played out"), `season-wins` (played-out wins in one
month; detail the month), `peak-rating` (the season rating reached by a played-out win), `biggest-upset`
(the gap, and who was beaten), `belt-reign` (whole days, the open reign counted to now), `belt-defences`
(played-out defences in one reign), `longest-time` (minutes from start to end, winner credited; no start
time, skipped). Each player's best moves only when beaten, and between players the earlier date wins,
so a tie goes to whoever set it first. Today's four keep their rules (Longest win streak and Most decks
won with keep their tie by player). Cards: "24", "November 2026", "1,169 · reached Nov 6", "288
points · beat Pat · Nov 29", "11 days · from Nov 2", "14 · in the reign from Nov 2", "95 minutes".

### Page (SOURCE)

- `HallPage.tsx` `BadgeWall` / `WallBadge` below the first screen: the first screen is still the window
  (title, hero, lower, H6) and the page scrolls to the wall (`.pa-hp-screen`; the window itself never
  scrolls). *(2026-12-07, spec 0160: the app scrolls now, header and page together with the header
  held at the top, so the Hall's scrollbar is where the window's is on every other page; the window
  still never scrolls. `docs/features/0160-one-page-frame.md`.)* *(2026-12-07, spec 0166: every framed
  page now holds the header at the top, not only the Hall, with a soft shadow under it while scrolled.
  `docs/features/0166-page-bar-stays-at-the-top.md`.)* Medallions per canvas pin 6 (76 px ring, conic bronze/silver/violet/gold, gold glow for
  Legendary), name in the card-title face, one line, the tier in words, faces (40 px, overlapped; only
  players `avatars` names, the rest "+N"), a hover or focus tooltip "Ash earned it on Dec 10" / "Pat:
  Veteran since Nov 20", locked greyed with a bar and "four of five" / "22 of 25 to Veteran", season
  badges nobody holds for you yet "This season ends Jan 1". Order: yours newest first, then closest,
  then the rest; filters Everyone's / Mine / Still to earn; "You have ten of 21". *(2026-12-06, a documentation check: the "You have N of M" line was removed by spec 0140, 7dd6d673, and the wall holds 48 badges since spec 0141, ca9f6217, `hallBadges.ts`.)*
- `hallSymbols.tsx`: the 22 symbols as one hidden `<svg>` of `<symbol>`s, defined once; medallions and
  record marks `<use>` them. *(2026-12-06, a documentation check: `hallSymbols.tsx` `SYMBOLS` has 49 since specs 0136 and 0141.)* `hallBadges.ts`: the catalogue and wall logic, its own module so the Lobby
  and Admin (which share `hall.ts`'s chunk) do not download it.
- Leaderboard: the best three as 26 px medallions, then "+N" (Barlow 700) with the rest in its tooltip,
  each with its tier in words for the tooltip and screen readers. *(2026-12-06, a documentation check: since spec 0141, ca9f6217, the leaderboard shows every badge as mini medallions, with no "+N", and the wall shows every holder's face, with no "+N".)*

### Phase 11 limits (RUN)

- **HallMeasure (F-0135-D)**, `-PmeasureHall=0,500,2000,10000` (a column for the answer's size added):
  before (three runs) `view()` at 10,000 games 16.10 / 19.28 / 18.22 ms, `GET /api/hall` 21.44 / 20.70 /
  21.36; after (two runs) `view()` 11.87 / 11.08, `GET /api/hall` 15.85 / 15.12 (about 35% faster: the
  walk replaced more passes than it added). Inside 10% at every size except two small-size readings
  that go both ways (500 games: 4.36 then 3.00 against 3.37-3.66). `load hall()` 33.3 against 29.9-31.7
  (+5-10%: one more column read), `standings()` 37.3-38.8 against 34.2-36.6 (+4-6%). HallCache was not
  needed. `local/notes/p0135/hallmeasure-{before,after}-*.txt`.
- **Size at 10,000 games**: 37,788 bytes (3,978 gzipped; the server gzips text) against 13,812 (2,171)
  before. At 500: 24,539 (3,148) against 11,760 (1,925). Still one read.
- **No picture requests from medallions (F-0135-E)**: inline `<use>` (unit: no `<img>` in a medallion,
  symbols defined once; browser: `lobby.spec.ts` counts no image request outside avatars, trophies, Belt).
- **Avatars (the Phase 11 fix)**: on slow 4G the Hall's avatar now lands 580 ms after usable (runs 582 /
  718 / 574) against 1,288 after 0134 and 1,092 before it. `fetchpriority="high"` alone did not move it
  (RUN, first measure: 1,296); what did: the Belt holder's and the podium's faces `high` and not lazy, the
  four trophies and the Belt picture `fetchpriority="low"`; rows and record cards `high` but still lazy;
  the wall's faces unchanged (lazy). No new request, no font preload.
- **Loading (F-0135-E)**: `ci/measure.mjs loading`, 3 runs, Chromium, local and slow 4G, stack B,
  `PROXIC_LOAD_GAME=0`, compared `--against local/notes/p0134/loading-run`. Every cold and reload usable
  time inside ±10% (Hall local cold 396 (386), reload 339 (331); slow 4G cold 2,258 (2,254), reload 690
  (693)). Local `jsKb`: Hall 152.8 (149.4, +3.4 KB, the wall); Lobby 158.7 (158.8), Admin 156.7 (156.8),
  others equal. In-app and tab-click numbers of 10-70 ms move both ways as in 0134. The Hall cold load
  has one more request (+27 KB) and five faces drawn (three before): stack B's data changed between the
  two measures (a fifth game at 16:48Z ranked both players, so their rows and favourite deck's icon now
  show); INFERENCE from the database's game times, not a code change (the deck icon is the board's).
  An earlier run with the catalogue in `hall.ts` put +1.5 KB on the Lobby and Admin; moved
  (`earlier-build/loading-run-catalogue-in-hall-ts`).
- No new timer; `earlyPages.ts` untouched; type sizes on the 0017 scale; no new font, weight or
  dependency; counts and progress in Barlow 700 (b1847c05's rule).

### Acceptance tests (RUN, this tree)

- **F-0135-A** (server unit, `HallBadgesTest`): for each of the 15 new badges and 7 new records a list
  that just earns it and one that just misses it (nine games / ten; turn 19 / 20; 04:59 / 05:00 and a
  New York zone; four / five in a day; a gap of exactly 100 / one win short; two / three defences, and
  a split reign; a season not yet over; three ranked, no Wooden Spoon; ties set later keep the first
  holder, and a player equalling their own record keeps its first date). Also: the tiers, the leaderboard
  order (best tier first), On Fire "right now" while First Blood is kept for ever with its date, and the
  wall naming nobody new (`named()` unchanged).
- **F-0135-B** (server unit): a concession earns none of First Blood, Marathon, Night Owl, Nemesis (a
  conceded win passed over, a conceded loss ending it), the games levels, Loyal, Upset, Iron Man, Usurper
  (the Belt still changes hands), Iron Wall (the Belt still counts the defence), Alternate Ending; and
  sets none of Most games played, Longest game (time), Most wins in a season, Biggest upset, Highest
  rating ever, Most Belt defences. 0134's `HallConcessionTest` and `HallTest` pass unchanged.
- **F-0135-C** (unit `hall0135.test.tsx`; browser `lobby.spec.ts` "the Hall's badge wall"): the order,
  the three filters, "four of five" and "31 of 100 to Centurion", greyed when not earned, the tier in
  words, the hover words, faces only for players the Hall names. Browser, on stack B: the first screen
  still fits the window (1920×1080), the wall is under it, 21 medallions, Mine is exactly the server's
  list for the viewer, Still to earn the rest and none of them unlocked, a face's hover tooltip with its
  date. In a **real game** (TEST-012): `match-concede.spec.ts` (a concession through the game menu; the
  records unchanged) passes with the new records.
- **F-0135-D**, **E**: above.
- **F-0135-F**: screenshots below, for the owner.
- **Bites (TEST-004), RUN** (`local/notes/p0135/bites-*.txt`). Server, each caught: a concession
  earning (4 tests fail), Night Owl to 05:59 (2), Marathon from turn 21 (2), Upset from 101 (2, after
  adding the exactly-100 case: it was not caught at first), Iron Man at four (3), Nemesis at four (3),
  Loyal at nine (3), a tie taking a record (2, after adding the own-record case: not caught at first),
  Usurper from a concession (2), Iron Wall counting conceded defences (3), season badges before the
  season ends (3), Alternate Ending from any win (2), Peacemaker from a win (2), the first level at nine
  (3), the Belt reign record ignoring an open reign (2). One equivalent mutant: dropping the played-out
  check before a record's game count (the count it offers is the played-out count, which a concession
  never raises). Page, each caught: earned not newest first (2), closest not before the rest (1), Mine
  showing all (1), faces for unnamed players (1), no date on hover (1), the leaderboard not by tier (1),
  not greyed (2), progress in digits (1), symbols defined twice (1), no tier word (2), the avatar
  priority removed (1, after adding its test: not caught at first).
- **Browser specs on stack B** (Edge, no retries, one worker): `belt-records`, `lobby`, `kept-data`,
  `match-concede` with the warm-up: first run 23 passed, 3 failed (`e2e-run-1.txt`): two older tests
  found two elements named "The Champion's Belt" (the leaderboard medallion's name said "Holds the
  Champion's Belt right now"; now its name is "Belt Holder, Legendary" and the sentence is its
  tooltip), and the new test matched picture names that are hashed (now matched against the page's own
  pictures). Second run: 26 of 26 passed (`e2e-run-2.txt`). Before that, a probe found the window
  scrolling by 77 px: a locked medallion's screen-reader words (placed absolutely) escaped the page's
  scroll box; the page and the cards are now their containing block, and the window's scroll height is
  the window's again (1,080 at 1920×1080; it was 2,052).

- **Gates**: the full local set (worker both orders, server ktlint/detekt/tests, npm ci, tsc, eslint,
  prettier, vitest, vite build, doc refs, check-deltas, as-sent-traces, test-switch): **0 FAIL**
  (`local/notes/p0135/gates.txt`), after rebasing onto `b1847c05`. `check-wording.py --source`: 1,703
  strings, 0 hits; `check-software-index.py`: OK.

### Screenshots (`local/notes/p0135/`, read by eye beside canvas 2)

A populated season: 54 finished games written into stack B's own database for the pictures (marked
`forge_commit = 'seed-0135'`, `seed0135.py.txt`) and deleted afterwards (54 rows; the server restarted
so its kept Hall was read again), on top of stack B's own concession games. Pat signed in.
`1-first-screen-*` (the leaderboard's medallions, three then "+N"), `2-records-{1..4}-*` (all eleven
record cards), `4-wall-everyone-*` and `4-wall-everyone-end-*`, `5-wall-mine-*`, `6-wall-still-to-earn-*`,
`7-wall-hover-*` ("Cole earned it on Nov 11"), `8-leaderboard-*`, at 1920×1080 and 2560×1440;
`facts-*.json`: one `/api/hall` read, the pictures fetched, no `<img>` in a medallion.

### Departures from canvas 2

- Faces on the wall are the app's 40 px (F-0020-A), overlapped, not 22 px; at most five, then "+N". *(2026-12-06, a documentation check: every holder's face since spec 0141, ca9f6217, overlapped more as they grow, `HallPage.tsx` `WallBadge`.)*
- Six medallions a row at 1920 (as the canvas), eight at 2560 and wider, three under 1,100 px.
- Progress in words to ten: "four of five", "22 of 25 to Veteran" (PLAYER_WORDS), not "31 / 100".
- The season line on a locked season badge reads "This season ends Jan 1" (not "Season 1 ends Jan 1").
- "You have ten of 21" (the canvas's 30 counts spec 0136's badges too); no "New" tags.
- The games badge shows your level's name ("Regular") and tier, with the way to the next.
- A badge with no count to show (First Blood, Upset...) has no progress line; nor one at zero.
- The spoon has a fuller bowl than the canvas's (it read as a stick at 34 px).
- The wall's first screen still fits the window (H6) and the page scrolls to the wall; the canvas is one
  long page.

### Not done, or open

- The "New recording" badges and records (spec 0136), by scope.
- `/api/hall` is 2.7 times its size at 10,000 games (37.8 KB; 4.0 KB gzipped): the rows' badge lists now
  carry every badge, with a tier. Rows could carry only their best three and a count if it matters.
- A new record's holder can, rarely, be a player the Hall named nowhere else (for example the best
  month long ago with under five games all time); `named()` still adds every record holder, as 0134 did.
- WebKit and Firefox were not measured (as the baseline); the gates' CI-only font widths (Linux, no
  Segoe) were not seen here: counts and progress are in Barlow 700 and the wall's sentences wrap.
