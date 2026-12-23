# 0176 — Phase 12 Standard 4, step 3: the rest of clicks and choices

**Status:** **Approved by the owner 2026-12-11 (by prompt)**, Phase 12 Gate 6, Canvas 10 v1-v4
(`local/notes/phase-12/canvases/canvas-10-clicks.html` and its v2-v4), Decisions 36, 37, 38, 40,
41, 44 and 53 (`docs/history/phases/phase-12/PHASE_12_DECISIONS.md`), built in steps by Decision 44. The approved
standard is `docs/standards/PHASE_12_APPROVED_STANDARDS.md` Standard 4; the research is
`docs/history/phases/phase-12/standards/GATE_6_CLICKS_PROPOSAL.md`. Where a Decision differs from the proposal,
the Decision wins.
**Built:** on branch `p12-clicks2` (from main 43fd425b); not pushed, not released. *(2026-12-17, a documentation check: released in 1.97.0.)*
**Follows:** spec 0175 (step 2: the gem, "1 of 2", Done at the count, one "no"), whose "Later
steps" list this spec takes up; spec 0173 (windows point at their card); 0170-0172 (Standards 1-3,
which still bind; the one-key-one-owner rule of 0170 is extended here, not replaced).

## Split

Spec 0175's later steps are ten items. This spec builds items 1, 2, 4 (targets), 7, 8, 9 and 10.
Items 3 (ordering by clicking pictures), 5 (damage dealt by clicking, orange damage gems) and 6
(attackers private until sent) each change what the worker sends and how a whole window works;
they go to a later spec, its number given by the coordinator *(2026-12-21, a documentation check:
spec 0177)*. Two parts of the items built here
are not built (see "Not built").

## What the player sees (plain English)

- **A wrong click shakes the card, then says why** (Decision 40). Casting Doom Blade, you click
  Gladecover Scout: the card gives a short shake, then a small note at it reads "Hexproof: your
  spells and abilities can't target it." The note goes after about three seconds. The targets you
  had picked stay picked. Shroud reads "Shroud: nothing can target it."; protection "Protection:
  Doom Blade can't target it."; a card another card protects "Asceticism: Doom Blade can't target
  it."; anything else "Doom Blade can't target it." When the game gives no reason, the note says
  today's words: "Nothing to do with this card right now". On your own move (nothing being asked),
  a click still only selects the card, as before: no shake.
- **Enter and Esc** (Decision 41). Enter presses the window's gold button (Done with two targets,
  Deal 1 damage, ...). Esc presses the window's decline ("Don't deal 1 damage", "Don't pay"), its
  Start over, or the action button's Cancel. A trigger that must happen has neither, so Esc does
  nothing there. No number keys choose anything.
- **Take back a target.** Electrolyze with Hill Giant chosen: click Hill Giant again and it is
  taken back; its gem goes, and you pick again. A life total chosen is taken back the same way.
