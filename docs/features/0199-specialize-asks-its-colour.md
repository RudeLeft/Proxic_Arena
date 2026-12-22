# 0199 — Specialize no longer ends the game

**Status:** **Approved by the owner 2026-12-14** (the fix proposed in the Gate 9 research; worker
only, no new look, released on its own). **Built (on main), not released.** *(2026-12-17, a documentation check: released in 1.101.0.)*
*(2026-12-21, a documentation check: everything this spec left open has since been settled. Spec 0207 (Decisions 75 and 76, 1.103.0): a specialized face wears its own picture, and the other player's report says "... specialized into ..." with no "→ battlefield" tag; Canvas 31 chose no chosen-colour sigil (found items 1-3). Spec 0208 (Decision 81, 1.103.0): the 17 other cost forms are paid, and the safety net takes back a cost the worker still can't pay on a player's own action (Follow-ups). The KW-FACE-DOWN witness failure was the Lab runner, fixed 2026-12-14 (ROADMAP Flakes).)*
**Follows:** Phase 12 Gate 9, batch 1's defect B1-D1 (`local/notes/phase-12/gate-9/defects-batch1.md`),
researched in `local/notes/phase-12/gate-9/specialize-research.md`; Phase 8's question record
(`forge-worker/src/test/resources/forge-questions.tsv`).

## Why

Nineteen digital-only cards from the Alchemy Baldur's Gate set have **Specialize**: pay some mana,
choose a colour, discard a card of that colour (or its basic land), and the creature turns into a
stronger version of that colour. They are in the playable pool. Using Specialize ended the whole
game with "Something went wrong, so this game has no winner": the game asks for the colour as part
of the cost, and the worker had no answer wired up for that cost (`CostChooseColor`), so it stopped
the match loudly (PHASE_06 §6.105, STUB-002).

It was missed because the record called the cost **unreachable**, "proven" by a test that searched
the card scripts for `ChooseColor<` and found none. The engine builds that cost in Java from the
Specialize keyword (`CardFactoryUtil`), never from a card script, so the proof passed while the
cost was live (research §1). The research found no other cost built this way.

## What it does (plain English)

A player uses Skanos, Dragon Vassal's Specialize {4}: they pay {4}, the game asks "Skanos, Dragon
Vassal: choose a color." with the five mana-symbol buttons (the window colour choices already use,
pointing at Skanos), then asks which card to discard. Choose White and discard a Plains: Skanos
becomes Skanos, White Dragon Vassal, with lifelink. Choose a colour with no card of it in hand
(Black, with no black card or Swamp): nothing can be discarded, so the activation is taken back
whole and the {4} comes back (the lands untap). Only the player using Specialize is asked; the
other player sees the discard and the new face once it happens.

## Built

1. **The worker** (`forge-worker/.../game/MatchCostDecision.java`, `visit(CostChooseColor)`):
   asks the colour as the engine's own human screen does (`HumanCostDecision`): exactly the cost's
   number of the five colours, through the controller's existing colour question
   (`MatchController.chooseColors`, decision kind `chooseColors`, one colour required), with the
   question's subject the card (`GameHost.offerSubject`, so the window points at it, spec 0173).
   The pattern of the `CostChooseCreatureType` override beside it. The discard that follows is the
   existing `visit(CostDiscard)`: with no card of the chosen colour or its basic land type in hand
   it returns null, and the engine cancels the activation and refunds it (`CostChooseColor.refund`
   clears the colour; the mana comes back as for any cancelled activation). No Forge source or
   patch (VEND-001); no frontend change.
2. **The record** (`forge-questions.tsv`): `C CostChooseColor` is ASKS `chooseColors`, 19 cards,
   evidence `Specialize0199Test` and `scripts/check-groups-1.py`.
   `UnreachableQuestionsTest.noCardPaysTheChooseAColourCost`, the false proof, is removed.
