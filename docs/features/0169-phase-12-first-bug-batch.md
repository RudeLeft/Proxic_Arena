# 0169 — Phase 12, the first bug batch (B1-B7)

**Status:** **Approved by the owner 2026-12-09 (by prompt)**, Phase 12 Canvas 3 v1
(`local/notes/phase-12/canvases/canvas-3-first-bugs.html`), Decision 17: "B1, B2, B3, B4, B5, B6 and
B7, all chosen." Part of Phase 12 (Battlefield Standardization; Decision 13: bugs first). The scope
is exactly these seven, as drawn on the canvas; nothing else changes.
**Built:** 2026-12-09, on branch `p12-bugs` (from main 1db9d90c, 1.91.1); not pushed, not released. *(2026-12-17, a documentation check: released in 1.92.0.)*
**Follows:** Phase 12 Gate 2 (`docs/history/phases/phase-12/PHASE_12_GATE_2.md` section 6, the findings F-SCR-02,
F-SCR-04, F-SCR-05, F-SCR-06 in `docs/history/phases/phase-12/inventory/on-screen.md`, Finding 3 in
`docs/history/phases/phase-12/PHASE_12_DISCOVERY.md`); specs 0030 and 0034 (the turn head's words), 0113 (W1-351,
W1-014), 0057 (`alternativeCostLine`), 0088 (reports that stay), 0104 (Q1 A: a required choice with
one candidate is still asked), 0129 (the countered-line note).

## What the player sees

Seven things that were simply wrong (Decision 4: one answer each):

| # | Bug | Today (1.91.1) | The fix | Evidence |
|---|---|---|---|---|
| B1 | Turn head clipped | The waiting seat's ladder head reads "TURN 2  YOUR OPPONENT'S T": "Your opponent's turn" (spec 0113, W1-351) does not fit the line at 1920x1080 and is cut with no sign. | The approved words (specs 0030 and 0034, owner 2026-10-29): "Your turn" / "Opponent's turn". A spectator still sees "<name>'s turn" or "Their turn". | F-SCR-06; `shots/E-turn-header-host-theirs.png` before, `shots/0169/B1-turn-header-*-theirs.png` after |
| B2 | A countered spell's line can go missing from the play log | `PlayLog.countered` peeks the top of the stack while something resolves; with an empty stack the peek throws (NullPointerException, about twice a game in `scripts/play-a-game.py`), the whole move is dropped from the log and the error fills the server log. | An empty stack while resolving is "not countered": no peek, nothing thrown. The countered line is written as before when another card's spell or ability is on top. | spec 0129's note; `FirstBugBatch0169Test`; a real game (below) |
| B3 | Cast row shows no mana cost on about 215 spells with an extra cost | `MatchController.costOf` took Forge's cost text, which for a spell is only the extra part ("As an additional cost to cast this spell, sacrifice an artifact or creature."); `describe` then dropped the words as a repeat, so Deadly Dispute's row read the rules text and no cost. | For a spell, the cost shown is its mana cost; the extra cost stays in the words after it. Checked first on a flashback cast (Think Twice, {2}{U}) and an escape cast (Cling to Dust, {3}{B} with the exile part in the words). | backlog (canvas 2026-11-29); `FirstBugBatch0169Test`; `shots/0169/B3-deadly-dispute-*.png` |
| B4 | A report window covers the "You won" banner | A report left open stays through later turns (spec 0088) and is drawn (29000) over the result banner (in the top layer, 15000), hiding its buttons. | When the game ends, any open report closes (it is still in the play log), and the top layer rises above the report windows, the casting card and the question windows while the banner is on it; the close-ups stay above it. | F-SCR-02; `shots/W-054-game-over-guest.png` before, `shots/0169/B4-game-over-*.png` after |
| B5 | Equip asks a second, empty question | After "Attach to a creature you control" is answered on the board, Forge's attach effect asks "which one" again over the target already chosen (its own human controller takes a lone required candidate silently; the worker does not, spec 0104 Q1 A), so a general bubble "Choose one / Choose / Only these can be chosen. The line above says why." with no option and no button was drawn until the same card was clicked again. | One ask: a required choice whose one candidate is a target this very ability already holds is answered by that click (`answeredByTheTargetClick`). Everything else is asked as before: a choice from a hand, an edict, an optional choice, a candidate the ability did not target. | F-SCR-04, F-WIN-22; `shots/W-other-chooseSingleEntityForEffect-host-crop.png` before, `shots/0169/B5-equip-after-target-click-host.png` after |
| B6 | Mode bubble's hint not true | "The card does the mode you pick. If you can pass, passing means no more modes." (spec 0113, W1-014) is shown even when the mode must be chosen (Abrade's first). | The passing sentence only when passing is possible (the question's `mandatory` flag, which the worker sets per round: the first `min` modes cannot be declined); a mode that must be chosen gets "The card does the mode you pick." | F-SCR-05; `shots/W-025-mode-choice-host.png` before, `shots/0169/B6-abrade-mode-host.png` after |
| B7 | `scripts/check-integrity.py` cannot run from a fresh worktree (tool only) | It looked for `spikes/forge-phase0a/forge-upstream` (only the main checkout has it, and that copy is one release behind the pin) and hashed the working copy's bytes of the Test Deck files, which differ by line endings between checkouts (CRLF on a Windows checkout, LF in a worktree). | It takes the Forge tree from `--forge <path>`, else `PROXIC_FORGE_SRC`, else the first of the spike's clone and `local/forge-2.0.16-src` (in this checkout, then in the main one) whose HEAD is the pin; hashes the committed bytes (`git show HEAD:<path>`); finds the Deck Builder sibling beside the main checkout; and lists the approved patches in `forge_patches/` by name. `--record` writes the same hashes. | Finding 3; the runs below |

## Decided here (not by the owner)

- **B1:** spec 0113's W1-351 lengthened the words to "Your opponent's turn" (a missing article) a
  month after the owner chose "Opponent's turn"; Decision 17 settles it for the approved words, and
  the W1-351 row carries a dated note. No stylesheet change: the head keeps its one line, and the
  words fit it (measured below).
- **B3:** the mana cost is the spell's own pay costs' mana when it has one (`Cost.hasManaCost`), which
  is also what a flashback or escape cast carries; else the face's mana cost (the fallback that was
  already there). Forge's sentence for the extra cost is kept as it is ("As an additional cost to cast
  this spell, ..."); no player-facing words change. Activated abilities keep Forge's whole cost line.
