# 0136 — Each game's numbers (life, damage, spells, tokens), and the 10 badges and 7 records that use them

**Status:** **Approved by the owner 2026-12-03 (by prompt)**: canvas
`local/canvases/redesign-1203-2-hall.html` (the rows marked "New recording" in its two lists,
and the "What new recording means" note). Built after 0135. Bound by 0132's **Phase 11 limits**
section. *(2026-12-22, a documentation check: released in 1.81.0.)*

**Owner decision** (2026-12-03, by prompt): **"All of them"**. The badges and records that need
life and damage numbers are built. They count games played after this ships; earlier games have
no numbers, so these start empty.

## What the player sees

RudeLeft hits Ash for 17 in one turn and wins with Ash at −12. On the Hall:

- RudeLeft earns **Haymaker** (15+ damage in one turn) and **Overkill** (opponent finished at −10
  or lower).
- **Most damage in one turn: 17** appears with his name and the date.
- If that game's total damage to Ash is the most anyone has dealt, **Most damage in one game** is
  his too.

## Scope

In:

1. **Counting while the game runs.** The server already receives every board the worker sends
   (`MATCH_SNAPSHOT`, through `MatchDecisions`), each with the life changes since the last one
   (`LifeChanges.java`: damage, loss, gain, poison, with the source and whether it was combat), each
   player's life, mulligans and this turn's spells, and the zone moves. A small per-game tally
   (`match/records/GameNumbers.kt`) counts, **once per change**, for each player:
   - damage dealt to the opponent, by a source that player controlled;
   - the most damage in one turn;
   - highest life and lowest life;
   - life lost and life gained;
   - poison counters given;
   - spells cast, and the most in one turn;
   - tokens created;
   - mulligans;
   - the opponent's life at the end.

   It reads **one** stream, so a change seen on both seats' boards is never counted twice. The
   builder picks the stream (the public view, or seat 0's) and writes which in As built.
2. **How a game ended.** `GameOutcome.lossReason` (life, poison, library, an alternate win)
   arrives in GAME_ENDED but `summaryOf` drops it today. It is now saved.
3. **Saved once, at the end.** One row per player in a new table (`match_player_numbers`, a new
   Flyway migration; no applied migration is edited), written with the game's result in
   `MatchEndings` / `MatchRecords`. A game with no result saves none.
4. **10 badges**:

   | Badge | Earned by | Tier |
   |---|---|---|
   | Haymaker | 15+ damage to the opponent in one turn | Epic |
   | Overkill | opponent finished at −10 or lower | Rare |
   | Flawless | winning without losing any life | Legendary |
   | Back from the Brink | winning after falling to 3 or less | Epic |
   | Fountain of Youth | reaching 40 life | Rare |
   | Venomous | winning by poison | Rare |
   | Library Burner | winning by an empty library | Rare |
   | Swarm | 10+ tokens in a game | Rare |
   | Spellslinger | 5+ spells in one turn | Epic |
   | Against the Odds | winning after two or more mulligans (down to five) | Epic |

5. **7 records**:
   - Most damage in one game
   - Most damage in one turn
   - Highest life total
   - Closest call (the lowest life a winner finished on)
   - Most life gained in a game
   - Most spells in one turn
   - Biggest army (tokens in one game)

   Records and badges skip concession games (spec 0134).

Out (and why):
- **Counting past games** from the 30-day game record files: the owner chose "start empty". Those
  files also hold hidden information and are deleted after 30 days.
- Commander damage (Open Format only; FMT-005).

## Rules and boundaries

- **Hidden information (AGENTS HID rules):** only what both players can see is counted: life,
  poison, damage, spells cast, tokens created, the mulligan count. No hand, library or face-down
  card is read or stored.
- **Forge as upstream:** no worker or Forge change. The worker already sends all of this.
- **Protocol:** no new message, and nothing new sent to a browser during the game.

## Phase 11 limits (from 0132), and what this spec adds

- **Server time per board** (P11-D0, D1): the tally adds a few counter updates per board. It is
  measured with Phase 11's per-board server timing on the Lab's token-heavy and combat scenarios,
  and must stay inside today's spread. Nothing is parsed twice: the tally reads the board the
  server has already parsed.
- **Deltas and bursts** (P11-D4, D5): untouched. The tally sits beside them, and what is sent
  doesn't change.
- **One write per game end.** No write during a game.
- Hall: the new badges and records join 0135's single pass, reading the new rows in the same query
  as the games (one join, not a query per game).

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0136-A | The tally from recorded boards: a Lab game with known damage, life gain, poison, tokens, spells and mulligans gives the expected numbers, each counted once | unit, from a Lab trace |
| F-0136-B | A real game played to the end writes one row per player, with the end reason | real game, database |
| F-0136-C | Each of the 10 badges and 7 records: earned and just missed | unit |
| F-0136-D | Nothing hidden is read: the tally's inputs are only the public fields (a test feeds a board with hand and library ids and checks none is kept) | unit |
| F-0136-E | Server time per board inside today's spread on the Lab's token and combat scenarios | measure |
| F-0136-F | No new socket message (protocol tests unchanged) | unit |

## Amendments

None.

## As built (2026-12-03, branch p0136)

Built on branch `p0136` from `fe342ea5` (0132-0135). "RUN" = run here on this tree; "SOURCE" = read
from the code; "INFERENCE" = not proven (EVID-001). Evidence (pictures, logs, numbers) is in the owner's
git-ignored `local/notes/p0136/`.

### The tally (SOURCE, RUN)

- `match/records/GameNumbers.kt` `GameNumbers`, one per match (`LiveMatch.numbers`), fed in
  `MatchDecisions.handle` after each seat's board is on its way (inside `runCatching`: it can never stop
  the pump). It reads the board the server has already parsed; nothing is parsed twice.
