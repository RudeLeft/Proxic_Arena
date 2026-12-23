# Gate 5 proposal: how the game talks (channels and words)

*A dated proposal, kept as it was written. What the owner approved is `../PHASE_12_APPROVED_STANDARDS.md` Standard 3, with its Decisions. (2026-12-22, a documentation check.)*

Phase 12, Gate 5, communication standard (master prompt section 5) and language standard (section 6).
Written 2026-12-10 from main at 1.94.0 (spec 0171 released). A proposal only: nothing here is
approved and nothing in the game changes until the owner answers on the Gate 5 canvas (next canvas
number: Canvas 9; master prompt 11B; Decisions 1, 3, 4, 7, 13).

Sources: the Gate 2 inventory `inventory/windows-and-messages.md` (components W-001..W-080,
findings F-WIN-01..27, the 1,413-row text list and its JSON twin), the real-screen check
`inventory/on-screen.md`, the state inventory `inventory/card-and-player-state.md`, Decisions 7,
17, 23-28, and the code as it is at 1.94.0. Gate 2's lists are not repeated here; this file builds on
them and re-checks them against the code that moved in specs 0169-0171.

Labels, as in Gate 2: **SOURCE** = read in the code; **RUN** = a search or script run for this
proposal; **THINK** = my judgement or inference, not checked on screen. Code is named only in the
evidence columns, by file and function.

## What changed since Gate 2 (re-check, RUN + SOURCE)

- RUN: of the 1,413 Gate 2 text rows, 1,389 are still in the code word for word. The 24 that are not
  are rows Gate 2 wrote by hand in a summary form (for example "Yes to all {N}", now
  "Yes to all {numberWord(copies)}"), plus three real changes: "Your opponent's turn" became
  "Opponent's turn" (Decision 17, B1); the mode hint became "You may pass: then no option is
  chosen." only when passing is possible (B6); the choose-one bubble lost its prompt line
  (Decision 23, `promptOf`).
- SOURCE: the worker has **31 report kinds** (`ActionReports.java` `Kind`), not the 28 Gate 2
  counted: Gate 2 left out CHOICE, EMPTY_LOOK and ANTE, which are reports too.
- SOURCE: spec 0109 item 7 (owner, canvas "7" option A, 2026-11-20) already gives **no window** to
  a bounce, return, counter or control report when the arrow pointed at the card, it landed in
  sight and nothing was hidden (`ActionReports.java` `quiet`, `mayBeQuiet`). The play log keeps its
  line. This is the owner's own precedent for "the board already showed it".
- SOURCE + RUN (screenshot `W-010-yes-host-crop.png`): the yes/no title is
  "Use Boggart Shenanigans's triggered ability?". Gate 2's W-010 row says it becomes
  "Use Boggart Shenanigans?": that branch of `triggers.ts` `confirmTitle` no longer matches anything
  since the worker's wording changed (spec 0113 W1-215, `MatchController.java` `confirmTrigger`). It
  is dead code.
- SOURCE: Standard 2 (spec 0171) moved CLOSE to the outlined gold button and the WHO line to gold
  (`report-window-guest.png` in `shots/0171/`); nothing in the words moved.

---

## 1. Channel table

The five levels (master prompt section 5): **L1** persistent indicator (on the card or plate),
**L2** on demand (close-up, hover, pop-out, play log), **L3** non-blocking event (motion, arrow,
brief notice, log line), **L4** direct board interaction (highlight + a short instruction),
**L5** decision window.

Two facts hold for every report row (SOURCE): a report never stops the game. It sits at the
"report windows" layer under every decision window (Standard 1, layer 17), the game goes on while
it is open, and it waits only for its own CLOSE (`RevealTray.tsx` `RevealTray`, `ReportBody`). Up
to three older reports fold into rows above the newest (`reports.ts` `openReports`, `ROWS`). So
"needs a click to close" in the table means a click to tidy the screen, not a click the rules wait for.

Who sees it comes from `ActionReports.java` `tells`; "everyone but the chooser" is its default.

The "proposed" column is written for direction **B** (recommended, see 1.2). Verdicts:
keep, simplify, consolidate, replace with board, remove (to log), justified exception (a window that
stays and waits for CLOSE).

### 1.1 The table

**Reports made by the worker (31 kinds, some split by case)**

