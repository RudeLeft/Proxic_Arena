# 0237 — Tests that can't pass without proof

**Status:** **Approved by the owner 2026-12-18 (in chat; Phase 12 Decision 103, "Fix all of the issue
found for gate 9").** **Built (on main), released in 1.111.0.**
**Follows:** the third deep dive's findings D-18 to D-23 and D-29 (`local/notes/phase-12/deep-dive-3/`,
on the owner's PC); AGENTS TEST-013 and EVID-004.

## Why

The third deep dive found checks that could say OK, or "play it again", without having seen what they
name: a crashed game reported as "never reached its moment" and replayed by CI, a wrong answer replayed,
a mistyped scenario name that played nothing and passed, an assertion behind an `if`. None of them was
hiding a known bug; any of them could have.

## What the player sees

Nothing. No game code changes; one server function became `internal` so its test can call it.

## What changed

### 1. One verdict for every Lab scenario (D-18, D-19, the unknown names of D-21)

`scripts/lab.py` decides, in one order: **the game crashed or stopped badly** (WRONG, exit 1), **an answer
was wrong** (WRONG, exit 1), **the moment was never reached** (INCONCLUSIVE, exit 2), **OK** (exit 0). CI
plays an exit 2 once more and never an exit 1, so neither a crash nor a wrong answer can be replayed away.

- `play_scenarios` runs a script of named scenarios; `verdict` ends a script that is one scenario;
  `settle` joins what a scenario saw wrong with what it never reached. Every `Game` registers itself, so
  no scenario has to remember to ask whether it crashed. A scenario that means the worker to refuse
  (an unknown card, Backup Plan, a concession before the game) says which error it expects
  (`Game.expected_error`); any other error is a crash.
- `Frames` reads a worker a script started itself: output that ends with no `GAME_ENDED`, a `FAILED`
  match, or an ERROR as the last word is a crash. Sixteen scripts had no such test at all:
  agent-of-kotis, alternate-win, attachments, card-name, card-owner, characteristics, face-down, karn,
  leyline, mana-choice, mindslaver, multiface, panglacial-wurm, player-state, printings, start-budget.
- An unknown scenario name, a trace folder that does not exist, or nothing played is WRONG.
- **Gate:** `scripts/check-lab-verdicts.py`, in CI's checks job and the preflight: the order on stand-in
  games, and every script that plays with `lab.py` ends in `verdict` or `play_scenarios`, has no exit code
  of its own, and reads its own worker by `Frames`.

`check-cost-forms.py` turned one wrong and one inconclusive scenario into exit 2. It uses the shared
verdict now; the old formula is refused by the gate.

### 2. Each check compares what it names (D-20)

| Check | What it does now |
|---|---|
| `surveil` | no draw seen: inconclusive ("nothing was compared"), not OK |
| `wipes` judgment | Holy Strength itself must go to the graveyard, not just any card |
| `blocks` menace | life after the damage never seen: inconclusive |
| `battlefield-deal` | seat 1 is really made to play first ("Play first"), and the attack must be on turn 1 |
| `kinds` | a card named to the viewer with no type line, or with no row of its own, is WRONG |
| `snapshot-first` | the board, its stack or the question itself must carry the card; a label alone is not enough (only a storm copy being put in order has neither, and must be named for a card the seat was sent) |
| `hidden-hands` | an option's object and its label's "Name (48)" are read too |
| `costs` | Force of Will's mana cost must have been offered; Dismember taps one Swamp; Delve taps four Islands; the Warchief's printed cost must have been seen; a leak is judged before "inconclusive" |
| `quiet-reports` | Act of Treason's control change on both boards; a move told to one seat only is WRONG |
| `top-goes-home` | the look is found by what it is and its name then compared (it was found by that name) |
| `spent` | Mutavault and the Copter are checked on both boards; an edict that moved nothing is WRONG |
| `stops` nothing | the Bolt must have resolved (3 damage) for "never asked" to mean anything |
| `modes` | Izzet Charm and Three Steps Ahead must take two cards off the library; escalate's hand must have been seen |
| `play-log` | no Bolt or no attack: inconclusive; a hidden-log check with nothing to check says so |
| `shapes` rooms | each Room must have been seen with both doors open, on both boards |
| `dice` ignore | two equal dice: inconclusive (which was ignored shows nothing) |
| `hidden-tops` in CI | "nothing to check" on a Lab machine fails (38 of the 96 scenarios hold something, 6 to 12 on each machine) |

Evidence that an early "inconclusive" threw away is judged first now, in always-choose, board-data,
costs, didnt-happen, face-down, game-flow, known-top, many-triggers, moves, mulligan, multiface, piles,
sacrifice, seen-hands, shapes, spectator, states, thrown-away and turn-ends. In didnt-happen, states and
thrown-away, a spell that was cast and then never told to a seat is WRONG rather than "never reached".

**Judged fine, and why:** `mana-balls` (each claim is compared, and a missing part makes the comparison
fail; only the shared verdict was needed); `card-actions` and `who-did-it` (already asked the crash first;
they only took unknown names); `fixes-0205`, `found-nothing`, `sideboard` and `stickers` (played by
`lab_groups.play`, which asks the crash first; `stickers` refuses an unknown `STICKERS_ONLY` name now);
`mana-pool`, `card-trays` and `library-order` (their only fault was the unjudged crash).

### 2b. A recipe step that matches nothing is WRONG

In `scripts/lab_groups.py`, an attacker, blocker, blocked attacker or answer a step names and the game does
not offer is a problem, however well the recipe's witness holds. A `block` step is pairs of blocker and
attacker, and the blocks on the board must be those pairs, also when the game pairs the only attacker by
itself. That was the fault of `SA-BLOCK-EXTRA`, `SA-DAMAGE-RULE`, `SA-LETHAL-POWER` and
`MECH:ExchangePower`: their recipes were right, and the attacker's name was looked for among the blockers and
dropped. Page steps (an `answerButton` with `"browser": true`, `pay-asked`, a `confirm` with no `kind`) stay
passed by on purpose; they go through `page_step`, and each result counts them (`pageSteps`, 8 in all).

- `KW-ONE-OFF` answers Panglacial Wurm's Yes/No with Yes, and the question must be about playing it.
- `DUR-PERMANENT` plays Mind Bend on Black Knight, "Change color", white to red. Its witness (`changed`) reads
  both seats' last board, a turn later: the changed word, "for the rest of the game", and Protection from red.
- `check-worked-cards.py` was already strict (a step never reached is wrong, so it is never replayed). It ends
  in the shared verdict now. `--defects` used to count a crashed game as "the defect is still there", and an
  unknown `WORKED_ONLY` name was dropped when another was right; both are WRONG.

### 3. Tools that said OK on nothing (D-21)

`check-deltas.py`, `check-jumps.py`, `measure-wire.py`, `check-doc-refs.py` and `version-watch.py` fail
when they read nothing. `check-jumps.py` exits 1 on a finding (but for the player's own cast, which a
replay can't click); `measure-wire.py` exits 1 on a rebuilt board that differs.
`scripts/phase12/pick-representatives.py --batch 0` is refused (it meant every batch).
`check-software-index.py` names a source file it read no version from; `check-rules-fidelity.py` refuses a
register with no RD entry, a heading it can't read, and a tree with no spec.

### 4. Unit tests and skips (D-22, D-23)

- `SessionMaintenanceTest`, a sweep against a closed database: the sweep is shown to fail, and what the
  scheduler runs (`sweepQuietly`, now `internal`) lets nothing out. It used to wait 200 ms for a first run
  five minutes away and end in `assertTrue(true)`.
- `fixes0184.test.tsx`, a later ability rises from its source: that it moves at all is asserted.
- `look.test.ts`, hover never turns a control gold: the battlefield sheet is read too.
- `ci/expected-skips.txt` has the expected number beside each class (from CI run 50368918590) and
  `ci/check-skips.sh` fails on more, counts classes skipped whole, and fails on a folder with no results.

None was removed.

### 5. The touch map knows every deck (D-29)

`@deck-folders` in `ci/touch-map.json` is every fixture folder `ci/decks.json` builds from, so the
group decks select the specs that play them. A rule naming a spec that does not exist is an error.

## Lab replays: for the owner (TEST-013)

TEST-013 item 4 says the Lab gets no retry. CI gives one more game to a scenario that answers
"inconclusive", and some scripts play up to two more themselves. Nothing about that policy changed here.
Every such replay is now listed in the job summary, with the moment that was never reached. The two ways to
settle it:

- **A. Write the replay into the rule.** TEST-013 item 4 says: a Lab game that never reached its moment is
  played once more on a fresh shuffle, and every replay is in the job summary. A crash or a wrong answer is
  never replayed. Example: Alice never drew the Bolt the test needs, so nothing was tested; a second game
  draws it. Cost: a scenario that often misses its moment stays green.
- **B. Drop the replay.** An inconclusive scenario fails CI at once and is fixed by dealing the cards it
  needs. Example: the same game turns CI red until the test deals Alice the Bolt. Cost: some red runs until
  each such scenario is dealt its cards.

*(2026-12-21, a documentation check: the owner chose A on 2026-12-19 (Decision 111), written into
AGENTS TEST-013 item 4; still to bring into line then: 16 Lab scripts that play such a game up to
three times themselves.)*

## Planted faults

Each fault was put into a copy of the scripts, or into what the worker's boards say, and the check run as it was
before and as it is now.

| Check | Fault planted | Before | Now |
|---|---|---|---|
| `surveil` opt-top | the draw never shows | 0, OK | 2, "nothing was compared" |
| `wipes` judgment | Holy Strength's own move removed | 0, OK | 1 |
| `costs` dismember | the Swamp never taps | 0, OK | 1 |
| `quiet-reports` act-of-treason | seat 2's board keeps the old controller | 0, OK | 1 |
| `top-goes-home` | seat 2's look has no card name | 2, replayed | 1 |
| `stops` nothing | the Bolt does no damage | 0, OK | 1 |
| `shapes` rooms | seat 2 never sees the second door open | 0, OK | 1 |
| `modes` cancel-charm | the library never goes down | 0, OK | 1 |
| `spent` mutavault | seat 2 sees it stay a creature | 0, OK | 1 |
| `modes` cancel-charm | the worker dies in mid-game | 2, replayed | 1, "the game stopped" |
| `leyline` (its own worker) | the worker dies in mid-game | 0, OK | 1 |
| `lab.py`'s order | 25 stand-in games and 6 planted scripts | - | all judged right (`check-lab-verdicts.py`) |
| `kinds` | no type line; an unknown kind | 0 | 1 |
| `snapshot-first` | a question with only a label to know its card by | 0 | 1 |
| `hidden-hands` | an opponent's hand card as an option's object; in a label's text | 0 | 1 |
| group recipe `ST-EXERT` | a second attacker who isn't there | PASS | WRONG |
| group recipe `SA-DAMAGE-RULE` | the Bears told to block an Ornithopter | PASS | WRONG |
| group recipe `SA-BLOCK-EXTRA` | the second blocker isn't there | 2, replayed | 1, names the blocker |
| group recipe `KW-ONE-OFF` | the old answer, "Panglacial" | PASS | WRONG |
| group recipe `DUR-PERMANENT` | white changed to blue, not red | PASS on Craw Wurm, where nothing changed | WRONG |
| `worked-cards --defects` | the worker can't start | 0, "still there" | 1 |
| `worked-cards` | one unknown game beside a real one | 0 | 1 |
| `pick-representatives --batch 0` | - | every batch | 1 |
| deltas, jumps, wire, doc-refs, version-watch | an empty folder | 0 | 1 |
| `check-skips.sh` | DeckListTest skipped whole (20 of 20); OtherTest 3 of 3; no results | 0 on the first and last | 1, each named |
| `SessionMaintenanceTest` | the sweep's failure let out | passed | fails |
| `look.test.ts` | a gold `:hover` in the battlefield sheet | passed | fails |
| `fixes0184.test.tsx` | the ability doesn't move | passed | fails |
| touch map | a change to the groups-3 deck | 0 specs | 5 specs |
| CI's Lab step | stand-in scripts: one inconclusive, one wrong | replay only in the log | replay in the summary; wrong not replayed; step fails |

## Runs

Against the worker built from this branch's base, on the owner's PC (Forge 2.0.16 without patch 0003):

- All 96 Lab names as they were: OK but for `cost-forms`' rd-001 and rd-001-block, which need patch 0003. CI has it.
- The changed scripts, every name but groups-2 to 5 in one run: the same result. Three failed first and were test errors:
  `shapes` rooms stopped on seat 1's board before seat 2's had come; `concede` and `unreachable` expect a
  refusal and now say so. `modes`, `quiet-reports`, `shapes` and `concede` were played whole again after their last edit.
- All 375 group recipes with strict steps: 375 PASS, so no other step was matching nothing. Evidence recorded,
  `evidence.py --check --shots` OK, and every group recipe's credited witness found in its trace.
- `worked-cards`: every game CI plays is right; the 11 recorded defects are still there.
- No strengthened check failed on today's game.

## What is left

- `match-away-before-start.spec.ts` still runs nowhere: it needs a server with a one-minute away time, and CI
  and the local stacks use ten. The server tests cover the rule; the screen is unproven.
- `DeckImportTest`, `Words0114ImportTest` and `DeckApiTest` still skip whole in CI: they need the owner's
  real deck export.
- The changed `KW-ONE-OFF` and `DUR-PERMANENT` recipes were played in the Lab only. Their browser half (shots,
  by hand) was not played again, and the shots on record are the ones taken before.
- `check-integrity.py`'s saved baseline is said to name an old Deck Builder commit, so it should report WRONG
  until someone records it again (`--record`). Not run here: it reads the other project.
