# 0172 — Phase 12 Standard 3: messages and words on the battlefield

**Status:** **Approved by the owner 2026-12-10 (by prompt)**, Phase 12 Gate 5, Canvas 9 v1, v2 and
v3 (`local/notes/phase-12/canvases/canvas-9-words.html`, `canvas-9-v2-words.html`,
`canvas-9-v3-words.html`), Decisions 23 and 29-34 (`docs/history/phases/phase-12/PHASE_12_DECISIONS.md`). The
approved standard is `docs/standards/PHASE_12_APPROVED_STANDARDS.md` Standard 3; the research it
came from is `docs/history/phases/phase-12/standards/GATE_5_WORDS_PROPOSAL.md` (sections 2, 3a-3d and 5; where a
Decision differs from the proposal the Decision wins: the proposal's report direction B was not
chosen, every report keeps its window, Decision 30). Part of Phase 12 (Battlefield
Standardization; Decision 13: standard by standard).
**Built:** on branch `p12-words` (from main 3b3fc149, after spec 0171); not pushed, not released. *(2026-12-17, a documentation check: released in 1.95.0.)*
**Follows:** specs 0055 (a target window says what the card does; narrowed here, Decision 31),
0088 (reports stay and gather; the window becomes the column), 0103 and 0109 item 13 (a picture
click lights where the card is; the medallion replays), 0109 item 5 (the short target window;
widened here), 0113 (the word rules and the number helpers; numbers amended here, Decision 33),
0169 Amendment 1 (Decision 23, the choose-one bubble), 0170 (the layer list) and 0171 (the look).
**Rule:** AGENTS.md UI-011 (the words standard; gate `ci/check-words.mjs`).

## What the player sees