| # | Report | Event (real card) | Who sees it | Click to close | Board already shows it? | Hidden information? | Today | Proposed | Verdict | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| R01 | SEARCH | Bob casts Demonic Tutor / Rampant Growth | everyone but Bob | yes | partly: a land arriving; a card to hand is only the hand count going up | the found card is a back unless the reader may know it; a shuffle | report window | L3 log line; a window only when the reader was shown a card | simplify | SOURCE `ActionReports.java` `kindOf`, `sentence`, `tells` |
| R02 | DIG | Bob casts Impulse (looks at four, takes one) | everyone but Bob | yes | the hand count; the rest going to the bottom is not shown | backs unless shown | report window | L3 log line; window only when cards were revealed | simplify | SOURCE as R01 |
| R03 | REVEAL_TOP | the top cards are revealed (Goblin Ringleader's four) | everyone but the chooser | yes | no: the faces are shown only here | yes, made public for a moment | report window | window kept | justified exception | SOURCE `sentence`, `Causes.java` `revealed` |
| R04 | REORDER | Bob uses Sensei's Divining Top | everyone but Bob | yes | nothing to see | no (nothing is shown) | report window | L3 log line | remove (to log) | SOURCE `reorderWords` |
| R05 | SCRY | Bob casts Opt in Alice's end step | everyone but Bob | yes | nothing; the bottom count is public | no | report window (stays across turns, spec 0088) | L3 log line ("Bob scried 1: on top.") | remove (to log) | SOURCE `scryWords`, `reports.ts` |
| R06 | SURVEIL | Bob surveils 2 | everyone but Bob | yes | yes: cards flying to the graveyard | no | report window | L3 log line + the graveyard flight | remove (to log) | SOURCE `surveilWords` |
| R07 | PUT_BACK | Bob casts Brainstorm | everyone but Bob | yes | the hand count | no (backs) | report window | L3 log line | remove (to log) | SOURCE `sentence` PUT_BACK |
| R08 | LOOK_HAND | Alice casts Peek on Bob | Bob (everyone but Alice) | yes | yes: the eye mark on each of Bob's hand cards ("Alice has seen it") | no | report window | L1 eye marks + L3 log line | replace with board | SOURCE `Board.tsx` `handCard`, `Sight.tsx` |
| R09 | CHOOSE_DISCARD | Alice casts Duress on Bob | Bob | yes | yes: Bob's card flies to his graveyard; eye marks | no | report window | L3 motion + log line | remove (to log) | SOURCE `sentence` CHOOSE_DISCARD |
| R10 | DISCARD | Alice casts Mind Rot; Bob chooses | Alice (the chooser is Bob) | yes | yes: two cards fly to Bob's graveyard | no (now public) | report window | L3 motion + log line | remove (to log) | SOURCE `tells` default, chooser rule |
| R11 | MILL | Bob mills three | everyone but the one who did it | yes | yes: the graveyard flight | no | report window | L3 | remove (to log) | SOURCE `toBoth`, `tells` |
| R12 | COUNTER | Alice counters Bob's Shock | everyone but Alice | yes (none when quiet) | yes: Counterspell's arrow, the Shock leaving the stack | no | window, or none when quiet (spec 0109) | L3: extend "quiet" to every counter | remove (to log) | SOURCE `quiet`, `mayBeQuiet` |
| R13 | RETURN | Bob casts Raise Dead | everyone but Bob | yes (none when quiet) | yes: the card flying graveyard to hand | no | window or quiet | L3 | remove (to log) | SOURCE as R12 |
| R14 | BOUNCE | Alice's Unsummon on Bob's creature; Evacuation | the card's owner, when the other did it | yes (none when quiet) | yes: the card flies to hand or library | no (face-down stays a back) | window or quiet | L3 | remove (to log) | SOURCE as R12, `bounced` |
| R15 | CYCLE | Bob cycles Forgotten Cave | everyone but Bob | yes | yes: the card to graveyard, the draw | no | report window | L3 | remove (to log) | SOURCE `sentence` CYCLE |
| R16 | CHOICE: coin flip | Bob's Krark's Thumb, Stitch in Time | everyone, the flipper too (owner 2026-11-12: luck, not a choice) | yes | no | no | report window with a coin picture | window kept | justified exception | SOURCE `showsValue`, `MatchController.java` `toldValue` |
| R17 | CHOICE: colour, name, type chosen | Voice of All (colour), Pithing Needle (name) | the other player | yes | no: the card does not show its chosen colour or name (state inventory, "Chosen name / type / colour: No") | no | report window | L1 a word on the card (Gate 7); until then the window stays | replace with board (after Gate 7) | SOURCE `toldValue`; `inventory/card-and-player-state.md` |
| R18 | CHOICE: other values | a pile (Fact or Fiction), a vote, a life bid, anything else in the engine's words | the other player | yes | no | no | report window | window kept | justified exception | SOURCE `valueWords`, `toldValue` fallback |
| R19 | EMPTY_LOOK | Alice looks at an empty hand or library | Alice only | yes | yes: the pile shows 0 | no | report window | L3 log line | remove (to log) | SOURCE `emptyLook`, `tells` |
| R20 | FIZZLE | Bob's Shock did nothing: its target was gone | both players, the caster too (spec 0079, owner Q4 A) | yes | partly: the fizzle mark; not why | no | report window | window kept | justified exception | SOURCE `fizzledWords`, `tells` FIZZLE; shot `0171/report-window-guest.png` |
| R21 | FIZZLE (unpaid trigger) | "Bob's Lightning Rift did nothing: they couldn't pay {1}." | both | yes | the trigger leaves the stack | no | report window | L3 log line (the payer chose not to pay) | remove (to log) | SOURCE `unpaid`, `unpaidSentence` |
| R22 | PHASE | Bob casts Teferi's Protection | everyone but Bob | yes | yes for the cards (the pale phased look); no for "life can't change" | no | report window | L1 phased look + log; window only while "life can't change" has no plate mark | replace with board (in part) | SOURCE `phasedWords`, `lifeWords`; state inventory row "life can't change: No" |
| R23 | EXTRA_TURN | Bob's Time Warp: "Extra turn: this is Bob's turn again." | everyone but the caster (owner 2026-11-15) | yes | no: the turn header looks like any turn | no | report window | window kept | justified exception | SOURCE `extraTurnWords`, `tells` |
| R24 | DUNGEON | Bob completes Tomb of Annihilation | the other player | yes | partly: the dungeon map in the status list | no | report window | L1 status list + log line | remove (to log) | SOURCE `sentence` DUNGEON, `playerMarks.tsx` `DungeonMap` |
| R25 | EXTRA_COMBAT | Aurelia: "Extra combat: Bob attacks again." | everyone but the caster | yes | no | no | report window | window kept | justified exception | SOURCE `extraCombatWords` |
| R26 | RESTART | Karn Liberated restarts the game | the other player | yes | no | no | report window | window kept | justified exception | SOURCE `restartWords` |
| R27 | RETARGET | Deflecting Swat moves your spell's target | that spell's controller only | yes | only by an arrow quietly moving | no | report window | window kept | justified exception | SOURCE `retargetWords`, `tells` |
| R28 | COUNTER_ABILITY | Stifle on your trigger | the ability's controller only | yes | the ability vanishes, nothing says why | no | report window | window kept | justified exception | SOURCE `abilityCounteredWords` |
| R29 | CONTROL | Mindslaver: "Bob is playing your turn." | the controlled player | yes | partly: the gold chain on the plate | no | report window | window kept (+ the chain) | justified exception | SOURCE `controlWords`, `GameScreen.tsx` `ControlChain` |
| R30 | END_TURN | Time Stop: "Bob ended the turn: the spells on the stack were exiled." | everyone but Bob | yes | spells vanish from the stack | no | report window | window kept | justified exception | SOURCE `endTurnWords` |
| R31 | SKIP | Fatespinner: "you skip your next combat." | everyone but the controller | yes | no, and nothing marks the skip when it happens | no | report window | window kept; a plate mark later (Gate 7) | justified exception | SOURCE `skipWords` comment "Forge says nothing when the turn or step is later skipped" |
| R32 | HAND_EXILE | Appetite for Brains: "Alice exiled your Hill Giant." | the hand's owner only | yes | yes: your own card flies out of your hand | no | report window | L3 motion + log line | remove (to log) | SOURCE `handExileWords` |
| R33 | TRAMPLE_KEPT | "Bob put all five on your Grizzly Bears; none trampled over." | the defending player only | yes | yes: the damage numbers on the blockers, none on you | no | report window | L3 | remove (to log) | SOURCE `trampleKeptWords` |
| R34 | ANTE | Contract from Below taken out before the game | that deck's owner | yes | no (never in the game) | no | report window | window kept | justified exception | SOURCE `anteRemoved`, `tells` ANTE |

**Reveals (shown in the same report window)**

| # | Reveal | Event | Who sees it | Click to close | Board shows it? | Hidden information? | Today | Proposed | Verdict | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| R35 | Reveal by an effect | "Revealed by Goblin Ringleader" | the players Forge showed it to; the revealer sees their own cards on the table instead (spec 0097 item 7) | yes | no | yes | report window | window kept | justified exception | SOURCE `Causes.java` `revealed`, `revealedBy`, `shownToAnother` |
| R36 | Reveal as a cost | "Pat revealed Llanowar Elves from their hand", why: "to cast Wren's Run Vanquisher..." | the other player | yes | no | yes | report window | window kept | justified exception | SOURCE `Causes.java` `Told` |
| R37 | A look for one seat | the top card shown to you alone | that seat | yes | partly: a known top card shows on the library (spec 0087) | yes (yours only) | report window | window kept | justified exception | SOURCE `shownToAnother` comment, `knownTop.tsx` |
| R38 | Your own reveal | your Goblin Ringleader's four, as the revealer | nobody (shown on the table) | n/a | yes | no | no window (spec 0097 item 7) | as today | keep | SOURCE `shownToAnother` |

**Small notices tied to card actions (F-WIN-16, re-checked: all still present, RUN)**

| # | Notice | Event | Who | Click to close | Board shows it? | Hidden? | Today | Proposed | Verdict | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| N01 | "{Card} can't go there. Still selected." | an attacker or blocker dropped on a place it can't go | actor | no | the card stays selected | no | red line beside the act button | L4, same place; words simplified | simplify | SOURCE `GameScreen.tsx` (`gs-combat-notice`) |
| N02 | "That attack breaks a rule: a creature must attack, or one can't attack alone. Change your attackers." | Forge refuses the attack | actor | no | no | no | red line | L4; say which rule and which card | simplify | SOURCE `CombatChoices.java` `attacksAccepted` |
| N03 | "Not allowed: {engine reason}" | Forge refuses a block | actor | no | no | no | red line, engine words after the colon | L4 in our words; engine words only as the fallback (section 3d) | simplify | SOURCE `CombatChoices.java` `blockRefused` |
| N04 | "Not now." + reason | a card that can't be used now is clicked | actor | no (click away) | no | no | line in the action pop-up | L2, as today | keep | SOURCE `GameScreen.tsx` `ActionPopup`; `WhyNot.java` |
| N05 | "Nothing to do with this card right now" | a card with nothing to do is clicked | actor | no (fades) | no | no | fading note above the card | one pattern with N04: "Not now: {reason}" in one place | consolidate | SOURCE `GameScreen.tsx` `NothingNote`; shot `0170/nothing-note-host.png` |
| N06 | "No card has that name." | name-a-card search finds nothing | actor | no | no | no | line in the name window | as today | keep | SOURCE `QuestionWindows.tsx` `NameWindow` |
| N07 | "Next: your Shock. Three on the stack." | something is on the stack | both | no | it is the stack's own label | no | stack caption | L1 | keep | SOURCE `Board.tsx` `stackCaption` |
| N08 | "Still to pay" | paying for a spell or ability | actor (and the other player for a visible cast) | no | it is the pip row's label | no | pill on the stack card | L1 | keep | SOURCE `Board.tsx` `OwePill` |
| N09 | "Reconnecting to the game…" and other table notices | connection trouble, page news | the player | yes or timed | no | no | site notice card at the top | as today (Standard 2 already restyled it) | keep | SOURCE `NoticeStack.tsx`, `GameScreen.tsx` `tableNotices` |

**The two acknowledgement windows (F-WIN-13)**

| # | Window | Event | Who | Click to close | Board shows it? | Hidden? | Today | Proposed | Verdict | Evidence |
|---|---|---|---|---|---|---|---|---|---|---|
| W1 | Pause window: "Bob's connection dropped" + one line + **OK** | the other player's connection drops | the waiting player | yes (OK) | yes: the act button says "The game is paused" and the plate shows "Away · 2 min" | no | window pointing at the plate | L1 plate pill + act button; no OK to press (the pause itself is the block) | simplify | SOURCE `pause.tsx` `PauseWindow`, `PauseAct`, `droppedWord`; shot `0170/state-pause-window-host.png` |
| W2 | Missed-moves window: "You missed 3 moves. Your table is up to date." + numbered lines + CLOSE | you come back after missing moves | the returning player | yes | yes: the table is already up to date | no | report-style window | L2/L3: open the play log at the first missed line, marked "While you were away"; no window | consolidate | SOURCE `MissedWindow.tsx` `MissedWindow`, `missedWords`; shot `W-051-missed-or-catchup-guest.png` |

### Count summary (49 rows)

| Verdict | Rows | Count |
|---|---|---|
| Justified exception (window stays, waits for CLOSE) | R03, R16, R18, R20, R23, R25-R31, R34-R37 | 16 |
| Remove (to log; the motion and the play log carry it) | R04-R07, R09-R15, R19, R21, R24, R32, R33 | 16 |
| Keep (not a window today, fine as is) | R38, N04, N06, N07, N08, N09 | 6 |
| Simplify | R01, R02, N01, N02, N03, W1 | 6 |
| Replace with board (persistent indicator) | R08, R17 (after Gate 7), R22 (in part) | 3 |
| Consolidate | N05 (with N04), W2 (into the play log) | 2 |
| **Total** | | **49** |

Under direction B, of the 37 report and reveal rows that open a window today (R38 opens none):
**16 keep it**; **16 lose it** to the log; **1** (Peek) leaves it to the eye marks already on the
cards; **2** (search, dig) keep it only when a card was shown to the reader; **2** (a chosen colour or
name, phasing) keep it until Gate 7 gives them a mark on the board (RUN: counted from the table
above). Nothing hidden is revealed by any change: every row that showed a
hidden card keeps its window (R03, R35-R37).

### 1.2 Three directions for report windows

All three keep: reports never block the game, never go to the one who did it (the 2026-11-15
rule and its listed exceptions, section 4), the play log keeps every line, R (replay) and PEEK stay.

**A. Today: every report waits for CLOSE** (except spec 0109's "quiet" bounces, returns, counters).
- Example: Bob casts Opt at the end of Alice's turn. Alice gets "Bob scried 1: on top." It stays
  through her whole next turn until she clicks CLOSE (spec 0088), and folds into a row when Bob's
  Brainstorm report arrives.
- Cost: the most clicks; a busy turn (Mind Rot, a mill, a surveil, a cycle) stacks rows the board
  already showed. Rules risk: none. Hidden information: none.

**B. A window only for what the board can't show; the rest to the play log (recommended).**
- Kept as windows (they wait for CLOSE): revealed cards (Goblin Ringleader, a cost reveal from the
  hand), coin flips, choices with no mark on the card yet (Voice of All's colour, Fact or Fiction's
  pile), fizzles, extra turns and combats, restarts, Mindslaver, Time Stop, skips, a moved target
  (Deflecting Swat), a countered ability (Stifle), ante.
- To the log, with the motion that already plays: searches and digs that showed nothing, scry,
  surveil, Brainstorm, Peek (the eye marks stay on the cards), Duress, Mind Rot, mills, counters,
  returns, bounces, cycling, a completed dungeon, Appetite for Brains, a kept trample split.
- Example: Alice casts Mind Rot. Today Alice gets a window "Bob discarded Hill Giant and Shock."
  Under B she watches the two cards fly to Bob's graveyard, and the log says the same. Bob casts
  Goblin Ringleader: Alice still gets the window with the four revealed cards.
- Cost: a player looking away can miss a public move; the log has it. Rules risk: none (a report
  never held priority). Hidden information: unchanged (every reveal keeps its window). It is the
  owner's own spec 0109 "quiet" rule made general.

**C. Every report is non-blocking and closes itself after N seconds** (for example 6 s at normal
match speed) unless the pointer is on it or it is clicked to pin it.
- Example: Bob's Goblin Ringleader reveals four cards while Alice is choosing blockers. If she
  doesn't hover in time, the revealed cards are gone from the screen; she must find them in the play
  log or the "known cards" pop-out.
- Cost: hidden information made public for a moment can slip by unread (it is information the
  player is entitled to keep looking at); time limits are an accessibility problem for slow readers;
  more motion. Rules risk: none for priority; a real risk of a missed reveal. Fewest clicks.

**Recommendation: B** (THINK). It takes 17 of the 37 window kinds away outright (and two more in
most cases) with no change to what a player may know, extends a rule the owner already approved (spec 0109 item 7), and keeps CLOSE where the
report says something the board cannot. C's timer can be revisited for B's kept windows later, but
never for reveals.

Earlier decisions B touches (Decision 7): the report window for card actions (owner 2026-11-12,
"every pill into the report window"; specs 0074, 0075, 0088, 0104, 0107 gave the 16 "to log" kinds
their windows); open conflict 2 in the context file. B does not touch "no window for the caster".

---

## 2. Card text repeated in the target window (F-WIN-14)

### 2.1 When the sentence prints today (SOURCE)

The worker sends the card's own words as the question's prompt (`MatchController.java`
`targetPrompt`: a trigger's description through `triggerEffect`, an ability's text after its cost,
the first sentence only, "Next, you'll pay its cost: ..." added when a cost choice follows). The page
turns it into four pieces (`matchText.tsx` `targetWords`): a **title** (the verb made a command,
"Deal 1 damage"), **said** (the sentence with "target" turned into "a"), a **hint** ("Click a player
or planeswalker.") and **choose** (the hint with "Choose" for "Click").

| Window | When | Sentence shown? | Real case | Evidence |
|---|---|---|---|---|
| Table question (target on the board) | your own spell, its big casting card on screen, not a mode of a modal spell | **no**: title + "Choose ..." (spec 0109 item 5, the short form) | Lightning Bolt: "Deal 3 damage / Choose any creature, player or planeswalker." | `QuestionWindows.tsx` `shortTargetWindow`, `TableQuestionWindow`; shot `W-005-host-Lightning_Bolt-host-crop.png` |
| Table question | a mode of a modal spell (Abrade) | yes | Abrade's mode line kept | `shortTargetWindow` (`arrange.targets.mode`) |
| Table question | a triggered ability (no big card) | yes | Boggart Shenanigans: "Deal 1 damage / Boggart Shenanigans may deal 1 damage to a player or planeswalker. / Click a player or planeswalker. / DON'T DEAL 1 DAMAGE" | shot `W-010-boggart-target-host-crop.png` |
| Table question | an activated ability (no big card) | yes, and the title is the same words | Bonesplitter's equip: "Attach to a creature you control / Attach to a creature you control. / Click a creature you control." | shot `0171/question-bubble-equip-host-crop.png` |
| Choice window (the target is not on the table, for example a spell on the stack) | always, even beside your own big card | yes | Counterspell: the sentence always (THINK: not seen on screen) | `QuestionWindows.tsx` `ChoiceWindow` (no short form) |
| Copy target window (several copies of one trigger) | always | yes | "BOGGART SHENANIGANS: TRIGGER ONE OF TWO / Deal 1 damage / Boggart Shenanigans may deal ..." | `TriggerWindows.tsx` `CopyTargetWindow`; shot `W-nokind-Deal_1_damage-host-crop.png` |
| No "target" in the words | any | the worker's prompt as it is | "Choose a pile", cost prompts | `targetWords` returns null; `promptOf` |

### 2.2 Three directions

**A. Today** (table above). The sentence appears for triggers, abilities, modes, the choice window
and copies; the short form only beside your own spell.

**B. Drop the sentence whenever the card is shown big, and never repeat the title (recommended).**
The window keeps the title (the action) and one instruction that carries every limit.
- Lightning Bolt (your spell, big card): "Deal 3 damage / Choose any target." (as today, words in 3c).
- Counterspell (your spell, big card, target on the stack): "Counter a spell / Choose a target spell."
  (new: the choice window gets the short form).
- Abrade, mode "3 damage to target creature" (big card shows the chosen mode lit): "Deal 3 damage /
  Choose a target creature." (new).
- Boggart Shenanigans trigger (no big card; small picture only): sentence kept: "Deal 1 damage /
  Boggart Shenanigans may deal 1 damage to target player or planeswalker. / Choose a target player
  or planeswalker. / DON'T DEAL DAMAGE".
- Bonesplitter equip (title and sentence identical): "Equip Bonesplitter / Choose a target creature
  you control." The duplicate line goes.
- Flametongue Kavu's must-trigger (no big card): sentence kept, it is the only place that says 4
  damage and that it is not optional.

**C. Drop the sentence always; keep it one click away.** Title + instruction only; clicking the
small picture (today it is decoration, `QuestionWindows.tsx` `Picture` is `aria-hidden`) or a
"What it does" link opens the card close-up.
- Boggart Shenanigans: "Deal 1 damage / Choose a target player or planeswalker. / DON'T DEAL DAMAGE".
- Flametongue Kavu: "Deal 4 damage / Choose a target creature." (it must be answered; no decline).
- Bonesplitter: "Equip Bonesplitter / Choose a target creature you control."

**Rules risks for B and C (THINK unless marked):**
- **May vs must.** Today the "may" lives in the sentence and in the decline button. The decline
  button shows only while nothing is chosen and a cancel answer exists (SOURCE
  `TableQuestionWindow`, `decline`). In C, after the first click on a "may ... up to" card nothing
  on screen says it was optional. Rule: a "may" must stay in the title as a question
  ("Deal 1 damage?") or in the decline button for the whole question.
- **Up to / exactly.** The instruction must keep "up to two" and "two" apart; today the count comes
  from a regular expression over the words (`targetWords`, `countWord`).
- **Two different targets.** Arc Trail ("2 damage to any target and 1 damage to any other target"):
  each target question needs its own amount. Forge's own prompt has it ("Select any target (2
  damage)", card file) but the page builds the hint from the card sentence, so both questions would
  read "Choose any target." in B or C. Must be checked on screen before either is built.
- **What a cost pick follows.** "Next, you'll pay its cost: return an Elf you control to its owner's
  hand." (Wirewood Symbiote) is appended to the same sentence (SOURCE `targetPrompt`). B and C must
  keep it as its own line, or the player clicks the Elf they meant to return (the bug Phase 9
  Amendment 13 item 3 fixed).
- **"Any target" today drops battles** (SOURCE `targetWords`: "Click any creature, player or
  planeswalker."). The rules' "any target" includes battles (Comprehensive Rules 115.4). A plain fix
  whatever the direction.
- **"target" becomes "a"** in the sentence (SOURCE `plainTargets`). The master prompt asks that target
  and choose stay distinct (they differ for hexproof, shroud, ward and "becomes the target"
  triggers). Proposed in every direction: the instruction says "target" when the card targets.
- **The title is made by reading English** (`targetWords` verb table). In C the title becomes the only
  description of the effect, so a misread title (the recorded "Change a an of a spell" case) does
  more harm. B keeps the sentence exactly where no big card is on screen.

**Recommendation: B** (THINK). It removes every repeat the owner has seen (Bonesplitter's three
copies of one sentence; the stack-spell and modal-mode windows beside a big card), keeps the card's
words where nothing else on screen shows them (triggers and abilities of cards on the battlefield),
and keeps spec 0055's intent. C's "one click away" (a clickable small picture) can come with it as
an extra in every direction.

Earlier decision touched (Decision 7): spec 0055 "say what it does" (owner 2026-11-06), narrowed
(B) or overturned (C); spec 0109 item 5 (short form) widened.

---

## 3. Words standard draft

### 3a. Writing rules for this game

Entry 1 is the owner's Decision 23. The rest adapt master prompt section 6 to what the code does.

1. **Say what the card says, and no more** (Decision 23). Card-printed headers ("Choose one",
   "Choose one or both", "Scry 2", "Forage") are titles as printed.
2. **Action first, as a command, for a required choice**: "Choose a target creature." A **question
   with "?"** only for an optional yes/no: "Splice a card onto it?". No bare labels as titles
   ("Confirm", "Your move", "Choose from these") where the worker knows more.
3. **The instruction carries every limit**: count (exactly / up to), whose (you control /
   an opponent controls), target vs choose, may vs must, order, "another". A short line that drops
   one is wrong.
4. **One word per idea** (3b list). A new word for an existing idea needs the owner.
5. **Three perspectives, one fact**: the player asked gets an instruction ("Choose a target creature
   for Shock."); the other player gets a waiting line naming who and what ("Bob is choosing a target
   for Shock."); the log gets the event ("Bob cast Shock targeting Grizzly Bears."). Never the other
   player's hidden card in any of them.
6. **Active voice with the actor** when the game knows who did it ("Alice countered Bob's Shock.").
   Rules verbs are kept exact: destroyed, sacrificed, dies, exiled, countered, put onto the
   battlefield (not "cast"), discard.
7. **No talk about the screen** ("the line above", "Your choice is above the board", "None of them
   is a card on the board"). Point at the thing, not the layout.
8. **No filler or repetition**: no line that repeats the title, no "You have to choose." where no
   decline button exists, no "please".
9. **Buttons name what happens** ("Cancel Lightning Bolt", "Don't deal damage", "Done with two
   targets"); a prompt never names a button that is not on screen ("or pass" with no Pass button).
10. **Refusals say the reason and the card**: "Grizzly Bears can't block Bog Imp (flying)." Engine
    words only as the fallback (3d).
11. **Numbers**: one to ten as words for counts of things ("two cards"); digits for game values
    (damage, life, X, counters, costs, turn numbers, minutes) and for progress ("2 of 3 chosen", the
    master prompt's own example); "both" for two ("Yes to both").
12. **No "Forge", no engine names, no ids, no "Seat 2"** (AGENTS; spec 0113).
13. **Punctuation**: the middle dot only in the WHO · CARD line; straight apostrophes; "…" for an
    ellipsis; a full stop on sentences, none on titles and buttons.

### 3b. Terminology list

Counts are RUN over the Gate 2 text rows still present in the code (1,389), each string counted
once even if used in many places. "Rules" marks an entry where the wrong word changes the rules.

| Concept | Today's variants (count, example, source) | Proposed (one word or pattern) | Rules |
|---|---|---|---|
| Selecting (F-WIN-08) | choose 120 ("Choose a pile", `CardTrays.tsx` `PilesTray`); click 35 ("Click a player or planeswalker.", `matchText.tsx` `targetWords`); pick 13 ("Click a card to pick it", `discard.ts` `discardWords`); select 10 ("Select creatures, then click what they attack", `GameScreen.tsx` `combatWords`); tick 1 ("Tick the cards to begin the game with in play.", `OpeningHand.tsx`); "Tap to skip" 2 (`GameScreen.tsx` `CatchUpAct`) | **Choose** for every decision. "Click" only for how to undo ("Click it again to take it back"). Pick, select, tick go. "Tap" only for the Magic tap: "Tap to skip" becomes "Click to skip". | Tap: yes (tapping is a game action) |
| Targeting | the sentence says "a creature" for "target creature" (`plainTargets`); instructions "Click a creature." / "Choose a creature ..." for targets and non-targets alike | Targets: **"Choose a target creature."**, "Choose any target." Non-targeted choices: "Choose a creature." | yes: hexproof, shroud, ward, "becomes the target" |
| Any target | "any creature, player or planeswalker" (`targetWords` hint) | "any target" (creature, player, planeswalker or battle) | yes: battles are left out today |
| May vs must | "may" 18 rows; "You have to choose.", "This cannot be skipped." (`hintFor`) | may: a question title or a "Don't ..." button for the whole question; must: a command and no decline button; no "You have to" lines | yes |
| Exactly vs up to | "up to" 4 rows ("Choose up to two more targets", `targetsTitle`); "exactly" 0 | "Choose two ..." for exactly; "Choose up to two ..." only when the card says up to; progress "1 of 2 chosen" | yes |
| The place cards are (F-WIN-09) | table 10 ("Peek: hold to see the table", `GameWindow.tsx` `PeekButton`); board 10 ("Your choice is above the board", `Rail`); battlefield 14 ("Begin with it on the battlefield", `headingFor`); in play 6 ("✓ Starts in play", `OpeningHand.tsx`) | **battlefield** for the zone ("left the battlefield", "Begins on the battlefield"); "table" only for the people (voice, room); "board" and "in play" go | yes for "in play" vs "cast" (Leylines are put onto the battlefield, not cast) |
| The other player (F-WIN-10) | opponent 23 ("your opponent's", `Board.tsx` `tableCard`); the other player 6 (`stops.ts` `movesLine`); another player 2; "A player" 14 (`RevealTray.tsx` `reportWho`); "Seat ${seat}" 2 (`GameScreen.tsx`, `match.ts` `asPlayers`) | **their name**; when unknown "your opponent" ("Opponent's turn" stays, Decision 17); "Seat N" never | no |
| Saying no or finishing (F-WIN-02) | Pass, No, Skip, "Skip all two", "Cancel Lightning Bolt", Done, "Done with no target", "Don't deal 1 damage", "Find nothing", "Keep them", "Keep the 4", "Don't swap", "Don't crank", "Hide the list", "Keep waiting", "Any order", "Shuffle instead", "Just this one"; worker prompts "or pass" 12 rows (`CombatChoices.java`, `MatchController.java` `pickSeveral`, `payCombatCost`) and ", or choose Done." (`MatchCostDecision.java` `visit`) | **Pass** = priority only (the act button). **Cancel {card}** = back out, nothing spent. **Don't {action}** = decline a may. **Done** / "Done with two targets" = end a multi-choice. **No** = only beside Yes. Named results stay where they say more ("Find nothing", "Keep them", "Shuffle instead"). Prompts name the real button or none. | yes: Cancel undoes the cast; Pass gives priority away; a declined may still resolves the rest |
| Titles (F-WIN-17) | 76 titles in `headingFor`: about 66 commands ("Choose a target"), 3 questions ("Pay it extra times?"), 7 labels ("Keep or mulligan", "Play or draw", "Call it", "Top or bottom", "Power or toughness", "Your move", "Confirm") | command for required, question for optional, the card's own keyword for keyword actions (Scry 2, Forage); "Play or draw?" and "Keep or mulligan?" as questions | no |
| Numbers (F-WIN-20) | words by the shared helpers; digits in "You missed {n} moves" (`MissedWindow.tsx`), "Least: {n}" (`NumberWindow`); "all two" in "Yes to all two", "Skip all two", "Same target for all two" (`TriggerWindows.tsx`), "trigger one of two" | rule 11: words for counts, digits for game values and progress, "both" for two | no |
| Middle dot (F-WIN-21) | 6 page rows ("Catching up · paused", `pause.tsx`; "Choosing what to sacrifice · you choose next", `AskingWords.kt` `doingWord`; "Chosen: a · b", `ModesWindow`) + worker option labels | only in WHO · CARD; elsewhere a sentence or "and" | no |
| Passive voice (F-WIN-25) | 24 rows, 14 in the play log ("was put into", "was countered", `PlayLog.java` `moved`) | active with the actor when known; "dies" for a creature going to the graveyard from the battlefield; passive only with no actor | yes: destroyed / sacrificed / dies differ |
| Possessive of names ending in s | the worker adds "'s" ("Use Boggart Shenanigans's triggered ability?", `MatchController.java` `confirmTrigger`; `ActionReports.java` `whose`, `fizzleSentence`); 13 page templates add "'s" to a name | keep "'s" always (Wizards' own style: the card "Rakdos's Return"), and avoid a card's possessive in titles: the title is the action ("Deal 1 damage?"), the card is in the WHO line | no |
| Apostrophes | 5 rows curly ("Opponent’s turn", `StepLadderView`; "{name}’s move", `movesLine`), 93 straight | straight everywhere | no |
| Ellipsis | "…" 12 rows, "..." 3 | "…" | no |
| Source line (F-WIN-11) | card name alone (questions); "Your answer", "Choose", "Confirm", "Your spell", "N choices", "Space sculptor" fallbacks; "Name: only you can see these"; "Name: trigger two of seven"; "Bob, with Mind Rot" (reports); "Bob · away" | **WHO · CARD** everywhere it applies ("BOB · MIND ROT"); questions: the card ("BONESPLITTER"), "PLAYING FOR BOB · CARD" for Mindslaver; no from line when there is no card | no |
| Waiting (W-035) | "Bob's move" + "Choosing blockers", "May respond to your Shock", "Making a choice for their Fact or Fiction", "Resolving. Nobody can respond." | "Bob is choosing blockers.", "Bob may respond to your Shock." (from the server's fixed words, never the question's text, as today) | no |
| Act button while a window is open (F-WIN-19) | "Your answer / Your choice is above the board" (`GameScreen.tsx` `Rail`) | "Your answer / Answer the question first" | no |
| Cast vs put | "They aren't cast, and nothing is paid." / "They aren't cast and cost nothing." (two wordings, `OpeningHand.tsx`, `hintFor`) | "They aren't cast." once | yes |

### 3c. Before and after (real strings, exact)

Each "before" is quoted from the code at 1.94.0 (SOURCE) or a real screenshot (RUN, file named).

| # | Where | Before (exact) | After | Why |
|---|---|---|---|---|
| 1 | yes/no title, actor (`MatchController.java` `confirmTrigger`; shot `W-010-yes-host-crop.png`) | "Use Boggart Shenanigans's triggered ability?" | "Deal 1 damage?" (WHO line: BOGGART SHENANIGANS; chip "At Pat") | action first; no awkward possessive; the card is already named |
| 2 | copy buttons (`TriggerWindows.tsx` `ConfirmWindow`; shot `W-010-yes-to-all-host-crop.png`) | "Yes to all two" | "Yes to both" | numbers rule |
| 3 | copy target tick (`TriggerWindows.tsx` `CopyTargetWindow`; shot `W-nokind-Deal_1_damage-host-crop.png`) | "Same target for all two" | "Same target for both" | numbers rule |
| 4 | copy from line (`CopyTargetWindow`) | "Boggart Shenanigans: trigger one of two" | "BOGGART SHENANIGANS · TRIGGER 1 OF 2" | WHO · CARD; progress as digits |
| 5 | equip window (`targetWords`; shot `0171/question-bubble-equip-host-crop.png`) | "Attach to a creature you control" / "Attach to a creature you control." / "Click a creature you control." | "Equip Bonesplitter" / "Choose a target creature you control." | no repeat; target kept |
| 6 | target hint (`targetWords`) | "Click any creature, player or planeswalker." | "Choose any target." | rules: battles; one verb |
| 7 | trigger target, actor (shot `W-010-boggart-target-host-crop.png`) | "Boggart Shenanigans may deal 1 damage to a player or planeswalker." + "DON'T DEAL 1 DAMAGE" | "Boggart Shenanigans may deal 1 damage to target player or planeswalker." + "DON'T DEAL DAMAGE" | target kept; shorter button |
| 8 | waiting, other player (`stops.ts` `doingLine`) | "Making a choice for their Shock" | "Bob is choosing a target for Shock." (when the server's kind says target) | names who and what |
| 9 | act button (`GameScreen.tsx` `Rail`) | "Your choice is above the board" | "Answer the question first" | not about the layout |
| 10 | hint (`matchText.tsx` `hintFor`, chooseSingleEntityForEffect) | "Only these can be chosen. The line above says why." | (no line: the highlighted cards say it) | talks about the screen |
| 11 | hint (`hintFor`, chooseNumber) | "Choose one of these numbers. You have to choose." | (no line: the title is "Choose a number") | filler |
| 12 | hint (`hintFor`, assignCombatDamage) | "Assign the damage one point at a time. The game assigns none of it for you." | "Assign 1 damage at a time." | filler |
| 13 | combat, three places (`GameScreen.tsx` `combatWords`; `hintFor` declareAttackers; `CombatChoices.java`) | "Select creatures, then click what they attack" / "Choose attackers one at a time. Pass when you are done attacking." / "Choose a creature to attack with, or pass to stop attacking." | one line everywhere: "Choose attackers, then what they attack." | one instruction, one verb |
| 14 | refusal (`CombatChoices.java` `attacksAccepted`) | "That attack breaks a rule: a creature must attack, or one can't attack alone. Change your attackers." | for example "Mogg Flunkies can't attack alone." (the card and the rule from Forge's reason; needs 0173) | specific reason |
| 15 | refusal (`CombatChoices.java` `blockRefused`) | "Not allowed: " + the engine's reason | "{Attacker} can't be blocked by just one creature." (as for menace today); unknown: "That block isn't allowed: {engine reason}" and recorded | no raw engine text where a pattern exists |
| 16 | opening hand (`OpeningHand.tsx`; `hintFor` chooseSaToActivateFromOpeningHand) | "Tick the cards to begin the game with in play. They aren't cast, and nothing is paid." / "These start the game on the battlefield. They aren't cast and cost nothing. Choose them one at a time in the order they happen, then pass when you have the ones you want." | "Choose cards to begin the game on the battlefield. They aren't cast." | one verb, one place word, one sentence |
| 17 | report title, other player (`ActionReports.java` `fizzleSentence`; shot `0171/report-window-guest-crop.png`) | WHO "RUDELEFT, WITH SHOCK" + "RudeLeft's Shock did nothing: its target was gone." | WHO "RUDELEFT · SHOCK" + "Shock did nothing: its target was gone." | WHO · CARD; no repeat |
| 18 | play log (`PlayLog.java` `moved`) | "{card} was put into {name}'s graveyard" (from the battlefield) | "{card} died." / "Bob sacrificed {card}." (by the event Forge reports) | active; rules verbs |
| 19 | waiting (`AskingWords.kt` `doingWord`) | "Choosing what to sacrifice · you choose next" | "Choosing what to sacrifice. You choose next." | dot rule |
| 20 | cost prompt (`MatchCostDecision.java` `visit`) | "Forage by sacrificing a Food? (Or pass to exile three cards from your graveyard.)" | two buttons: "Sacrifice a Food" / "Exile three cards" | buttons name what happens; no "pass" |
| 21 | missed window (`MissedWindow.tsx`) | "You missed {n} moves. Your table is up to date." | the play log opens at "While you were away (three moves)" | numbers; no window (W2) |

### 3d. Engine text and English-parsing (F-WIN-03, F-WIN-04)

**Where the engine's words still reach the player** (SOURCE, re-checked at 1.94.0): the reason after
"Not allowed:" for a refused block (`CombatChoices.java` `blockRefused`); the prompt of confirmAction,
confirmReplacementEffect and confirmStaticApplication (`MatchController.java` `askYesNo`); question
titles that `PlainWords.java` `forgeWords` does not recognise ("anything else as it is"); mode texts
and replacement labels; counter-type names; stack descriptions (`PlainWords.java` `stackText`); a
told value that matches none of our patterns (`MatchController.java` `toldValue` fallback through
`humanise`); a reveal made outside a resolution (`Causes.java` `revealed`, the `forgeWords` title);
trigger causes (`Causes.java` `whyWords`); an unusual win reason (`matchText.tsx` `winWords`). RUN:
no "Forge" word on the game screen (Gate 2's F-WIN-26 still holds; nothing in 0169-0171 added one).

**Where the page decides by reading English** (SOURCE): yes vs no by whether a label starts with
"Yes" (`triggers.ts` `yesNo`); the title from the Yes label (`confirmTitle`, now partly dead, see
"What changed"); planned answers by `/^yes\b/i` and `/^no\b/i` (`cardPlans.ts` `stepAnswer`); the
target window's title, sentence, count and decline from a verb table and regular expressions
(`targetWords`, `plainTargets`, `readNoun`); optional-cost names split on dashes
(`optionalCostTitle`). RUN: 20 lines holding a regular expression in `matchText.tsx`, `triggers.ts` and
`cardPlans.ts`, and 50 `Pattern.compile` in the worker's game package (30 of them in
`PlainWords.java`), most of them reading or rewriting engine English.

**Proposed fallback rule** (for the standard):
1. Words come from facts the worker already has (the question kind, the ability's ApiType and
   parameters, ids, counts), turned into an approved pattern by kind, never from rewriting the
   engine's English when a fact exists.
2. A yes and a no are told by the worker as roles (which option is yes), not by their first word.
3. When no pattern fits, show the engine's own sentence **unchanged in meaning**, only cleaned (no
   ids, no "CARDNAME", no engine name), inside the standard window with every option and limit;
   never drop a number, a "may", "up to" or a target.
4. Every fallback is recorded (the worker's log: kind, card, text) so it joins the discovery list;
   nothing invented to fill a gap (master prompt section 6).
5. A rewrite by regular expression is allowed only with a test that pins its inputs to its outputs
   for named cards.

**Recommendation:** in this gate's first build only the fixes that are safe and small: the yes/no
role from the worker (rule 2), the fallback recording (rule 4), the dead `confirmTitle` branch, and
the "any target" words. Mapping every engine passthrough to patterns (rules 1 and 3 in full) is a
later, larger spec: it changes the worker's message fields and needs its own tests from both seats.

---

## 4. Things for the owner (Decision 7 list)

Each is an earlier approved behaviour the master prompt questions. One sentence each, with a
recommendation.

| # | Earlier behaviour | What the master prompt says | Recommendation |
|---|---|---|---|
| O1 | With your own spell on the stack the act button counts "Resolves in 5" and passes for you unless you pause it (specs 0005, 0028, 0035; Amendment 13 item 1). F-WIN-18. | the screen never automates a choice | **Keep**: it is your own pass after you could respond, it can be paused, and the words say it plainly. |
| O2 | With nothing you can play, the game passes at once and says "Passing. Nothing to play: two lands; no land in hand" (specs 0061, 0097). F-WIN-18. | same | **Keep**: there is no other legal play to make; the line says why. |
| O3 | A game that stops on a question the game can't ask ends with "The game stopped before it finished. Nobody won it." and no card named (owner 2026-10-22: reasons for admins and logs only). F-WIN-27. | give the specific actionable reason | **Keep**, adding only "The admins have the details." (one sentence, no card or engine words). |
| O4 | Effect windows go to the other player only, never the caster (owner 2026-11-15). Exceptions on file: a fizzle (spec 0079 Q4 A) and an unpaid trigger (spec 0097 item 3) go to both; your own coin flip (owner 2026-11-12); your own empty look. | least intrusive channel | **Keep**; direction B moves the unpaid trigger to the log, so one exception goes. |
| O5 | Every card-action word pill went into the standard report window (owner 2026-11-12; specs 0074, 0075, 0088). Open conflict 2. | a report is not automatically the right place | **Change by direction B** (section 1.2): 16 kinds to the log, 3 to a mark on the board. Owner's choice. |
| O6 | Target windows say what the card does (spec 0055, owner 2026-11-06). F-WIN-14. | don't repeat visible rules text | **Narrow by direction B** (section 2.2). Owner's choice. |
| O7 | Reports stay across the turn line until closed, three rows at most (spec 0088 Q2 A, Q3 C, Amendment 1). | needless dismissal clicks | **Keep** for the windows B keeps. |
| O8 | Counts one to ten as words (spec 0113). | "2 of 3 selected" in its own example | **Amend**: digits for progress ("1 of 2"), words for counts, "both" for two. |
| O9 | Capital word tags on cards: TARGET, ATTACKING, BLOCKING, TAPPED (spec 0113 item 10). F-WIN-15. | pill audit | **Keep** for now; they are states, not reports; Gate 7 (card information) decides. |
| O10 | Act on the board, no popups where a click can do (Amendment 12). | direct battlefield interaction preferred | **Keep**; nothing here adds a window. |
| O11 | Choose-one bubbles say what the card says (Decision 23). | | **Keep**: it is the words standard's first entry. |

---

## 5. Proposed build split

**Spec 0172 (first build, medium):** the words standard as written once approved, and:
- the report direction chosen on the canvas (for B: widen `quiet` and `tells` in `ActionReports.java`
  so the 16 kinds give no window and keep their log lines; the 3 "board" rows keep their windows
  until their marks exist);
- the card-text direction chosen (for B: the short form for the choice window and modal modes, the
  title/sentence repeat removed, "target" kept in instructions, the cost line kept on its own line);
- the plain word fixes: "both", "any target" with battles, the possessive titles, one selecting
  verb, "battlefield", no "Seat N", the act button's "Answer the question first", the filler hints
  (3c rows 9-13, 16, 19), apostrophes and ellipses, the dot rule;
- the pause window without OK (W1) and the missed-moves window into the play log (W2);
- the yes/no role from the worker and the fallback recording (3d);
- a CI word check (like `ci/check-colours.mjs`): banned words on the game screen ("Forge",
  "Seat ", "all two", "the line above", "pick", "select", "tick" as selecting verbs, "or pass" in a
  prompt with no Pass button), and an AGENTS rule for the words standard (next UI rule number).
- Size (THINK): about 15 page files and 4 worker files, mostly strings; tests updated where they
  pin today's words; targeted real-screen checks from both seats per row changed.

**Later:**
- 0173 (large): engine text mapped to patterns by kind, worker message fields for roles and kinds
  (3d rules 1 and 3), the play log in active voice with rules verbs (3c row 18), specific combat
  refusals from Forge's reasons (3c rows 14-15). Needs its own canvas for dense prompts.
- With Gate 7 (card information): marks for chosen colour, name and type (R17), "life can't change"
  on the plate (R22), "skips next combat" (R31); then those reports leave their windows.
- With Gate 6 (clicks): where windows point; the N04/N05 "Not now" consolidation's position.

---

## 6. Screenshots wanted for the canvas

**Existing ones that fit** (`local/notes/phase-12/shots/`):
- Card text A (today): `W-010-boggart-target-host-crop.png` (trigger sentence and decline),
  `0171/question-bubble-equip-host-crop.png` (Bonesplitter's triple repeat, current look),
  `W-005-host-Lightning_Bolt-host-crop.png` (today's short form, the model for B),
  `W-005-host-Abrade-host-crop.png` (modal mode keeps its sentence),
  `W-nokind-Deal_1_damage-host-crop.png` ("trigger one of two", "Same target for all two").
- Words: `W-010-yes-host-crop.png` (possessive title), `W-010-yes-to-all-host-crop.png`
  ("Yes to all two"), `W-035-waiting-*` and `W-030-act-respond-guest-crop.png` (waiting lines,
  other player's view), `W-032-declare-attackers-host-crop.png` (combat words),
  `W-058-not-now-guest-crop.png` and `0170/nothing-note-host.png` (N04, N05),
  `0169/B6a-abrade-choose-one-host-crop.png` (Decision 23 as built).
- Reports: `0171/report-window-guest-crop.png` and `0171/report-window-host-crop.png` (a kept
  window in today's look), `0169/B4-report-open-host.png`.
- Windows: `0170/state-pause-window-host.png` (W1 with OK), `W-051-missed-or-catchup-guest.png` (W2,
  old look).

**Missing (to take before the canvas):**
1. A gathered report window (three rows above the newest) in the 0171 look, from a busy turn (Mind
   Rot, a mill, a surveil): the picture for direction A's cost.
2. The same turn with the play log open: the picture for direction B.
3. A reveal window for the other player (Goblin Ringleader) and a cost reveal (Wren's Run
   Vanquisher): what B keeps.
4. Peek on a hand: the eye marks on the hand cards (R08's board replacement).
5. Opt or Brainstorm at end of turn as the other player's report (R05/R07).
6. Time Warp's extra-turn window (R23).
7. Counterspell's target window beside your own big card (choice window, sentence printed).
8. Flametongue Kavu's must-trigger target window, and Arc Trail's two target questions (the rules
   risks in 2.2).
9. A choose-colour value report (Voice of All) as the other player (R17).
10. The combat refusal red line ("can't go there", "breaks a rule") (N01-N03).
11. An engine-text fallback on screen (a confirmAction or replacement-effect prompt in Forge's
    words) for 3d.
12. A battle as a legal "any target" (the battles omission).
13. W2 in the 0171 look and W1 after the change (the plate pill and act button alone).

---

## Evidence notes

- RUN: the Gate 2 text rows were re-checked against the code by a scratch script (a row counts as
  present when its longest fixed piece is found in its source file); the term counts in 3b come from
  the same rows. Scratch files outside the repository.
- RUN: the report kinds were counted from the `Kind` enum in `ActionReports.java`; who sees each from
  `tells`; the quiet rule from `quiet` and `mayBeQuiet`.
- RUN: real card texts (Boggart Shenanigans, Bonesplitter, Flametongue Kavu, Arc Trail, Lightning
  Bolt, Counterspell) read from the pinned Forge card files in `local/forge-2.0.16-src`.
- Not done: nothing was played for this proposal; every "board shows it" claim is from the code and
  the Gate 2 and 0169-0171 screenshots. The missing screenshots above are what the canvas needs.
