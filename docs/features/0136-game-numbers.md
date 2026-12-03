# 0136 — Each game's numbers (life, damage, spells, tokens), and the 10 badges and 7 records that use them

**Status:** **Approved by the owner 2026-12-03 (by prompt)**: canvas
`local/canvases/redesign-1203-2-hall.html` (the rows marked "New recording" in its two lists,
and the "What new recording means" note). Built after 0135. Bound by 0132's **Phase 11 limits**
section.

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
   (`match/GameNumbers.kt`) counts, **once per change**, for each player:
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

- `match/GameNumbers.kt` `GameNumbers`, one per match (`LiveMatch.numbers`), fed in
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
  separate columns, mostly empty today, cost the load more than the numbers (measured below).
- `hall/Badges.kt` `BadgeLedger.numbers` (with `NumberLines`) earns the ten in the Hall's one walk
  (`HallWalk.play`), for played-out games only: Haymaker (15+ in a turn), Overkill (opponent at -10 or
  lower), Fountain of Youth (40 life), Swarm (10 tokens), Spellslinger (5 spells in a turn) to anyone;
  Flawless (no life lost), Back from the Brink (lowest 3 or less), Venomous (`Poisoned`), Library Burner
  (`Milled`), Against the Odds (two mulligans) to the winner. Tiers as the spec's table.
- `hall/Records.kt` `RecordCounts.numbers`: `damage-game`, `damage-turn` (detail: the opponent),
  `highest-life`, `life-gained`, `spells-turn`, `biggest-army` (detail: the deck), `closest-call` (the
  lowest life a winner finished on; detail: who was beaten). A zero sets none of the "most" records; a
  tie stays with whoever set it first. Kept per player in one array (one look-up per player and game).
- Games from before have no rows: they earn none of these and set none (start empty, owner decision).
  Page: `hallBadges.ts` (ten entries), `hallSymbols.tsx` (ten new drawn symbols: burst, overkill, gem,
  brink, fountain, vial, books, swarm -- canvas 2's --, sparkle, dice), `HallPage.tsx` `RECORD_MARKS`,
  `hall.ts` `recordValue`/`recordDetail` ("63 life", "Won at 1", "7 spells", "31 tokens", "vs Ash ·
  Dec 12"). The wall says "Nobody yet" until somebody earns one; "You have N of 31".
- `docs/architecture/LOBBY_PROTOCOL.md` and `MATCH_RUNTIME.md` say so.

### Phase 11 limits (RUN)

- **Server time per board (F-0136-E).** Phase 11's own figure (P11-D1, "Arena Server CPU per board",
  1.9-2.2 ms) is the whole server's CPU over a real game divided by its boards: far too coarse for a
  few counter updates. So the part this spec changes was measured on its own: `match/BoardMeasure.kt`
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
- **F-0136-B** (real game on stack B, `match-alternate-win.spec.ts`, Edge, one worker, no retries: 1
  passed, 1.4 min, `local/notes/p0136/e2e-alternate-win.txt`). The database afterwards
  (`db-after-real-game.txt`): the game `ENDED`, "winner:seat 1 on turn 40 (has won due to effect of
  'Laboratory Maniac')", and **one `match_player_numbers` row per player**: RudeLeft (seat 1) 4 spells,
  most 1 in a turn, 1 mulligan, life 20 throughout, no damage; Pat (seat 2) all zero, life 20. The game
  ended by an alternate win, so `loss_reason` is NULL there (the worker sends none for one; the card is
  in the summary). The end reason being saved is proven by the unit half,
  `match/GameNumbersSavedTest`: the recorded Glistener Elves game through the real routing and the real
  ending (`MatchEndings.finish` with that game's GAME_ENDED) saves two rows (Alice 10 poison) and
  `loss_reason = 'Poisoned'`, the Hall's one query reads them back, a second ending writes nothing more,
  and a failed or abandoned game saves none. **Not done:** a real browser game that ends by life, poison
  or an empty library (none of the existing match specs plays one to its end; a new dealt burn game was
  not written).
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
  this spec's line (the gate meant to catch a new table, doing so).- **Gates, final** (after rebasing onto `4c048008`): the full local set (worker both orders, server
  ktlint/detekt/tests, npm ci, tsc, eslint, prettier, vitest, vite build, doc refs, check-deltas,
  as-sent-traces, test-switch): **0 FAIL** (`local/notes/p0136/gates.txt`). `check-wording.py --source`:
  1,730 strings, 0 hits; `check-software-index.py`: OK.