3. **The Lab** (`scripts/phase12/recipes/groups-1.json`, FACE-SPECIALIZE, back in CI's `groups-1`):
   Skanos and five Forests (one played from hand), a Plains in hand; Specialize with Black, taken
   back with the five Forests untapped (`refunded` step); Specialize again with White, the Plains
   discarded, and Skanos, White Dragon Vassal with lifelink on both seats' tables (`became` step).
   Witness: the `chooseColors` question about Skanos, never asked of seat 2. The two steps are batch
   1's own (`scripts/phase12/steps_batch1.py`, `frontend/e2e/groups-steps-1.ts`).
4. **The browser half** (`frontend/e2e/groups-driver.ts`): an `answer` step also finds a choice by
   its accessible name (`labelsOf`): a colour button is a mana symbol with no text. The second deck
   (`protocol/fixtures/groups-1-second`) holds two Plains (16 Mountains, was 18) so the browser's
   deal can put one in hand.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0199-A | The cost's real source: no card script spells it, 19 cards have Specialize, and Skanos's Specialize holds a choose-a-colour cost and a discard | `Specialize0199Test.specializeIsWhereTheChooseAColourCostComesFrom` |
| F-0199-B | The colour is asked (`chooseColors`, the five colours, one required, "Skanos, Dragon Vassal: choose a color.", the window about Skanos), of seat 1 only -- seat 2's answer is refused -- and the colour picked is the one the card records | `Specialize0199Test.theColourIsAskedOfTheActivatingSeatOnly` |
| F-0199-C | The discard is of the chosen colour: the Plains offered and not the Island; with none in hand, not paid and nothing asked | `Specialize0199Test.theDiscardIsOfTheChosenColour` |
| F-0199-D | In a real game: Black taken back with the mana returned; White asked of seat 1 only, the Plains discarded, Skanos, White Dragon Vassal with lifelink on both tables; the game goes on | `scripts/check-groups-1.py` FACE-SPECIALIZE (CI's Lab list) |
| F-0199-E | The same by real clicks on stack B, shot from both seats | `frontend/e2e/match-groups.spec.ts` (batch 1, `PROXIC_GROUP_ONLY=FACE-SPECIALIZE`), shots below |

### As built (2026-12-14)

- **Worker.** `MatchCostDecision.visit(CostChooseColor)` asks the
  existing `chooseColors` question ("<card>: choose a color.", the five
  colours, as many as the cost needs, all required), pointing the
  window at the card (spec 0173); a short or missing answer returns no
  decision, so the engine takes the activation back. The engine then
  asks the discard of the chosen colour or its basic land type through
  the existing discard question; with none in hand it takes the
  activation back and returns the mana. No engine patch (VEND-001).
- **Bite (TEST-004).** With the override renamed away,
  `Specialize0199Test.theColourIsAskedOfTheActivatingSeatOnly` failed
  ("the colour was asked ... expected not null") and
  `ForgeQuestionRecordTest.everyStatusIsWhatTheCodeDoes` failed (the
  `CostChooseColor` row says ASKS, the code was a loud stop); restored,
  both pass.
- **Ledger.** `forge-questions.tsv` `C CostChooseColor` is ASKS (19
  Specialize cards). `UnreachableQuestionsTest.noCardPaysTheChooseAColourCost`
  was a false proof -- it searched card scripts, but the engine builds
  this cost from the Specialize keyword -- and is replaced by F-0199-A.
- **Lab.** `groups-1.json` FACE-SPECIALIZE is back on and PASSES (6
  runs, alone): Black first (no black card or Swamp in hand), the
  activation taken back and the five Forests untapped (`refunded`
  step); then White, asked of seat 1 only (witness `chooseColors`,
  hidden from seat 2), the Plains discarded, and both seats' boards show
  Skanos, White Dragon Vassal (face `SpecializeW`, lifelink) (`became`
  step). The hidden-information, kinds, snapshot-first, mulligan and
  wording checks are clean over the trace. A declined action is not
  offered again until the game state moves on, so the second
  Specialize comes in main 2, not straight after the take-back -- the
  worker's existing rule, kept.
- **Real clicks (stack B, 8081, worker rebuilt and its restart
  checked).** `match-groups.spec.ts` with the batch 1 driver passed.
  The browser's second deck gained two Plains (16 Mountain, 2 Plains).
  Driver changes: answers read a button's aria-label when it has no text
  (the colour buttons are mana symbols); a cast, activate or play step
  waits instead of opening "List choices" while an attack or block is
  being declared (that hid "No attacks" and stalled the run); new steps
  `refunded`, `became` and `close-up` (Lab: `close-up` is a no-op).
  Shots in `local/notes/phase-12/shots/gate-9-groups/`
  FACE-SPECIALIZE--{cancelled,colour,specialized,close-up}--seat{1,2}.png:
  seat 1 gets the colour window beside Skanos with five mana buttons;
  seat 2 gets no window, only "Making a choice for their Skanos, Dragon
  Vassal" on the rail; afterwards both tables and both close-ups show
  Skanos, White Dragon Vassal, {4}{G}{W}, Legendary Creature - Dragon
  Ranger, 4/4, Lifelink with its sigil.
- **Found on the specialized face, never reached before; recorded, not
  fixed (outside this spec):**
  1. The specialized face has no picture (the tile's placeholder; the
     close-up says "No picture"); the front face showed one.
  2. Seat 2 gets a report "Revealed by Skanos, White Dragon Vassal" --
     the engine reveals the new face -- whose no-picture tile draws the
     card's name over its type line, tagged "-> battlefield" though the
     card never moved.
  3. The chosen colour is not shown on the card (no chosen-colour
     sigil); the new face's name and colours already say it.
- **Seen in passing, not this spec's:** the batch 1 Lab's KW-FACE-DOWN
  (Willbender) witness failed 3 of 5 runs ("seat 2 was asked
  chooseSpellAbilityToPlay"): its hidden check counts any priority
  question to seat 2, whatever the card. Recorded in ROADMAP Flakes,
  Open.

## Follow-ups

- **The safety net** (research §6, option A or B): an unhandled cost on a player's own activation
  taken back instead of ending the game. Not built: it amends §6.105's "fail the match" design and
  needs the owner's decision. Trigger: the owner decides, or a player meets one of the cards below.
- **The 17 other pool cards whose cost form is still refused loudly** (research §2, by code reading
  and script search, not run): paying the cost ends the game, as Specialize did. Trigger: as above.
  - exile from the top of a library (`ExileFromTop<`): Arc-Slogger, Phyrexian Devourer, Royal
    Herbalist, Seasoned Tactician, Storm Elemental, Thought Lash, Whirling Catapult;
  - exile from any player's graveyard (`ExileSameGrave<`): Night Soil;
  - exile `FromTopGrave`: Spinning Darkness;
  - exile with a total mana value: Fabrication Foundry, The Capitoline Triad;
  - exile with a total of mana symbols: Baron Helmut Zemo;
  - exile with a shared card type: Eye of Ojer Taq;
  - exile with at least N card types: Nethergoyf (its escape);
  - sacrifice with different names: Transmutation Font;
  - discard with the same name: Sphinx of the Chimes;
  - put a card from the same graveyard into a library: Jotun Grunt (cumulative upkeep).

## Amendments

None.

*(2026-12-22, a documentation check: the colour buttons' names, which the driver read when a button had no text, went with every other screen-reader piece in spec 0260 item 4 (Decision 125, AGENTS TEST-014); nothing on the screen changed, and the game tests tell a mana button by its picture (`match-helpers.ts` `wordsOf`).)*