- **The stream: the lowest participant seat's own boards (seat 1 in a two-player game), not the public
  view.** The public view (seat 0) is built by the worker only while somebody watches (`GameHost`
  `watched`, spec 0047), so most games have none. Every count the tally reads is public and the same on
  every seat's board (both players' `life`, `mulligans`, `thisTurn.spells`; the round's `life` changes;
  the moves onto the battlefield from nowhere), so one seat's stream sees each change once; boards of
  any other seat are ignored (`GameNumbers.board`). F-0136-A checks it: either seat's boards alone give
  the same numbers, and both seats' boards through the real routing count nothing twice.
- What is counted, per player: damage dealt to the opponent (a `damage` change's source is looked up on
  the battlefield, the stack or a graveyard: the controller dealt it; a source the hurt player controls
  is nobody's; no source -- Forge names none when several attackers hit at once -- or one no longer
  shown counts for the opponent); the most damage in one turn; highest and lowest life (from each
  board's `life`); life lost (`damage` + `loss`); life gained; poison given (by the same source rule);
  spells cast and the most in one turn (Forge's `thisTurn.spells` grows within a turn: its highest is
  added up when the board's game or turn changes, and at the end); tokens created (a move from
  `nowhere` to the battlefield, to its controller's side: how Forge makes a token; the card is never
  looked at); mulligans (the most a board showed); life at the end and the opponent's.
- Builder's choices: across Karn's restart (a new game of the same match) the counts carry on; a turn
  is a (game, turn) pair. A card "conjured" onto the battlefield from nowhere would count as a token
  (none in the Lab's corpus). A token made and gone between two boards is still counted (it is a move).
- **Hidden information (HID):** read only `players[].seat/life/mulligans/thisTurn.spells`, `life`,
  `moves[].from/to`, `turn`, `gameEpoch`, and a card's `seat` on the battlefield, stack or graveyard to
  find a source's controller. Never a hand, a library, exile or a face-down identity, and no card id is
  kept (the tally holds counts only, `GameNumbers.kept`). F-0136-D feeds a board with a hand (one card a
  token, one named as a damage source), another hand, cards looked at, a library and a face-down exile,
  all with ids, and checks the numbers equal those without any of it and that nothing kept holds an id.
  Bite: looking for a source in the hand fails it.
- No worker or Forge change; no new message; nothing new is sent during a game (protocol and worker
  untouched: F-0136-F).

### Saved once (SOURCE, RUN)

- Migration `V040__match_player_numbers.sql` (new; no applied migration edited): `match_player_numbers`
  (match, user, seat and the thirteen numbers; key (match, user); foreign key to `match_participant`,
  cascading with the match) and `match.loss_reason`.
- `MatchEndings.finish` passes the tally's rows (`numbersOf`) to `MatchRecords.recordEnded`, which now
  writes the result, `loss_reason` and one row per player in **one transaction**, only when that call is
  the one that ended the game (`status = 'RUNNING'` matched), never for a failure. Abandoned, failed and
  server-stopped games save none. Nothing is written during a game.
- `GameOutcome.lossReason` was already parsed from GAME_ENDED (spec 0045) and is now kept: Forge's name
  for why the loser lost (`Poisoned`, `Milled`, `LifeReachedZero`...). The worker sends none for an
  alternate win, a concession or a draw (`GameHost`), so those keep NULL (an alternate win's card stays
  in the summary, as before).

### Badges and records (SOURCE, RUN)

- `hall/HallGames.kt`: the Hall's one query gains `LEFT JOIN match_player_numbers` and `m.loss_reason`;
  the numbers the Hall uses come as **one packed column** (`concat_ws`, `HallNumbers.parse`): eleven
  separate columns, mostly empty today, cost the load more than the numbers (measured below). *(2026-12-06, a documentation check: since spec 0141, ca9f6217, the query in `hall/HallGames.kt` reads a second packed column, for that spec's four board counts.)*
- `hall/Badges.kt` `BadgeLedger.numbers` (with `NumberLines`) earns the ten in the Hall's one walk
  (`HallWalk.play`), for played-out games only: Haymaker (15+ in a turn), Overkill (opponent at -10 or
  lower), Fountain of Youth (40 life), Swarm (10 tokens), Spellslinger (5 spells in a turn) to anyone;
  Flawless (no life lost), Back from the Brink (lowest 3 or less), Venomous (`Poisoned`), Library Burner
  (`Milled`), Against the Odds (two mulligans) to the winner. Tiers as the spec's table. *(2026-12-06, a documentation check: spec 0141, ca9f6217, re-set the tiers (`hall/Badges.kt` `BadgeKind`): Back from the Brink and Against the Odds are Legendary, Library Burner Epic, Swarm Common; and Overkill is earned only by the winner (`BadgeLedger.numbers`).)*
- `hall/Records.kt` `RecordCounts.numbers`: `damage-game`, `damage-turn` (detail: the opponent),
  `highest-life`, `life-gained`, `spells-turn`, `biggest-army` (detail: the deck), `closest-call` (the
  lowest life a winner finished on; detail: who was beaten). A zero sets none of the "most" records; a
  tie stays with whoever set it first. Kept per player in one array (one look-up per player and game).
- Games from before have no rows: they earn none of these and set none (start empty, owner decision).
  Page: `hallBadges.ts` (ten entries), `hallSymbols.tsx` (ten new drawn symbols: burst, overkill, gem,
  brink, fountain, vial, books, swarm -- canvas 2's --, sparkle, dice), `HallPage.tsx` `RECORD_MARKS`,
  `hall.ts` `recordValue`/`recordDetail` ("63 life", "Won at 1", "7 spells", "31 tokens", "vs Ash ·
  Dec 12"). The wall says "Nobody yet" until somebody earns one; "You have N of 31". *(2026-12-06, a documentation check: the "You have N of 31" line was removed by spec 0140, 7dd6d673.)*
- `docs/architecture/LOBBY_PROTOCOL.md` and `MATCH_RUNTIME.md` say so.

### Phase 11 limits (RUN)

- **Server time per board (F-0136-E).** Phase 11's own figure (P11-D1, "Arena Server CPU per board",
  1.9-2.2 ms) is the whole server's CPU over a real game divided by its boards: far too coarse for a
  few counter updates. So the part this spec changes was measured on its own: `match/board/BoardMeasure.kt`
  (`-PmeasureBoards=<Lab traces>`, a measure, not a check) replays a Lab trace's boards, both seats',
  through `MatchDecisions.handle` as the pump does (pictures, the stamped message kept for a resume, the
  delivery written as text), median of 15 replays after 5, in microseconds per board. Fresh traces of
  this build: the token-heavy `flow-krenko` and `flow-scute`, and the combat `combat-trample-two-blockers`
  and `blocks-menace`. Three runs each, before (the tally not yet wired) and after:

  ```text
                                  before (3 runs)       after (3 runs)        the tally alone, per board it reads
  blocks-menace (405 boards)      38.5 / 35.1 / 38.7    37.5 / 38.1 / 39.5    0.42 / 0.42 / 0.77
  combat-trample (559)            27.2 / 27.7 / 27.4    27.8 / 27.7 / 27.8    0.47 / 0.41 / 0.49
  flow-krenko (648)               30.9 / 30.1 / 30.2    31.4 / 30.0 / 30.9    0.37 / 0.49 / 0.43
  flow-scute (706)                27.6 / 29.7 / 29.4    29.6 / 31.0 / 30.4    0.43 / 0.36 / 0.44
  ```

  Inside today's spread on three of the four; on `flow-scute` two of three after-runs sit 1-1.3 µs above
  the before-runs' highest while the tally itself costs about 0.4 µs per board it reads (half that per
  board handled: it reads one seat's); INFERENCE: run-to-run noise, not the tally.
  (`local/notes/p0136/boardmeasure-{before,after}.txt`.)
- **One write per game end** (the result, `loss_reason` and the rows, one transaction); none during a
  game (SOURCE: `GameNumbers` holds counts in memory only).

### Acceptance tests (RUN, this tree)

- **F-0136-A** (server unit, `match/GameNumbersTest`): seven recorded Lab games of this build
  (`protocol/fixtures/numbers/`, cut from the traces of `check-life-changes.py` bolt, warden, merchant
  and infect, `check-game-flow.py krenko`, `check-mulligan.py`, `check-combat-choices.py
  trample-two-blockers`; both seats' boards, only the fields a tally test needs), each fed through the
  real routing (`MatchDecisions.handle`): Bolt, 3 damage dealt by Alice, Bob at 17 lowest; a trampling
  attacker, 3 by Alice from the attacker's side; Soul Warden, 3 life gained, 23 highest, Forge's three
  spells (two in one turn); Gray Merchant, Bob's loss of 5 is life lost not damage, 5 gained; Glistener
  Elves, 10 poison given, no life lost, the game ended `Poisoned`; Krenko, 31 Goblins (1+2+4+8+16), all
  Alice's; a mulligan, Alice one, Bob none. Each counted once: either seat's boards alone give the same
  numbers as both seats' through the routing. Also: self-damage is nobody's damage dealt, an unnamed
  source is the opponent's; the most in one turn and spells per turn added up at the turn's change.
- **F-0136-B** (real games on stack B). None of the existing match specs plays a game to a life, poison
  or empty-library ending (they stop at their moment, concede, or win by Laboratory Maniac), so a new
  real-browser test does: `match-game-numbers.spec.ts`, dealt (spec 0098) with the menace-prevention
  deck: the host REALLY casts Lightning Bolt and Lava Axe at the guest (real clicks on the card, the
  lands and the guest's life) until the guest is at 0; the page shows "You won". RUN (Edge, one worker,
  no retries): 1 passed, 2.2 min (`local/notes/p0136/e2e-game-numbers.txt`). The database afterwards
  (`db-after-life-game.txt`): the game `ENDED`, "winner:seat 1 on turn 14", **`loss_reason`
  `LifeReachedZero`**, and one `match_player_numbers` row per player: RudeLeft (seat 1) 22 damage dealt
  (four Bolts and two Axes), most 6 in a turn, 7 spells (most 2 in a turn), life 20 throughout, the
  opponent at -2 at the end; Pat (seat 2) 22 life lost, lowest -2, life -2 at the end. The Brute was
  cast but never attacked (the test attacks only when the game asks for attackers; it did not here).
  Earlier, `match-alternate-win.spec.ts` (1 passed, 1.4 min): one row per player and `loss_reason` NULL
  (an alternate win; the worker sends none, the card is in the summary). A poison or empty-library
  ending is proven in unit only (`match/GameNumbersSavedTest`: the recorded Glistener Elves game
  through the real routing and the real ending saves `Poisoned` and two rows; the Hall's one query
  reads them back; a second ending writes nothing more; a failed or abandoned game saves none).
- **F-0136-C** (server unit, `hall/HallNumbersTest`): each of the ten badges earned and just missed
  (15/14, -10/-9, no life lost/one, 3/4, 40/39, Poisoned/LifeReachedZero, Milled/Poisoned, 10/9, 5/4,
  two mulligans/one; the winner-only ones not earned by a loser), the tiers; each of the seven records
  set, beaten only by more, a tie kept by whoever set it first, a zero setting none, Closest call only
  from a winner; a concession earns none and sets none (and the same numbers played out do); a game with
  no numbers earns none (start empty) but still counts for the rest. 0135's `HallBadgesTest` passes with
  its badge count updated (21 to 31). Page (`hall0136.test.tsx`): all ten on the wall with their names,
  tiers in words and their own symbols (none an older badge's), "Nobody yet" until earned, a holder's
  hover date; the seven records' figures and lines; their marks drawn from the page's symbols.
  `hall0135.test.tsx` passes with its counts updated (21 to 31, 18 to 28).
- **F-0136-D**: above (tally section). Bite caught.
- **F-0136-E**: above (Phase 11 limits).
- **F-0136-F**: no worker, protocol or game-screen file changed (`git diff` against `fe342ea5`); the
  protocol and worker tests are unchanged and pass in the gates.
- **Bites (TEST-004), RUN** (`local/notes/p0136/bites-*.txt`). Server, each caught: reading every
  seat's boards (6 tests fail), a source looked for in the hand (1, the HID guard), tokens from any zone
  (1), a turn's spells not started again (2), self-damage counted for the opponent (1), numbers saved by
  a call that did not end the game (1), the loss reason not kept (1), each badge's line moved by one
  (Haymaker, Overkill, Fountain, Swarm, Spellslinger, Brink, Against the Odds: 1 each), Flawless for a
  loser (4), Venomous by any loss (1), a concession counting (1), Closest call from a loser (1), a zero
  setting a record (1), the Hall reading no numbers (1), a tie taking a record (1, after adding the
  own-record case: not caught at first). One equivalent mutant: dropping `MatchEndings`'s failure check
  (`recordEnded` checks it again). Page, each caught: a badge missing, a new badge drawing an older
  symbol, a symbol not defined (3), Closest call's figure, the damage records' opponent (2), a record's
  mark, a wrong tier.
- **Gates**: the first full run failed one server test, `DatabaseTest` "migrations create exactly the tables
  their phases defined", which lists every table allowed; `match_player_numbers` was added to it with
  this spec's line (the gate meant to catch a new table, doing so).
- **Gates, final** (after rebasing onto `4c048008`): the full local set (worker both orders, server
  ktlint/detekt/tests, npm ci, tsc, eslint, prettier, vitest, vite build, doc refs, check-deltas,
  as-sent-traces, test-switch): **0 FAIL** (`local/notes/p0136/gates.txt`). `check-wording.py --source`:
  1,730 strings, 0 hits; `check-software-index.py`: OK.

### Hall speed and size (F-0135-D's measure, RUN)

**Spec 0135's fallback, applied** (coordinator 2026-12-03: the limit is the spec's, not an owner's
call). `hall/HallKept.kt` `HallKept`: everything worked out from the finished games alone -- the one
walk (the tables and every badge and record, old and new), the Belt, the badge wall, the records and
the rivalries -- is worked out by the first view of a Hall just read (the Hall is read again at each
game end, `HallCache`) and kept with it, until the season ends, the holder's defend-by date passes or
an open reign gains a day ("Longest Belt reign" counts whole days), or a view asks for a moment before
the kept one or after a game the kept part did not count. A request only puts the views together
(the viewer's progress and rival, the day-ago table, Latest). The Hall still reads once, with one join.
`HallKeptTest`: a second request reuses what was worked out; a new reign day, a new season, an earlier
moment and a game finished after the kept moment are each worked out again (bites: the "until" check
removed fails one test; the game count check removed failed none until the last test was added).

`HallMeasure`, `-PmeasureHall=0,500,2000,10000`, with three test-only changes: `HallSeed` gives every
seeded game its players' numbers (the worst case; `-PmeasureHallNumbers=false` seeds the games as they
are today, with none) and runs `ANALYZE` after seeding, as a real database's autovacuum would (without
it Postgres planned the join on a fresh table as 20,000 index look-ups, about 16 ms, which no real
record of that size would get); and a column "first view()": a fresh Hall's first view (the kept
part being worked out, once per game end). "Before" is this tree with `Hall.kt` as at `fe342ea5` and
the Hall's query without the join, the same seeding; the three runs alternate before / after (today's
data) / after (every game numbered), on the same machine (`local/notes/p0136/hallmeasure-kept.txt`;
the earlier measures are kept beside it). At 10,000 games, in ms, three runs each:

```text
                                  view()             GET /api/hall      first view()       load hall()        standings()
before                            26.8 / 22.6 / 19.4 23.7 / 16.7 / 25.4 26.7 / 17.9 / 18.6 26.6 / 26.0 / 29.1 29.7 / 29.9 / 30.9
after, games as today (none)       1.3 /  1.4 /  1.3  5.0 / 11.6 /  4.0 20.0 / 20.1 / 22.8 31.3 / 31.9 / 31.7 32.0 / 42.4 / 35.8
after, every game with numbers     1.5 /  0.7 /  1.4  7.8 /  4.8 /  9.3 23.5 / 21.5 / 25.2 47.4 / 45.7 / 47.9 52.6 / 51.0 / 57.9
```

- **Per request (`view()`, `GET /api/hall`): inside 10% in both cases, by a long way** -- about a
  twentieth of before for `view()`, a quarter to a half for the whole request. Same at 500 and 2,000
  games (`view()` 0.5-1.3 and 0.5-0.7 against 3.3-8.4 and 6.7-8.4).
- **Once per game end:** the first view (the walk, now also every number badge and record, with
  `RecordCounts.numbers`' one array per player) 20-23 ms today and 21-25 with every game numbered,
  against 18-27 for a view before; the load 31-32 against 26-29 today (+5 ms: the join, and one
  column, empty for every game from before) and 46-48 with every game numbered (reading 20,000 rows of
  numbers; packed into one column read in place, it was 57-75 with eleven columns); `standings()` (a
  fresh, uncached load plus the places) moves with the load.
- **`/api/hall` at 10,000 games:** today's games 37,783 bytes (3,965-3,985 gzipped), the same as
  before (the seeding is relative to the hour, so Night Owl's and Iron Man's holders drift a little
  between measures); every game with numbers 53,338 (4,862-4,887 gzipped): the ten badges' holders
  and the seven records. Still one read.

### Loading (RUN)

`ci/measure.mjs loading`, 3 runs, Chromium, local and slow 4G, stack B with this build, compared against
`local/notes/p0135/loading-run` (`local/notes/p0136/loading-run`, `loading-compare.txt`): every cold and
reload usable time inside ±10% but local Hall cold (402 / 461 / 467 against 396); a second local-only
run (`loading-run-local-again`) read 402 / 406 / 398, so INFERENCE: the first run's noise. Local Hall
"in-app first" (moving to the Hall inside the app) 59 / 72 / 78 and 81 / 65 / 75 against 59: about 10-15
ms more, the ten more medallions drawn (INFERENCE; 0135 saw these 10-70 ms numbers move both ways).
Local `jsKb`: Hall 153.9 (152.8: +1.1 KB, the catalogue, symbols and record words); Lobby 158.8
(158.7) and Admin 156.8 (156.7): +0.1 KB (the record words live in `hall.ts`, which they share); the
rest equal. Slow 4G Deck Depot cold read +18 KB of JS and +30 KB of pictures with the same chunks: stack
B's data changed (the real game's deck was imported; INFERENCE), local Deck Depot is unchanged.
No new timer; `earlyPages.ts` untouched; no new font, weight or dependency; the type sizes are the
existing medallion and record-card styles; numbers in Barlow 700 as before.

### Screenshots (`local/notes/p0136/`, read by eye beside canvas 2)

After the real game, plus seven finished games written into stack B's own database for the pictures
(marked `forge_commit = 'seed-0136'`, `seed0136.py.txt`; one earning each new badge and record) and
deleted afterwards (7 games; the server restarted so its kept Hall was read again). Pat signed in, at
1920×1080 and 2560×1440: `1-first-screen-*`, `2-records-{1..6}-*` (all eighteen record cards: "47 · vs
Ash", "17", "63 life · Soul Sisters", "Won at 1 · beat Dana", "43 life", "7 spells · Storm", "31 tokens ·
Goblin Swarm"), `3-wall-top-*` ("You have five of 31"; Swarm, Against the Odds, Flawless among Pat's),
`4-wall-new-{a,b,c}-*`, `5-wall-end-*` (the ten new medallions), `6-wall-hover-haymaker-*`; `facts-*.json`
(one `/api/hall` read; no `<img>` in a medallion). `real-game-only/`: the same after the seeds were
deleted: the ten start empty ("Nobody yet"), except Flawless, which RudeLeft earned in the real game
(an alternate win without losing a life: the rule as written).

Side by side with canvas 2 (`local/canvases/redesign-1203-2-hall.src.html`, pinned as
`canvas2-badges.png` and `canvas2-records.png`): the record cards match the canvas's new ones (the
label in Barlow 700 capitals, the figure in Barlow 700 -- "47", "63 life", "Won at 1" --, the holder's
face and name, the line "vs Ash · Dec 12", "Boros Rush · Dec 10", "beat Dana · Dec 9"); the medallions
match in ring colour by tier (Haymaker violet, Flawless gold with its glow, the Rare ones silver),
name, line, tier in words and "Nobody yet". `real-games-2/`: after both real games, the new record
cards from real play only ("22 · vs Pat", "6", "Won at 20"...). Every figure in a fixed-width place is
Barlow 700 (0135's rule for CI's Linux fonts: `.pa-hp-rec-value`, `.pa-hp-rec-label`).

### Departures

- No "New" tags (as 0135); "three life" in words where the canvas has "3 life" (PLAYER_WORDS).
- Each new badge has its own drawn symbol; canvas 2 reused four (Haymaker the fist, Flawless the shield,
  Back from the Brink the skull, Venomous the drop), which older badges already wear. The records reuse
  symbols as 0135's do (Most damage in one game the canvas's fist).
- Record cards show only records somebody holds (as 0135's); the seven new ones appear as games set
  them. The wall's ten medallions say "Nobody yet" until earned.

### Not done, or open

- A real browser game that ends by poison or an empty library (life: done, above).
- WebKit and Firefox were not measured; CI's Linux fonts were not seen here (the new badge words wrap
  as 0135's do; figures are Barlow 700).