- The Hall measure's "every game with numbers" row was taken before the last change to
  `RecordCounts.numbers` (one array per player instead of a map per record); not measured again after
  it (the machine's spread had grown too wide by then to tell).

### Hall speed and size (F-0135-D's measure, RUN)

`HallMeasure`, `-PmeasureHall=500,2000,10000`, with two test-only changes: `HallSeed` now gives every
seeded game its players' numbers (the worst case; `-PmeasureHallNumbers=false` seeds the games as they
are today, with none) and runs `ANALYZE` after seeding, as a real database's autovacuum would. Without
it Postgres planned the join on a fresh table as nearly empty: 20,000 index look-ups, about 16 ms, which
no real game record of that size would get (`local/notes/p0136/hallmeasure-*.txt`; the first, un-analysed
measures are kept). "Before" is this tree with the Hall's query as it was (no join): the same seeding,
the same machine, interleaved run by run (the machine's spread moved a lot over the afternoon; only
interleaved runs compare). Medians of three runs at 10,000 games, in ms:

```text
                                  load hall()        view()             standings()        GET /api/hall
before (old query)                35.4 / 30.9 / 38.4 21.9 / 24.6 / 23.4 35.7 / 35.1 / 37.2 24.8 / 40.8 / 35.7
after, games as today (none)      29.6 / 31.8 / 39.4 21.3 / 21.8 / 21.9 38.4 / 43.1 / 40.6 25.2 / 26.8 / 27.1
after, every game with numbers    46.9 / 48.1 / 47.4 24.8 / 26.3 / 27.1 49.6 / 51.9 / 57.5 28.1 / 35.2 / 32.5
```

- **With today's games (none have numbers): inside 10%** for the load, the view and `GET /api/hall`;
  `standings()` (a fresh, uncached load plus the places) reads 3-16% above in these runs. At 500 and
  2,000 games the load is 3.5-10.3 against 3.1-8.2.
- **Not inside 10% when every one of 10,000 games has numbers** (years of play at today's rate,
  INFERENCE): the load about +35% (12 ms), the view +10-15%, `standings()` +40-55%. The cost is reading
  20,000 more rows of numbers in the one query; packing them into one column (instead of eleven) and
  reading it in place took the load from 57-75 ms to 47-48. The load runs once per game end (`HallCache`;
  `STANDINGS` is kept per Hall generation), never per request; `GET /api/hall` is served from the kept
  Hall. A way inside 10% even then is spec 0135's own fallback (keep the numbers' badges and records
  with the cached generation, or a per-player summary written at game end): not built, it changes the
  approved "one join" design (owner's call).
- **`/api/hall` at 10,000 games:** today's games 38,237 bytes (3,977-3,991 gzipped), the same as before
  (38,004-38,237: the seeding is relative to now, so Night Owl's and Iron Man's holders drift by the
  hour); every game with numbers 53,792 bytes (4,864-4,881 gzipped): the ten badges' holders and the
  seven records. Still one read.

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

### Departures

- Each new badge has its own drawn symbol; canvas 2 reused four (Haymaker the fist, Flawless the shield,
  Back from the Brink the skull, Venomous the drop), which older badges already wear. The records reuse
  symbols as 0135's do (Most damage in one game the canvas's fist).
- Record cards show only records somebody holds (as 0135's); the seven new ones appear as games set
  them. The wall's ten medallions say "Nobody yet" until earned.
- Hall speed with every game numbered is outside 10% (above): reported, not hidden.
- F-0136-B's real game ended by an alternate win (no loss reason); the loss reason is proven in unit.

### Not done, or open

- A real browser game that ends by life, poison or an empty library, checked in the database.
- Hall speed inside 10% at 10,000 numbered games (owner's call: keep the numbers' part with the cached
  generation, or a per-player summary).
- WebKit and Firefox were not measured; CI's Linux fonts were not seen here (the new badge words wrap
  as 0135's do; figures are Barlow 700).