- **A "may" is asked once** (Decision 53, keeping the rules' order). Boggart Shenanigans: its
  target is chosen when it goes on the stack, with no "no" there (no decline, no Cancel). When it
  resolves, one window asks "Deal 1 damage" or "Don't deal 1 damage". Before, the player could
  say no twice.
- **Cancel says what comes back** (canvas 10: "Shock goes back to your hand, your lands untap").
  The action button: "Cancel Shock — It goes back to your hand. Nothing is spent." With lands
  tapped, what was paid comes first, because the button shows one line: "What you tapped untaps.
  It goes back to your hand." With a Treasure sacrificed for mana: "Treasure's mana stays in your
  pool." The whole sentence is the button's tooltip. Choosing new targets for a spell already on
  the stack (Redirect's kind of effect): "Stop choosing — Lightning Bolt keeps the targets it had."
- **Done at the count everywhere.** Enlisting, exerting, splicing, cranking, revealing cards from
  hand for a cost, and "tap two untapped creatures that share a creature type" now show "1 of 2",
  the gold gem, take-back, and wait for the gold Done, like every other question with several
  picks. Before, the last click finished at once.
- **Gems on combat and search trays.** Attackers and blockers you select wear the gold gem with
  their order (combat keeps its own ring; no gold edge, no check mark). A library search's picked
  tiles wear the gem, and the tray shows the gold "Done with one card" once something is picked.

## Not built (blocked; for the owner)

1. **Cancel at the mode step** (item 8's second half). For a spell, the game engine accepts a
   mode choice with no mode chosen and goes on casting; there is no legal way back out at that
   step without changing the engine, which this project does not do. *Later (2026-12-11, Decisions 54
   and 55):* research found Forge asks the mode before the card moves or anything is paid, so
   spec 0180 builds this Cancel in the worker with no engine change.
2. **Take-back of a land tapped for mana** (item 4's second half). Untapping one land mid-payment
   can't be undone cleanly inside the engine's payment for every cost (sunburst, X); the page's
   mana symbols also only count up today. It needs its own spec with Lab scenarios (a basic land,
   a Treasure, a pain land). Cancel still untaps everything that can be untapped, as before.
   *Later (2026-12-11, Decision 54):* spec 0183 builds it in the worker with no engine change: the
   game's own undo of the one mana ability, and the cost put back to what it was before that mana;
   sunburst counts the mana that paid, so a taken-back mana is not counted; X on a card that counts
   its colors is refused with a reason; the page's symbols count back down.

## Calls I made (Standard 4 is silent)

- Wrong-click note: the card's reason from the game, shown at the card (the same small note as
  today's "Nothing to do with this card right now"), about 3.6 s; the shake is 0.32 s, 5 px,
  still under reduced motion (the note alone).
- The words for each reason (above), "can't target it" kept short; no "Forge" anywhere.
- Enter presses only a single lit gold button inside a window that is not peeked through; a
  focused button keeps Enter for itself. Esc presses a button marked as the window's decline.
- A may trigger's resolution window names its buttons for the effect ("Deal 1 damage" / "Don't
  deal 1 damage"), from the trigger's own words; "Yes" / "No" when there are none.
- Cancel's words: "What you tapped untaps", "Treasure's mana stays in your pool", "Stop
  choosing"; what was paid first on the one-line button, the whole sentence as its tooltip
  (the button's sub line was already cut at one line before this spec).
- Enter on a card just clicked on the table (it keeps the focus) presses the window's gold
  button, not the card again: found on stack B, where Enter after a take-back clicked the card.
- Enlist, exert, splice and crank wear the pick sign of their nearest kind (enlist and exert
  "other", splice "reveal", crank "other").
- Combat's gems keep combat's colours: the gem on, the gold edge and the tick seal off.

## How it is built

- **Worker** (`forge-worker/.../game/`):
  - `WhyNot.target(sa, entity, viewer)`: the reason a card or player can't be targeted, from the
    engine's own static ability (shroud, hexproof, protection, another card), in game words.
  - `MatchController.selectTargets`: every target question sends `unavailable` (the battlefield's
    cards and players not offered, with their reason) and the take-backs (`unpick:<id>`, accepted
    by the gate, not listed); `targetsSoFar` adds `back`. A may trigger's target step has no
    cancel (`targetsCancellable`); its `may` flag is still sent. New targets for a spell on the
    stack mark the subject `cancel: "stop"`.
  - `GameHost.refundFacts`: the subject's `untap` (an undoable mana ability paid) and `kept`
    (sources whose mana stays in the pool), for the asker only.
  - `CostPicks` `ENLIST`, `EXERT`, `SPLICE`, `CRANK`; `pickSeveral` for enlist, exert, reveal,
    splice and crank; `MatchCostDecision`'s same-colour reveal and shared-type tap ask Done at the
    count with take-backs.
- **Page** (`frontend/src/`):
  - `battlefield/choosing.ts`: `targetTakeBack`, `isWrongClick`, `wrongWords`, `keyButton`,
    `WRONG_NOTE_MS`.
  - `GameScreen.tsx`: a target's take-back, the wrong click's shake and note (`WrongNote`), Esc
    and Enter owners (`keys.ts` `Enter`, `layers.ts` `ENTER_ORDER`), combat's gems.
    `Board.tsx`: the shake class; the gem on combat-marked cards. `game.css`: `.bf-shake-*`,
    `.gs-wrong-note`.
  - `TriggerWindows.tsx`: the may's buttons named for the effect; declines and Start over marked
    for Esc. `QuestionWindows.tsx`: the decline marked for Esc. `CardTrays.tsx`: the search
    tray's gems and gold Done.
  - `match.ts`: `targets.back`, `about.untap` / `kept` / `cancel`. `matchText.tsx`:
    `cancelWords`, `spentWords`.

## Checks

- **F-0176-A** (wrong click, Decision 40): a card not offered while asked shakes and shows the
  game's reason, the picks kept, nothing answered; none on your move or the stack.
  `choosing0176.test.ts`, `fixes0176screen.test.tsx`; the reasons from the engine:
  `Choosing0176Test.theReasonACardCantBeTargeted`.
- **F-0176-B** (target take-back): a chosen target clicked again sends `unpick:<id>`; the worker
  removes it and asks again. `choosing0176.test.ts`, `fixes0176screen.test.tsx`; in a real game:
  Lab `check-take-backs.py` `untarget` (Ghostly Flicker: a land picked, taken back, two others
  picked; the spell on the stack targets those two).
- **F-0176-C** (keys, Decision 41): Enter presses the lit gold button, Esc the decline or Cancel,
  neither on a trigger that must happen; no number keys. `choosing0176.test.ts`,
  `fixes0176screen.test.tsx`.
- **F-0176-D** (a may asked once, Decision 53): no cancel at a may trigger's target step
  (`Choosing0176Test.aMayTriggerHasNoNoAtItsTargets`; `Choosing0175Test` updated), the
  resolution window named for the effect. `fixes0176screen.test.tsx`.
- **F-0176-E** (Cancel's words): nothing spent / lands untap / mana kept / Stop choosing.
  `choosing0176.test.ts`, `Choosing0176Test.nothingPaidNothingToSay`.
- **F-0176-F** (Done at the count): enlist, exert, splice, crank and reveal signed and counted
  (`Choosing0176Test.theOtherPickingQuestionsAreSigned`).
- **F-0176-G** (gems on combat and trays): attackers selected wear gems 1, 2 with combat's ring;
  the search tray's gem and Done. `fixes0176screen.test.tsx`, `fixes0071.test.tsx`.
- **Mutation check**: listed in the build report.
- **Real page** (stack B): `e2e/match-clicks.spec.ts`. Pictures:
  `local/notes/phase-12/shots/0176/`.