- **Reports in one column at the top left (Decision 30).** Every report still waits for CLOSE,
  now in a narrow column docked at the top left of the battlefield, beside the GAME CHAT tab. Each
  report reads WHO · CARD once ("RUDELEFT · SHOCK"), then one sentence that does not repeat the
  name ("Shock did nothing: its target was gone."), then small card pictures. The newest is open;
  older ones fold to one line (click one to open it). At most three show; a fourth pushes the
  oldest out to the play log and a link "2 earlier · in the play log" opens the log. The × on a
  report closes that one; CLOSE closes them all; PEEK (or holding Space) fades the column. The
  chat opens over it. **New:** pointing at a card picture shows that card big beside the column
  (as the hand's reading card does), gone when the pointer leaves; a face-down card stays
  face-down. As today: clicking a picture lights where that card is now, and the medallion
  replays the move.
- **Target windows say what is not already on screen (Decision 31).** Beside your own spell's big
  card (Lightning Bolt, Counterspell, a lit mode of Abrade) the window is the title and one
  instruction ("Counter a spell / Choose a target spell."). A trigger or an ability of a card on
  the battlefield keeps the card's sentence ("Boggart Shenanigans may deal 1 damage to target
  player or planeswalker."). A window never repeats its own title: Bonesplitter's equip reads
  "Equip Bonesplitter / Choose a target creature you control.". Always kept: a "may" (in the
  sentence or the "Don't ..." button), "up to" and exact counts, the word "target", each target's
  own amount (Arc Trail: "Deal 2 damage / Choose any target." then "Deal 1 damage / Choose any
  other target."), and "Next, you'll pay its cost: ..." on its own line. "Any target" includes
  battles. The small picture in a window opens the card's close-up.
- **Copies of one trigger: two buttons, no tick box (Decision 32).** Two Boggart Shenanigans
  triggers: one window, "BOGGART SHENANIGANS · 2 TRIGGERS", "Deal 1 damage, twice". Clicking a
  target aims both; "Choose each one" asks for each copy ("TRIGGER 1 OF 2"); "Don't deal damage"
  declines both. A copy that can't take the chosen target is asked on its own. The yes/no form:
  "Yes to both" (or "Yes to all 3"), "Choose each one", "No to both". No tick boxes or checkboxes
  in any window for playing cards on the battlefield.
- **One word per idea (Decision 29).** "Choose" for every decision; "battlefield" for the zone;
  the other player's name (or "your opponent"), never "Seat N"; Pass for priority only, Cancel
  {card} to back out, Don't {action} to decline a may, Done to finish choosing, No only beside
  Yes; straight apostrophes; "…"; counts in words, game values and progress in digits ("1 of 2"),
  "both" for two (Decision 33). The before/after pairs are the proposal's section 3c.
- **Game over for a failed game (Decision 33):** "Something went wrong, so this game has no
  winner. The admins have the details." The admins' record names the card, the engine question,
  the turn, the step and the stack.

## Technical plan

### 1. Reports (Decision 30)

- Worker `ReportBook`: the window sent per reader stays the newest and up to three older ones
  (`ROWS`, spec 0088 Amendment 1), plus `earlier` = how many open reports dropped off; the page
  shows three. The one extra lets the page close one report on its own (×) and still show three.
- Page `reports.ts` `saidWithoutWho`: a sentence that starts with the WHO name ("RudeLeft scried
  1", "RudeLeft's Shock did nothing", "Your Shock did nothing") drops it in the column ("Scried 1:
  on top.", "Shock did nothing: ..."). The worker's `said` stays whole (the play log, the aria
  label and the scripted checks read it).
- Page `reports.ts`: `openReports(action, closedUpTo, closedOne)` filters the reports closed one
  by one, keeps the newest and two older (`ROWS = 2`) and counts the rest as `earlier`.
- Page `RevealTray.tsx`: the column (`.gs-report-column`): newest first, open with its pictures;
  older folded rows; × per report; the "N earlier · in the play log" link; PEEK and CLOSE at the
  foot. WHO line "NAME · CARD". Pointing at a picture: a reading card (`.gs-report-read`, the
  close-up picture via `SharpCard`, a back for a face-down card the reader may not know) beside
  the column, `pointer-events: none`. The click-to-light and the replay medallion unchanged.
- `GameScreen.tsx`: the column placed at the play area's top left (clear of the chat tab); × of
  the last shown report closes all; the link opens the play log (`GameChat` `logAsk`).

### 2. Target windows (Decision 31)

- `shortTargetWindow` covers a lit mode of a modal spell (the `mode` exclusion goes) and the
  choice window (Counterspell's spell on the stack: `ChoiceWindow` gets the short form).
- `targetWords`: the sentence keeps "target" (no "target" made "a"); the instruction is
  "Choose a target creature.", "Choose two target creatures.", "Choose up to two target ...",
  "Choose any target." / "Choose any other target."; the decline drops the amount ("Don't deal
  damage"); a sentence equal to the title is not shown.
- Worker `MatchController.targetsSoFar`: `damage` (a DealDamage ability's fixed amount, Forge's
  `NumDmg`) and `other` (Forge's `TargetUnique`) for each target question, so Arc Trail's two
  questions read "Deal 2 damage" and "Deal 1 damage / Choose any other target."
- Worker `GameHost.offerSubject`: `about.keyword` "Equip" or "Fortify" (Forge's `isEquip`,
  `isKeyword(FORTIFY)`), so the title is "Equip Bonesplitter".
- The cost line ("Next, you'll pay its cost: ...") split onto its own line.
- The small picture (`Picture`) is a button that opens the close-up (`onInspect`).

### 3. Trigger copies (Decision 32)

- `CopyTargetWindow`: no tick box. Copy 1 of N while not asking each: WHO "NAME · N TRIGGERS",
  title "Deal 1 damage, twice" (`timesWord`), the sentence kept (Decision 31: a trigger of a
  battlefield card), "Choose a target ... for both." (or "for all three"), buttons "Choose each
  one" and the decline ("Don't deal damage") for all. A click aims every copy (`Copies.target`);
  "Choose each one" asks copy by copy (WHO "NAME · TRIGGER 1 OF 2"); the decline answers each
  later copy with its cancel (`Copies.decline`). A copy whose options lack the target is asked
  alone (`autoAnswer` returns null, as today).
- `ConfirmWindow` with copies: "Yes to both" / "Yes to all 3", "Choose each one", "No to both" /
  "No to all 3"; after "Choose each one" each copy gets Yes / No.

### 4. The word list (Decision 29)

Applied across the page and the worker's sentences (section 3c's pairs, 3b's terms): Choose not
pick/select/tick/click; battlefield not board/table/in play; names not seats; the button meanings;
titles; the dot rule; straight apostrophes; "…"; active voice in the play log where the event is
exact; numbers ("1 of 2", "both"; spec 0113's helpers amended). Rules-sensitive words kept
exact. Card rules text untouched; no "Forge" in player text.

### 5. Game over (Decision 33)

`stops.ts` `gameOverWords` and `matchText.tsx` `resultText`: "Something went wrong, so this game
has no winner. The admins have the details." The failure record (`GameHost.describeFailure`,
`whereNow`) checked for the card, the engine question, turn, step and stack, with a unit test.

### 6. Safe fallbacks (proposal 3d rules 2, 4, 5)

- Yes and no as roles: the worker marks `role: "yes"` / `"no"` on a yes/no question's options;
  the server passes it; `triggers.ts` `yesNo` and `cardPlans.ts` read the role, never a label.
- The dead `confirmTitle` branch removed; the yes/no title is the action ("Deal 1 damage?") when
  the trigger's words give one, else the worker's question.
- Every engine-text fallback recorded in the worker log (`proxic: engine words: kind=..., card=...,
  text=...`): `PlainWords.forgeWords` passing text through, a block refusal's reason, a told value
  through `humanise`.

### 7. CI word check

`ci/check-words.mjs` (`--self-test`), in CI's checks job beside `check-colours.mjs`: reads every
string under `frontend/src/battlefield` (and the page files the game screen shows words from:
`matchText.tsx`, `words.ts`) through the frontend's TypeScript, and the worker's sentence
templates (`ActionReports.java`, `PlayLog.java`, `MatchController.java`, `CombatChoices.java`,
`MatchCostDecision.java`, `PlainWords.java`, `Causes.java`), and fails on a retired word or
pattern: "Seat ", "all two", "the line above", "Your choice is above the board", pick / select /
tick as selecting verbs, "Click a/any/the ..." as an instruction, "in play" for the zone, "on the
board", curly apostrophes, "...", "Forge", "Same target for all", "trigger one of". An
allow-list holds card rules text and the documented exceptions.

## Decided here (not by the owner)

- **× closes one report by its stamp** (kept in the page for the game); × on the last one shown
  acts as CLOSE (the game is told, as before).
- **The worker sends the newest and three older** (spec 0088's window, unchanged) **plus an
  `earlier` count**; the page shows three and counts the rest into "N earlier · in the play log".
- **WHO is taken off the sentence in the page, not the worker**, so the play log, the screen
  reader's label and the 30+ scripted checks that read `said` keep the whole sentence.
- **The copies window keeps the trigger's sentence** (Decision 31: a trigger has no big card).
- **WHO counts in digits** ("BOGGART SHENANIGANS · 2 TRIGGERS", "Yes to all 3"), as the canvas
  writes them; "both" for two.
- **"Don't pay" / "Don't pay for both" replace "Skip" / "Skip all N"** for a paid copy (the
  button-meaning rule: a decline starts "Don't").
- **The failure detail goes to the Admin page** (`failureDetail`, Admin only); spec 0115 W3-022
  had kept it to the server log. The `ending` line still carries the code only.
- **check-words sits after `npm ci`** in the checks job (it reads the strings through the
  frontend's TypeScript), not beside check-colours.
- **The reading card is 268 x 374** at 1080 (the hand's reading card size), corners 12.
- **"Pass when you are done"** kept in the exert/enlist hints (passing is the real action there).
- **The "... or pass" prompts in `MatchController`** (Forge's own questions passed through) are not
  re-worded here and are outside check-words' reach: the full engine-text mapping is the later
  spec (proposal 3d rules 1 and 3).
- **Not built from the proposal's rows:** 14 (Mogg Flunkies' attack refusal: the words come from
  the engine's restriction text, part of the later engine-text spec), 18 (the play log in active
  voice: it changes the log's sentences the scripted checks read, and the log was not in the
  Decisions' list), 20 (Forage's two buttons: needs a new question shape from the worker) and 21
  (a missed window's line into the play log: needs a new log kind). Each is named for the next
  words spec.

## Scope

The game screen only: `frontend/src/battlefield/**`, the game screen's words in
`frontend/src/matchText.tsx` and `words.ts`, the worker's player sentences, the server's waiting
words (`AskingWords.kt`) and the yes/no role passed through. Not here: where windows point (Gate
6), card states, tags and icons (Gate 7), the Report dialog and other pages, the full engine-text
mapping (proposal 3d rules 1 and 3: a later spec).

## Rules and boundaries

- AGENTS UI-011 (new, with its gate). UI-009 and UI-010 unchanged and green.
- Hidden information: a report and its reading card show only cards the worker already sends the
  reader (HID-001); a face-down card the reader may not know stays a back.

## Acceptance tests

- **F-0172-A** (the column): three at most, newest open, folded older, the "earlier" link, ×
  one, CLOSE all, WHO · CARD, the reading card on pointing and gone on leaving, a face-down back.
- **F-0172-B** (target windows): the short form beside a big card (a spell, a mode, the choice
  window), the sentence kept for a trigger and an ability, no title repeat, "target" kept, counts
  kept, "any target", Arc Trail's amounts, the cost line alone, the picture opens the close-up.
- **F-0172-C** (copies): no checkbox in any battlefield window; one window for all; the two
  buttons; the decline for all; the yes/no copies' three buttons.
- **F-0172-D** (words): the 3c pairs as written; numbers.
- **F-0172-E** (game over and the failure record).
- **F-0172-F** (fallbacks): yes/no by role; fallbacks recorded.
- **F-0172-G** (the gate): `node ci/check-words.mjs --self-test` and the repository clean.

## As built

Built on branch `p12-words` (from main 3b3fc149), 2026-12-10. Not released. *(2026-12-17, a documentation check: released in 1.95.0.)*

- **Reports.** `ReportBook.earlier`, `ActionReports.reportFor` adds `action.earlier`; `reports.ts`
  (`openReports(action, closedUpTo, closedOne)`, `ROWS = 2`, `COLUMN_W = 340`,
  `saidWithoutWho`); `RevealTray.tsx` (the column `.gs-report-column` docked at the play area's
  top left, `COLUMN_LEFT` 44 and `COLUMN_TOP` 12 at 1080, newest open at the top, × per report
  `.gs-report-x`, `.gs-report-earlier`, the reading card `.gs-report-read`, a picture's aria
  "Show X on the battlefield"); `GameScreen.tsx` (`closedOne`, the link opens the play log via
  `GameChat` `logAsk`); `game.css` (the spec 0172 block, `--layer-reports` under the chat).
  *(2026-12-21, a documentation check: spec 0191 (Decision 63) took the × off every report, so
  CLOSE is the one way to close the column, and widened it: `COLUMN_W` is 440.)*
- **Target windows.** `matchText.tsx` `targetWords` (keeps "target", the counts, "may" and "up
  to"; "Choose any target." / "Choose any other target."; Arc Trail's `damage` gives "Deal 2
  damage"; the decline "Don't deal damage"), `costLine`, `targetTitle` ("Equip Bonesplitter");
  `QuestionWindows.tsx` (`shortTargetWindow` covers modes, the choice window and an equip;
  `CostLine`; `Picture` opens the close-up). Worker: `MatchController.targetsSoFar` (`damage`,
  `other`), `GameHost.offerSubject` (`about.keyword`; `about.kind` by the root ability, so a
  modal spell's mode and a spell's later part are the spell's: short beside its big card, "Cancel
  Abrade" says it goes back to the hand), `offerEffect`; `MatchController.targetPrompt` gives a
  spell's later part with no words of its own the spell's sentence (Arc Trail's second target).
- **Copies.** `TriggerWindows.tsx` (`CopyTargetWindow`: "Deal 1 damage, twice", "NAME · 2
  TRIGGERS", "Choose each one", the decline for all; `ConfirmWindow`: "Yes to both" / "Yes to all
  3", "Choose each one", "No to both"; "Don't pay"); `triggers.ts` (`Copies.decline`,
  `autoAnswer`, `afterAuto`); `words.ts` `allWord`. No checkbox anywhere in the windows.
- **Words.** Across the battlefield files, `matchText.tsx`, `stops.ts`, `pause.tsx`,
  `StatusTray.tsx` *(removed by spec 0250, 1.112.0; 2026-12-22, a documentation check)*, `discard.ts`, `payPicks.ts`, `OpeningHand.tsx`, `DiceWindows.tsx`,
  `CardTrays.tsx`, `GameChat.tsx`, `Board.tsx`; worker `CombatChoices` (the attack and block
  prompts, "That block isn't allowed: ...", ": N damage so far"); server `AskingWords.kt`
  ("Choosing a target", "... You choose next."). Every curly apostrophe in the battlefield files
  straightened.
- **Game over.** `FAILED_WORDS` in `matchText.tsx` (the banner and the result). The failure
  record: `GameHost.whereWords` (turn, whose step, the whole stack top first, the last question's
  card) kept at the crash (`failedWhere`) and added by `describeFailure`; the server's
  `AdminMatchView.failureDetail` (`failure_detail`, V016, only for `FAILED_RUNTIME`) shown under
  the ending on the Admin page (`.pa-admin-failure-detail`).
- **Fallbacks.** `option.role` "yes"/"no" (worker `GameHost.roleOf`, `WorkerMain`; server
  `DecisionOption.role`, `WorkerFrames`; page `match.ts`), read by `triggers.ts` `yesNo` and
  `cardPlans.ts`; `confirmTitle`'s dead branch removed; `PlainWords.recordFallback` writes
  "proxic: engine words: kind=..., card=..., text=..." once per text (at most 500) for
  confirmAction / confirmReplacementEffect / confirmStaticApplication words left as the engine's,
  a block refusal's reason and a told value.
- **Gate.** `ci/check-words.mjs` (`--self-test`, 28 cases) in the checks job after `npm ci`;
  AGENTS UI-011.
- **Tests.** `fixes0172.test.tsx` (F-0172-A, C, E), `targetWords.test.ts` (F-0172-B),
  `triggers.test.ts` and `cardPlans.test.ts` (F-0172-F), `Words0172Test` (worker), server
  `WorkerFramesTest` (role) and `Words0115RoutesTest` (`failureDetail`); the older specs' tests
  that held the old words or places were updated to the new ones.
