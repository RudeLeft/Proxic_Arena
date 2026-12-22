# 0206 — Must-target and choose-a-source follow the rules

**Status:** **Approved by the owner 2026-12-14** (by prompt, "Rules & choices (2)": two plain
fixes, no new look). **Built (on main), not released.** *(2026-12-17, a documentation check: released in 1.102.0.)*
**Follows:** Phase 12 Gate 9 defects B4-D4 (`local/notes/phase-12/gate-9/defects-batch4.md`) and
G9-B2-D02 (`local/notes/phase-12/gate-9/defects-batch2.md`), researched in
`local/notes/phase-12/gate-9/fix-research-rules.md` §8 (B4-D4) and §5 (G9-B2-D02).

## Why

**Standard Bearer (B4-D4).** Standard Bearer, Coalition Flag and Coalition Honor Guard say an
opponent "must choose at least one Flagbearer on the battlefield if able". The engine's own client
narrows the target list with that rule (`StaticAbilityMustTarget.filterMustTargetCards`, called by
`TargetSelection.chooseTargets` when no other part of the spell also targets). The worker's
`MatchController.selectTargets` offered every legal target instead: with Bob's Standard Bearer and
Grizzly Bears out, Alice's Shock lit both creatures and both players. If she chose the Bears, the
engine refused the targets at the end (`SpellAbility.setupTargets` ->
`meetsMustTargetRestriction`), told the player "Not all target requirements are met." through
`notifyOfValue` with no ability, and took the spell back; the worker dropped a value with no
ability ("value with no report window, not shown"), so Shock went back to the hand with no reason.

**The source chooser (G9-B2-D02).** "A source of your choice" (Harm's Way, the Circles of
Protection, Deflecting Palm; 67 card scripts) is the engine's `ChooseSourceEffect`. It puts four
headings into its list as fake cards ("--PERMANENTS:--", "--SPELLS ON THE STACK:--", "--OBJECTS
REFERRED TO ON THE STACK:--", "--CARDS IN THE COMMAND ZONE:--", ids -1 to -4) and asks again
whenever one is chosen. The worker's `chooseOne` sent them as buttons: a click on one asked the same
question again with no explanation, and the Mechanics Lab's first-option answer looped forever.

## What the player sees

- **Standard Bearer.** Alice casts Shock with Bob's Standard Bearer and Grizzly Bears out: only
  Standard Bearer is lit; neither life total is. A click on the Bears shakes it and its note reads
  "You must choose Standard Bearer if you can." (the wrong-click note every target question has,
  spec 0176). With no Flagbearer out, Shock lights everything it can target, as before.
- **When the engine still refuses** (a spell the engine's own client does not narrow either, such
  as Agony Warp, whose two parts each choose a target): the spell goes back as before, and on the
  caster's next move the act button's note reads "Agony Warp wasn't cast: you must choose a
  Flagbearer if you can." (an ability: "<card>'s ability wasn't used: ..."). That note is the one
  an attack or block the rules refuse already shows (spec 0097, `decision.refused`), in the same
  place and look.
- **Harm's Way.** The "Choose a source" window lists the real sources only (the Bears, Harm's
  Way, the lands), never a "--" heading. No heading look exists in the windows (the list choices
  tray groups by card, not by zone), so the headings are dropped, not restyled.

No new look anywhere: an existing note in its existing place, and fewer buttons.

## Scope

