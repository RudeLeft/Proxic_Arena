# 0175 — Phase 12 Standard 4, step 2: the choosing look and the click / Done rules

**Status:** **Approved by the owner 2026-12-11 (by prompt)**, Phase 12 Gate 6, Canvas 10 v1-v4
(`local/notes/phase-12/canvases/canvas-10-clicks.html` and its v2-v4), Decisions 36, 37 and 39
(`docs/history/phases/phase-12/PHASE_12_DECISIONS.md`), built in steps by Decision 44. The approved standard is
`docs/standards/PHASE_12_APPROVED_STANDARDS.md` Standard 4 (items 2 and 3, and item 6 in part); the
research is `docs/history/phases/phase-12/standards/GATE_6_CLICKS_PROPOSAL.md`. Where a Decision differs from the
proposal, the Decision wins.
**Built:** on branch `p12-choose` (from main 3b0566d4); not pushed, not released. *(2026-12-17, a documentation check: released in 1.97.0.)*
**Follows:** spec 0173 (step 1: windows point at their card, the ring for the waiting player),
spec 0070 (picked to pay: the sign on the card, the take-back), Phase 9 Amendment 17 (chosen
targets), 0113 (the target window's words), 0170-0172 (Standards 1-3, which still bind).

## What the player sees (plain English)

- **A card you can pick** glows soft gold, as today.
- **A card you have picked** gets a gold edge and a small faceted gold gem on its top-left corner
  with a number in it: 1 for the first you picked, 2 for the second. The same gem goes on a card in
  your hand (top middle), a spell on the stack and a life total. The old red "TARGET" tag on the
  card and the life total is gone: the gem stands for it. The window says how far you are:
  "1 of 2".
- **Click a picked card again to take it back** (cards picked to pay a cost, or in a window that
  lets you take picks back, as today). Its gem goes; the numbers of the others stay in order.
- **One pick needed: the click is the answer.** Shock's target: click the creature, done. No Done
  button.
- **Several picks needed: a gold Done button with the count.** Electrolyze with two targets, or
  "sacrifice two creatures": when you have picked them all, nothing happens until you press
  "Done with two targets" / "Done with two cards". Before, the second click cast the spell (or paid
  the cost) at once, with no chance to look. "Up to" picks show Done as soon as you have one.
- **One "no".** A "may" trigger (Boggart Shenanigans: "may deal 1 damage") shows one decline in its
  window, "Don't deal damage", and nothing else: no "Done with no target" beside it, no Cancel on
  the action button.
- **Cancel only where the rules let you back out.** A spell you are casting keeps "Cancel Shock" on
  the action button. A trigger that must happen (Flametongue Kavu's 4 damage) has no Cancel and no
  decline: you must pick a target. Before, Flametongue Kavu's target window had a Cancel that took
  the trigger off the stack.
- **The other player** sees a gold ring on the card you are choosing for and the line "Choosing a
  target for Electrolyze" (spec 0173). They never see your gems or which cards you have picked
  until you finish (Decision 39): your picks travel only on your own question.

## Rules note (for the owner): "may" triggers and the official rules

Canvas 10 shows a "may" trigger declined at its target step. In the official rules (603.3d, 603.5)
a "may" trigger's targets are chosen when it goes on the stack, and the "may" is answered when it
resolves; the game engine follows that, and treats a trigger's targets as required. Today the
decline at the target step takes the trigger off the stack, which this spec keeps as it was. What
changed is only the duplicate "no"s around it. Whether a "may" should be asked once, at the target
step, with no second question on resolution, is listed below as a later step and needs the owner's
choice, because it differs from the printed rules.

## Inseparable items

None of the later items listed below is needed for this step to work: a Done without target
take-back is still correct (a click on a chosen target does nothing, as today). Target take-back is
cheap to add next: the worker already holds the targets chosen so far in one loop.

## Later steps (not built here)

1. A wrong click shakes the card and says why ("Hill Giant can't be targeted: it has shroud").
2. Enter for Done / the main button, Esc for Cancel / the decline, everywhere.
3. Ordering by clicking pictures (triggers, a library's top, blockers' damage order).
4. Take-back of a chosen target, and of a land tapped for mana.
5. Damage dealt by clicking (Arc Lightning's three, trample).
6. Attackers stay private until sent (the other player sees "Choosing attackers" only).
7. A "may" asked once (see the rules note).
8. Truthful cancel words ("Cancel Electrolyze" vs "Stop choosing"), and Cancel at the mode step.
9. Done at the count for the other picking questions that list cards one at a time (enlist, exert,
   splice, crank, reveal) and for the "tap creatures that share a type" cost, which still finish
   on the last click.
10. Gems on combat choices (attackers and blockers keep their own colours) and on the tray tiles of
    trays other than a cost's.

*(2026-12-21, a documentation check: all ten were then built, and released with this spec in 1.97.0.
Items 1, 2, 4 (targets), 7 (Decision 53: the "may" is asked at resolution, which settles the rules
note above), 8 (the words), 9 and 10 in spec 0176; items 3, 5 and 6 in spec 0177; Cancel at the mode
step in spec 0180; taking back a land tapped for mana in spec 0183.)*

## How it is built

- **Worker** (`forge-worker/.../game/`):
  - `CostPicks.waitsForDone(most, chosen, full)`: several needed, at least one picked, and the
    count reached (or nothing left to pick) -- then one more question, `picks:done` plus every
    take-back, before the answer goes back to the game. `CostPicks.picking(..., least, most)` puts
    the count on the picking (`least`, `most`).
  - `MatchController.selectTargets`: Cancel (`target:cancel`) only when `targetsCancellable`
    (not a trigger, a copy, or an optional trigger); the gate's "no" is refused otherwise
    (`mandatory`). At the count, `askTargetsDone` asks Done (and Cancel where legal). The targets'
    `arrange` carries `may: true` for an optional trigger.
  - `MatchController.pickSeveral` (pay windows) and `MatchCostDecision.pickCards` (sacrifice,
    discard, exile, return, tap as a cost): the same Done at the count, with take-backs; a "no" at
    the Done question still backs out of the cost.
  - `scripts/lab.py`: a question that is only Done is pressed by the Lab itself (`press_done`,
    on unless a scenario turns it off), so scenarios see the questions they always saw;
    `check-cost-kinds.py` tap-two reads the board once the ability has been on the stack (the
    board between the second pick and Done is not yet paid).
- **Page** (`frontend/src/`):
  - `battlefield/choosing.ts` (pure): `pickGems` (the numbers: targets, then picks, then discards),
    `pickCount` / `countLine` ("1 of 2"), `doneOf` / `doneWords` (the Done button: the game's Done,
    or a pass for "up to"), `declineOf` (the one "no" of a may trigger), `actCancel` (Cancel only
    where legal and never beside a decline).
  - `battlefield/PickGem.tsx` and `game.css` `.bf-gem` / `.bf-gem-chosen`: the gem (named colours
    only, `--inside-mid` layer, still under reduced motion).
  - `Board.tsx`: a `gems` map; the gem and gold edge on battlefield, hand and stack cards; the
    "Target" tag only where no gem is drawn. `GameScreen.tsx`: the gems from the targets, the
    picks held between questions and the discards; the life total's gem; the act button's Cancel
    and Esc through `actCancel`; a Done-only question opens the same window as the picks before
    it. `interaction.ts`: `picks:done` / `cost:done` are never listed as choices.
    `QuestionWindows.tsx`: the Done button, "N of M", one decline.
  - `match.ts`: `targets.may`, `picking.least` / `picking.most`.

## Checks

- **F-0175-A** (one look): the gem numbers in the order chosen -- targets, picks, discards; none for
  nothing chosen; the gem and gold edge on the chosen cards and life, no TARGET tag.
  `choosing.test.ts`, `fixes0175screen.test.tsx`.
- **F-0175-B** ("1 of 2"): the count only when several are needed, from the game's own numbers.
  `choosing.test.ts`, `fixes0175screen.test.tsx`, `fixes0109screen.test.tsx`.
- **F-0175-C** (one click / Done): one target needed -- no Done, the click answers; the count
  reached -- the worker waits (`Choosing0175Test.severalPicksWaitForDoneAtTheCount`) and the page's
  Done sends `picks:done` / `cost:done`, never listed; a second click on a picked card sends its
  take-back. `choosing.test.ts`, `fixes0175screen.test.tsx`, `CostPicksTest`.
- **F-0175-D** (one "no", Cancel where legal): Flametongue Kavu's trigger has no cancel answer,
  Boggart Shenanigans' has one, Shock has one (`Choosing0175Test.cancelOnlyWhereBackingOutIsLegal`);
  the page shows the decline only for a may trigger, the act-button Cancel only for a spell or other
  backing-out question with no decline. `choosing.test.ts`, `fixes0175screen.test.tsx`.
- **F-0175-E** (private picks, Decision 39): the waiting screen draws no gem; the picks travel only
  on the asker's question (the server's DecisionLayout, unchanged). `fixes0175screen.test.tsx`;
  real page: `e2e/match-choosing.spec.ts` (the host sees the ring and no gem).
- **Mutation check** (each made by hand and put back): the page -- Cancel beside a may's decline,
  no gem on battlefield cards, Done listed as a choice, "Done with no target" beside the decline,
  Done sending a pass -- each caught; the worker -- Cancel on every trigger, Done for a single pick,
  the "may" read only from a parent ability -- each caught.
- **Lab**: every scenario in CI's list, run locally on this branch's worker.
- **Real page** (stack B, 2026-12-11, passed): `e2e/match-choosing.spec.ts` (a real game, the
  guest's questions said as the worker says them on a table of the guest's own cards, real mouse
  clicks): pickable glow; gem 1 with "1 of 2"; the host's ring with no gem; gem 2 on the other
  player's life and "Done with two targets" sending `picks:done`; a cost's pick taken back by a
  second click; Shock answered by one click; a hand card picked to discard (gem at the top middle);
  a spell on the stack chosen (its gem kept at the battlefield's size, `.bf-stack-slot > .bf-gem`).
  Pictures: `local/notes/phase-12/shots/0175/`.