- **B4:** no new layer and no restructuring (that is Gate 4): one state on one box, `.bf-top.bf-top-over`
  (30500) while the banner is drawn, set by the Board's `topRaised` prop. It is above the report
  windows (29000), the replay (28000), the casting card (25000) and the question windows (30000), and
  under the Report dialog's anchor (31000), the chat (35000) and the close-ups (40000). The report is
  not drawn once the game is over (`reveal` is null while `finished`), and stays closed when the banner
  is put aside; the worker is not told (the game is over).
- **B5:** fixed in the worker, not the page: the page keeps drawing a general bubble for any question
  with board-only answers, so a board click can still answer it; the second ask simply no longer
  reaches it. The shortcut is deliberately narrower than Forge's own (which takes any lone required
  candidate): only a candidate the same ability already targets.
- **B6:** `hintFor(kind, options, mandatory)` and `plainHint(...)` take the flag; every call passes
  `decision.mandatory`. Only the mode hint reads it.
- **B7:** the recorded baseline (`docs/testing/evidence/p6-bm-integrity.json`) is re-recorded with the
  committed bytes' hashes (the old file held a CRLF working copy's) and the Deck Builder's current
  HEAD. The patch line is a listing, not a check (the patch rules are `forge_patches/README.md`'s).

## Scope

In: `frontend/src/battlefield/GameScreen.tsx` (`StepLadderView`'s `whose`, the `reveal` guard, the
`topRaised` prop, the hint calls), `Board.tsx` (`topRaised`), `game.css` (`.bf-top-over`),
`QuestionWindows.tsx` (`plainHint`), `frontend/src/matchText.tsx` (`hintFor`);
`forge-worker/.../game/PlayLog.java` (`countered`), `MatchController.java` (`costOf`, `faceManaCost`,
`chooseOne`, `answeredByTheTargetClick`); `scripts/check-integrity.py` and its baseline;
`frontend/e2e/match-attachments.spec.ts` (the B5 assertion). Out: every other window, word and layer
(Gates 3 to 7); `docs/history/phases/phase-12/` (kept by the coordinator); Forge (read-only).

## Rules and boundaries

AGENTS VEND-001 (no Forge edit), ARCH-002 (B5 decides no legality: Forge chose the candidate list and
the target), UI-006 (measured at 1920x1080), EVID-006 (no line numbers), TEST-004 (every test shown
to bite), TEST-011 (code and eyes), TEST-012 (B5's real click is `match-attachments`), Phase 11's
numbers (the compare below), Phase 12 Decision 10 (no card moves here: no jump check).

## Acceptance tests

- **F-0169-A** (B1, unit `fixes0169screen.test.tsx` "the turn head reads the approved words"): the
  real game screen shows "Your turn" to the active seat and "Opponent's turn" to the other, from both
  seats' pages; `wording0113b.test.tsx` (W1-351) pins the same words; the spectator's "Their turn"
  is unchanged (W1-353). Real screen: `B1-turn-header-*-theirs.png`, the head's `scrollWidth` within
  its `clientWidth`.
- **F-0169-B** (B2, worker `FirstBugBatch0169Test.anEmptyStackWhileResolvingIsNotCounteredAndDoesNotThrow`):
  a real `Game` whose stack is flagged resolving and empty: `countered` is false and throws nothing
  (before: NullPointerException from `MagicStack.peekAbility`). Real game: a scripted Lab game
  (Bob's Lightning Bolts, Alice's Counterspell) writes "[Lightning Bolt] was countered" to both seats
  and the worker log has no "play log skipped" line.
- **F-0169-C** (B3, worker `FirstBugBatch0169Test`, three tests): Deadly Dispute {1}{B}, Village
  Rites {B}, Tormenting Voice {1}{R}, Lightning Bolt {R}, Fireball {X}{R} from `costOf`; Bonesplitter's
  equip keeps "{1}"; Think Twice's flashback cast {2}{U} and Cling to Dust's escape cast {3}{B} (built
  by `GameActionUtil.getAlternativeCosts` from the graveyard of a real game) with the exile part in the
  words. Real screen: `B3-deadly-dispute-*.png`, the row "Deadly Dispute · {1}{B} · As an additional
  cost ...".
- **F-0169-D** (B4, unit `fixes0169screen.test.tsx`, two tests): a report open from an earlier turn
  is gone when the game ends, the top layer carries `bf-top-over` with the banner inside it, the
  worker's re-sent report stays closed, and "Look at the board" puts the layer back without the
  report. Real screen: `B4-game-over-*.png`; `elementFromPoint` at the middle of "Back to the room"
  and "Look at the board" hits those buttons.
- **F-0169-E** (B5, worker `FirstBugBatch0169Test.theAttachEffectsSecondAskIsAnsweredByTheTargetClick`
  and browser `match-attachments.spec.ts`): Bonesplitter's equip with Raging Goblin as its target
  answers a lone required candidate that is that Goblin, and not another Goblin, an optional choice,
  two candidates, a spell with no targets or a null ability; the real-click equip game never shows a
  `chooseSingleEntityForEffect` question. Real screen: `B5-equip-after-target-click-host.png`.
- **F-0169-F** (B6, unit `fixes0169screen.test.tsx` "the mode hint"): `hintFor("chooseModeForAbility",
  n, true)` is the first sentence alone, `false` the whole W1-014 line, and `plainHint` the same; other
  kinds do not change with the flag. Real screen: `B6-abrade-mode-host*.png`.
- **F-0169-G** (B7, RUN): `python -I scripts/check-integrity.py` passes in the worktree and, rooted at
  the main checkout with this branch's pin, baseline and patch list, picks `local/forge-2.0.16-src`
  past the stale spike clone and passes; `--record` writes the committed-bytes hashes; `--forge`
  pointed at the stale clone reports it WRONG.

## As built (2026-12-09, branch p12-bugs) -- what was built, not a change to the spec

"RUN" = run here on this tree; "SOURCE" = read from the code; "THINK" = my reading (EVID-001).
Screenshots in `local/notes/phase-12/shots/0169/` (the owner's PC, Decision 14).

**Where the fixes are (SOURCE).** B1 `GameScreen.tsx` `StepLadderView` (`whose`); B2
`PlayLog.java` `countered` (now package-private for its test); B3 `MatchController.java` `costOf`
(static) and `faceManaCost`; B4 `GameScreen.tsx` (`reveal` while `finished`, the Board's `topRaised`
prop), `Board.tsx` (`topRaised`, the `bf-top-over` class), `game.css` (`.bf-top.bf-top-over`); B5
`MatchController.java` `chooseOne` and `answeredByTheTargetClick`; B6 `matchText.tsx` `hintFor`,
`QuestionWindows.tsx` `plainHint` and every call site (`GameScreen.tsx` `QuestionBar`,
`QuestionWindows.tsx` `TableQuestionWindow`, `ChoiceWindow`, `ListTray`); B7
`scripts/check-integrity.py` and `docs/testing/evidence/p6-bm-integrity.json`.
*(2026-12-21, a documentation check: three of these names have since gone. B4's `topRaised` /
`.bf-top-over` state became the game-state layer, `.bf-gamestate`, in spec 0170; `QuestionBar` was
removed in spec 0222; B1's words live in `GameScreen.tsx` `TurnBarView` since spec 0250 replaced
`StepLadderView`. The fixes themselves stand.)*

**Tests (RUN).** Frontend: `tsc -b`, `eslint .`, prettier clean; vitest 186 files, 2,447 tests passed
(`fixes0169screen.test.tsx` new, 4 tests; `wording0113b.test.tsx` W1-351 updated). Worker: `mvn -o -B
package` with JDK 25.0.5.1 and the pinned resources, 337 tests, 0 failures (`FirstBugBatch0169Test`
new, 5 tests; the jar built from it is the one the games below ran). `scripts/check-wording.py
--source` 0 hits; `check-doc-refs.py` OK; `check-software-index.py` OK (no version changed). No
Kotlin changed (no detekt run).

**The tests bite (TEST-004, RUN).** Page: with `const reveal = latestReveal` restored, F-0169-D's
two tests failed ("expected null"); with the `bf-top-over` class not set, its first failed; with
`hintFor` ignoring the flag, F-0169-F failed; each passed again with the fix. Worker, the three fixes
undone at once: `anEmptyStackWhileResolvingIsNotCounteredAndDoesNotThrow` threw the same
NullPointerException as the server log ("peekFirst() is null"), `aSpellWithAnAdditionalCostShowsItsManaCost`
got "As an additional cost to cast this spell, sacrifice an artifact or creature." for {1}{B},
`flashbackAndEscapeCastsShowTheirOwnCost` got "As an additional cost to cast this spell, exile five
other cards from your graveyard." for Cling to Dust's {3}{B} (so the escape cast had the same bug;
Think Twice's flashback {2}{U} was right before and after), and
`theAttachEffectsSecondAskIsAnsweredByTheTargetClick` got false; all five pass with the fixes.

**Real games (RUN, this branch's worker jar, forge-2.0.16 resources).**
- B2: a scratch Lab game (Alice: Islands and Counterspells; Bob: Mountains and Lightning Bolts;
  policy: Bob bolts Alice on his turn, Alice counters a Bolt with two Islands up), 17 turns, three
  Bolts, one countered. Both seats' play logs carry "Alice cast [Counterspell] targeting Bob's
  [Lightning Bolt]" then "[Lightning Bolt] was countered"; the worker's own log has no "play log
  skipped" or "peekFirst" line. `scripts/play-a-game.py ... play black` (Village Rites, Diabolic
  Edict; 1,100+ decisions): no exception lines at all (spec 0129 saw two such lines a game on this
  script).
- B1, B3, B4, B5, B6: one dealt two-seat game on stack B (rebuilt from this branch, Chromium
  1920x1080, a throw-away deck of Mountains, Swamps, Islands, Raging Goblin, Bonesplitter, Deadly
  Dispute, Abrade, Opt and Negate built with `scripts/make-ci-deck.mjs`), driven by a scratch
  Playwright spec (not committed). What the pictures show, read by eye:
  - `B1-turn-header-host-theirs-crop.png` / `-guest-`: "TURN 1  OPPONENT'S TURN" and "TURN 2
    OPPONENT'S TURN", whole, on the waiting seat of each page; the head's `scrollWidth` is within its
    `clientWidth` on both (the before, `E-turn-header-host-theirs.png`: "TURN 2  YOUR OPPONENT'S T").
  - `B3-deadly-dispute-row-host-crop.png`: the row "{1}{B} · As an additional cost to cast this
    spell, sacrifice an artifact or creature. Draw two cards and create a Treasure token. ..." (the
    name is the row's hidden text; the list in `B3-deadly-dispute-list-host.png`, turn 4, with Abrade's
    "{1}{R} · Choose one — ..." beside it).
  - `B5-equip-after-target-click-host.png`: after the Goblin was clicked for "Attach to a creature you
    control", the next thing on screen is the payment bubble "Pay {1} to equip a creature with
    Bonesplitter" with "Still to pay"; no "Choose one / Choose" bubble, and no
    `chooseSingleEntityForEffect` question reached either page in the whole game (the spec watched
    for one on every pass).
  - `B6-abrade-mode-host-crop.png`: "Choose a mode / Choose a mode for Abrade. / The card does the
    mode you pick." and the two modes; no sentence about passing (the worker sends the first mode as
    mandatory).
  - `B4-report-open-host.png`: Pat's Opt report ("Pat scried 1 and kept it on top.") open on the
    host's table from turn 3. Then Pat conceded on turn 6: `B4-game-over-host.png` shows "YOU WON /
    Pat conceded · Turn 6" with "BACK TO THE ROOM" and "LOOK AT THE BOARD" and no report window;
    `elementsFromPoint` at the middle of each button, once the banner had faded in, returns that
    button first; `.gs-reveal` count 0; `.bf-top.bf-top-over` count 1. `B4-game-over-guest.png`:
    "RUDELEFT WON / You conceded · Turn 6" (the before: `W-054-game-over-guest.png`).
- B5's real click, `frontend/e2e/match-attachments.spec.ts` on stack B, now asserting on every pass
  that no `chooseSingleEntityForEffect` question is on the asked page: 1 passed (1.4 min): the host equipped Bonesplitter, reconfigured Rabbit Battery and pacified the Bears with the assertion holding on every pass.

**B7 (RUN).** In the worktree, before re-recording: WRONG for the Deck Builder HEAD (it has moved
since the baseline) and both Test Deck files (the baseline held a CRLF working copy's hashes), OK for
Forge HEAD 583714b8 in `local/forge-2.0.16-src` and the tree. After `--record`: every line OK, and
"Patches: 0001 recorded in forge_patches/". Rooted at the main checkout (the script run read-only
with ROOT there and this branch's pin, baseline and patch list, which is what main will hold once
merged): it skips the main checkout's `spikes/forge-phase0a/forge-upstream` (HEAD 4ec5f1a2,
forge-2.0.15, with modified adventure files) for `local/forge-2.0.16-src` and every line is OK.
`--forge` pointed at that spike clone reports its tree WRONG. Note: the main checkout itself is at
6b4df553 (2026-11-27), behind origin/main, with its own pin still 2.0.15; not touched here.

**Phase 11 (RUN).** `node ci/measure.mjs touched --files <the five battlefield files> --runs 3`
on stack B, compared with `local/notes/phase-12/baseline/1.91.1-stack-b`:

the four board measures the touch map names (redraw-bench, redraw-game, repaint, busy-board),
3 runs each, medians against the baseline's; the full summaries are in the session's scratchpad
(`p0169-after/<measure>/summary.md`), not committed.

| Measure | Numbers compared | Beyond ±10% | What they are |
|---|---|---|---|
| redraw-bench | 100 | 4 | style ms per update on the idle and 40-card scenes (5.5 vs 9.0, 4.3 vs 4.8 ms), script ms on the 4x idle scene (8.6 vs 7.1), one worst frame at 4x (83 vs 67 ms: one 60 Hz frame). Renders, commits and app ms per update: within 10% everywhere. |
| redraw-game | 98 | 20 | all in style ms, frame worst/p95 (one-frame steps at 4x: 83 vs 67, 133 vs 100 ms) and per-second rates; renders per update and app ms per update at 4x cast are lower (23.9 vs 27.0; 7.0 vs 7.9), none higher by more than 10%; the wire numbers unchanged. |
| repaint | 48 | 4 | `layerMemKb` (the baseline recorded 0 for it, so no comparison) and paints per update on the 100-card combat scene, lower (45.6 vs 51.6). Painted area unchanged. |
| busy-board | 84 | 9 | all on the two 4x idle scenes, where the baseline counted 3 renders of 1 update and this run counted 0 of 0 (an idle scene with nothing to update: per-update numbers over a count of zero). The busy scenes: renders 19.8-20.8 per update both sides, app ms 11-15 at 4x both sides, within 10%. |

Reading (THINK): nothing here changes what a board update draws (B1 and B6 are words in elements
already drawn; B4 adds a class only once the game is over; B3 and B5 are the worker's), and no
render, commit or app-ms-per-update number rose beyond 10% on a scene with updates; the numbers
outside the band are style and frame timings that the baseline's own three runs already spread
("39 numbers outside ±10%" within the baseline's busy-board runs), and idle scenes with no update to
divide by. No Phase 11 budget is exceeded (frame p95 at 4x stays 16.8 ms on every bench scene).

**Not done, or open.**
- No jump check: nothing here moves a card (Decision 10).
- Firefox and WebKit not run (CI's other-engines job covers none of these places).
- B5's fix is in the worker; the page still draws its general bubble for any question whose answers
  are all on the board. Whether such a bubble should be drawn at all is Gate 5's (words) and Gate
  6's (clicks), not changed here.
- The scratch Playwright spec and deck used for the pictures are not committed (they live in the
  session's scratchpad); the committed real-click check for B5 is `match-attachments`.

## Amendments

### Amendment 1 (2026-12-09, owner, by prompt, Canvas 5 v1 option C; Decision 23) -- a choose-one bubble says what the card says

**Owner:** "I like C it follows what is on the card. We should make that a rule. Keep in mind some
choices may be confusing and we may want a sentence or two to better explain the choices but i think
for this it should be a simple choice."

**What changed (SOURCE).**
- **The title is the card's own header**, derived from how many modes the game asks for (the
  question's `arrange.modes.min` and `.num`, against the number offered), never the word "mode":
  `matchText.tsx` `modesHeading(min, num, offered)` --

  | min / num / offered | Header |
  |---|---|
  | any / 1 | Choose one |
  | min = num (2, 3, ...) | Choose two, Choose three, ... |
  | 1 / 2 | Choose one or both |
  | 0 / n, n below the number offered | Choose up to two (three, ...) |
  | 0 / n, n at least the number offered | Choose any number |
  | 1 / n, n at least the number offered | Choose one or more |
  | otherwise | Choose two to four (min to num) |

  `headingOf(decision)` gives it to the game screen for every `chooseModeForAbility` question (the
  general bubble: `GameScreen.tsx` `questionWindow`'s heading and `QuestionBar`'s); the several-modes
  window (`DiceWindows.tsx` `ModesWindow`, `modesTitle`) now builds its title on the same header, keeping
  its "(one chosen)" count and the paw-print form ("Choose modes: 3 of 5 paw prints used").
  `headingFor("chooseModeForAbility")` falls back to "Choose one" (it was "Choose a mode").
- **No sentence under the title.** The game's prompt ("Choose a mode for Abrade.", "Choose another
  mode for X, or pass to take no more.") is not drawn for a mode question: `matchText.tsx`
  `promptOf(decision)` is null for the kind, and every place that drew `decision.prompt` under a
  question's title reads it (`QuestionWindows.tsx` `TableQuestionWindow`, `ChoiceWindow`;
  `GameScreen.tsx` `QuestionBar`). The worker's prompt is unchanged (it still reaches the page and
  a screen reader's `aria-label` is untouched).
- **No hint for a choice that must be made.** `hintFor("chooseModeForAbility", n, true)` is "" (the
  page draws no hint paragraph when the hint is empty); B6's rule stays: when passing is possible the
  hint is the one pass sentence, reworded without "mode": "You may pass: then no option is chosen."
  (The former "If you can pass, passing means no more modes." could not be kept without the word.)
- **The hint hook.** Where a card's choices need a sentence or two (the owner's reservation), it
  goes in `hintFor`'s `chooseModeForAbility` case (per kind) or beside `headingOf` (per card), each
  with its own canvas; none is invented here, so the plain form is what every modal card gets.

**Scope.** `frontend/src/matchText.tsx`, `battlefield/GameScreen.tsx`, `QuestionWindows.tsx`,
`DiceWindows.tsx`; tests `fixes0169screen.test.tsx` (F-0169-F updated, F-0169-H new),
`wording0113a.test.tsx` (W1-014's hint: now the Amendment's words; spec 0113's table row is history
of what it was). Not changed: the worker's prompts and the several-modes window's layout.

**Acceptance test F-0169-H** (unit, `fixes0169screen.test.tsx`): `modesHeading` gives every header
in the table above and never contains "mode"; `headingOf` / `promptOf` give "Choose one" and null for
Abrade's question, "Choose two" for a two-mode one, and leave a target question's prompt and heading
alone; on the real game screen a `chooseModeForAbility` question (Abrade, mandatory) is titled
"Choose one" with its two options, no `.decision-prompt` line, and no "mode" or "pass" anywhere in
the window. Real screen (stack C, 1920x1080): `local/notes/phase-12/shots/0169/B6a-abrade-choose-one-host(-crop).png`
and `B6a-kolaghan-choose-two-host(-crop).png` (Kolaghan's Command: "Choose two").

**As built (RUN).** Frontend `tsc -b`, `eslint .`, prettier clean; vitest 186 files, 2,450 tests
passed (F-0169-H's three tests new; F-0169-F and W1-014's hint test updated); `check-wording.py
--source` 0 hits; `check-doc-refs.py` OK. Stack C rebuilt from this branch (port 8082; stack B not
touched) and one dealt game played by a scratch Playwright spec (the Amendment's deck: the first batch's
plus Kolaghan's Command): `B6a-abrade-choose-one-host-crop.png` reads "ABRADE / Choose one" and the two
modes, nothing else (the DOM dumped by the spec: title, the two option buttons, Peek; no
`.decision-prompt`, no paragraph under the title -- the first run showed an empty `gs-win-prompt`
paragraph from the table window's unconditional hint line, now guarded);
`B6a-kolaghan-choose-two-host-crop.png` reads "KOLAGHAN'S COMMAND / Choose two" over the three modes
the game offered (no creature card in the graveyard, so three), with "Pick two more". No "mode" or
"pass" in either window (the spec asserted it). Not seen on a real screen: "Choose one or both",
"Choose up to two", "Choose any number", "Choose one or more" (unit-tested only); an optional
choose-one question with its new pass sentence (none in this deck).

*(2026-12-22, a documentation check: the `aria-label` it left untouched went with every other screen-reader piece in spec 0260 item 4 (Decision 125, AGENTS TEST-014); nothing on the screen changed.)*