- **Worker** (`MatchController`):
  - `selectTargets` applies the engine's `StaticAbilityMustTarget.filterMustTargetCards` to the
    card candidates when `canFilterMustTarget` (no parent or sub-ability also targets, the
    engine's client's own condition); when it filtered, the players and spells are not offered
    either (the engine's `InputSelectTargets` with `mustTargetFiltered`). The cards and players it
    left out carry "You must choose <card> if you can." as their wrong-click reason
    (`mustChooseNote`). If it leaves nothing and too few targets are chosen, the cast is backed
    out with the refusal note, as the engine's client cancels there.
  - `notifyOfValue`: the engine's `lblInvalidTargetSpecification` message with no ability
    (`isTargetsRefused`, matched against the engine's own localised text) becomes
    `host.offerRefused` for this seat (`mustTargetRefused`, naming the kinds from the engine's
    MustTarget statics that apply, "a Flagbearer"), never dropped.
  - `chooseOne` drops candidates named "--..." (`isListHeading`, the engine's own test in
    `ChooseSourceEffect.hasSourceLeft`); the question stays required, as the engine asks it.
- **Page** (`GameScreen.tsx` `Rail`): on your own priority, `decision.refused` is shown as the act
  button's note (`.gs-combat-notice`, `role="alert"`), as combat already shows it.
- Out of scope: a line under the target window's heading naming the rule (the research's
  optional "Standard Bearer: you must choose a Flagbearer if you can." line) -- a new look, not
  approved.

## Rules and boundaries

- ARCH-002: no rules in Arena. Which targets the rule allows is the engine's filter; when to apply
  it is the engine's client's condition; the refusal is the engine's.
- VEND-001: no engine patch.
- UI-011 / no "Forge" in player text: "You must choose ... if you can.", "<card> wasn't cast: ...".
- PROTO-006: the page never reads the words; it shows `decision.refused` as given.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0206-A | With Bob's Standard Bearer and Grizzly Bears, Alice's Shock is offered Standard Bearer alone (no Bears, no player); the Bears' reason is "You must choose Standard Bearer if you can."; choosing Standard Bearer goes on | `MustTarget0206Test.onlyTheFlagbearerIsOffered` |
| F-0206-B | Narrow: with no Flagbearer, Shock offers the Bears and both players | `MustTarget0206Test.withNoFlagbearerEveryTargetIsOffered` |
| F-0206-C | Through the engine's own `setupTargets`: Agony Warp (two targeting parts, not filtered) with the Bears chosen twice is refused, and the refusal is kept for Alice's next question ("Agony Warp wasn't cast: you must choose a Flagbearer if you can."), not Bob's | `MustTarget0206Test.aRefusedTargetListIsTold`, `theRefusalWords` |
| F-0206-D | The source chooser's list with "--PERMANENTS:--" and "--SPELLS ON THE STACK:--" offers the real cards only, still required | `MustTarget0206Test.theSourceChoosersHeadingsAreNotOffered` |
| F-0206-E | The real game screen: a priority question carrying `refused` shows it as the act button's note; none without it | `frontend/src/battlefield/mustTarget0206screen.test.tsx` |
| F-0206-F | Lab: SA-TARGET-RULE's `mustTarget` (Standard Bearer alone offered) and `wrongClick` (the Bears' reason); CH-SOURCE's `noHeadings` (no "--" option) | `scripts/check-groups-4.py`, `scripts/check-groups-2.py` (CI's `groups-4`, `groups-2`) |
| F-0206-G | Real clicks on stack D: Shock lights Standard Bearer alone, a click on the Bears shows the note; Harm's Way's window has no heading; shots from both seats | `frontend/e2e/match-groups.spec.ts` (batches 4 and 2), shots below |

## Decisions for the owner

None open.

## As built (2026-12-14) -- what was built, not a change to the spec

- **Worker** (`MatchController`): `selectTargets` runs the engine's
  `StaticAbilityMustTarget.filterMustTargetCards` under the same condition as the engine's own
  client (no parent or sub-ability also targets); when a Flagbearer is in play only it is offered,
  and a wrong click on a left-out creature or player gets the wrong-click note "You must choose
  Standard Bearer if you can." (spec 0176's look). If the filter leaves nothing and the minimum
  is not met, the cast is refused with words. `notifyOfValue` no longer drops the engine's
  "Invalid target specification": it sends `decision.refused` ("Agony Warp wasn't cast: you must
  choose a Flagbearer if you can."; an ability reads "X's ability wasn't used: ..."). `chooseOne`
  drops the engine's fake heading cards (names starting "--"), so the source chooser offers only
  real cards and spells.
- **Page** (`GameScreen`): the priority rail shows `decision.refused` in the existing
  `.gs-combat-notice` look (until now it showed only during combat and in the naming window).
  *(2026-12-21, a documentation check: since spec 0251 (1.112.0) the note is the one message-note
  look, `MessageNote` with `.gs-refusal-note`, `role="alert"`, in `GameScreen.tsx`;
  `.gs-combat-notice` is gone and `mustTarget0206screen.test.tsx` reads `.gs-refusal-note`.)*
- **Tests**: `MustTarget0206Test` (F-0206-A..D) and `mustTarget0206screen.test.tsx` (F-0206-E).
  Bites: filter removed -> A fails (all four targets offered); refusal removed -> C fails;
  heading drop removed -> D fails (`card:-1`, `card:-2` offered); `refused={null}` -> E fails.
- **Lab** (F-0206-F): new steps `noHeadings` (batch 2, CH-SOURCE) and `mustTarget` /
  `wrongClick` (batch 4, SA-TARGET-RULE); both groups PASS on this worker (three runs each) and are
  INCONCLUSIVE on main's worker; full groups-2 59/59 and groups-4 65/65 PASS.
- **Real clicks** (F-0206-G) on stack D, both seats, shots in
  `local/notes/phase-12/shots/gate-9-groups/` (SA-TARGET-RULE question/wrong/after seat 1, question
  seat 2; CH-SOURCE question seat 1 and 2, after seat 1). The browser's `noHeadings` accepts the
  card lit on the battlefield (a permanent is chosen there, not in the window).
  `groups-driver.ts`'s `shoot()` gained `settle` (default true): the wrong-click note is a finite
  animation, so its shot is taken without waiting for stillness.
- **Not clicked live**: the refusal path (the engine refusing a whole target list) is proven by
  the worker and screen tests only; with the filter in place it is practically unreachable in a
  real game.
- Evidence: B4-D4 and G9-B2-D02 resolved; batch-2.json and batch-4.json carry the new shots.

## Follow-ups

- **A line naming the rule on the target window** (the research's optional line): a new look.
  Trigger: the owner asks for the rule to be named before a wrong click.

## Amendments

None.

*(2026-12-22, a documentation check: `role="alert"` on the combat and refusal notes went with every other screen-reader piece in spec 0260 item 4 (Decision 125, AGENTS TEST-014); nothing on the screen changed.)*
