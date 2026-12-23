# 0183 — Take back one land tapped for mana, and two small fixes

**Status:** **Approved by the owner 2026-12-11 (by prompt)**, Phase 12 Decision 54 (the owner's
"Both", `docs/history/phases/phase-12/PHASE_12_DECISIONS.md`). It finishes the part of spec 0176 that 0176 could
not build ("Not built", item 2). Two small fixes the owner found in 0180's pictures come with it.
**Built:** on branch `p12-untap` (from main c4bb1767); not pushed, not released. *(2026-12-17, a documentation check: released in 1.97.0.)*
*(2026-12-21, a documentation check: two looks here were changed later. The gold TAP sign is gone: a land in the payment wears a gold edge and the one grey tap mark on its top-left corner, and a click on the land or that mark still takes it back (spec 0211, Decision 85). Fix b is gone: no act button grows any more, and Cancel reads "Cancel" over its short result, the rest in its hover note (spec 0255, Decision 122).)*
**Follows:** spec 0176 (a wrong click says why; Cancel says what comes back), spec 0070 (cards
picked for a cost wear a sign, and a click takes one back), spec 0062 (each mana flies to the
symbol it paid).

## What the player sees (plain English)

- **Take back one land.** You cast Lightning Strike ({1}{R}) and tap the wrong Mountain first.
  While you are still paying, that Mountain wears the TAP sign. Click it again: it untaps, its red
  leaves what was paid, the lit {R} on the card goes dark again, and the payment asks for {1}{R}
  as before. Then pay with the lands you meant to. Both players see the symbol go dark.
- **Which permanents can be taken back.** Any permanent tapped for this payment whose tapping only
  made mana:
  - a basic land, or a land making two colors (Taiga);
  - a mana creature (Llanowar Elves), when it can tap at all;
  - mana that paid a hybrid symbol ({R/G}), a phyrexian symbol ({B/P}) or X: the cost goes back to
    exactly what it was before that mana.
- **What can't, and the note that says why** (spec 0176's wrong click: a shake, then the note at
  the card):
  - a land whose mana did more than make mana (Shivan Reef's red deals 1 damage to you, City of
    Brass, any land whose tapping set off a trigger): "Its mana can't be taken back: tapping it did
    more than make mana."
  - a creature or artifact tapped for convoke or improvise: "It was tapped for convoke. Cancel to
    start over." (or improvise).
  - a permanent tapped before you started paying: "It was tapped before you started paying for
    this."
  - mana already used elsewhere, a mana ability that was itself paid for with mana, a symbol that
    other mana then finished ({2/R} paid with green, then its last {1} paid by another land), or X
    on a spell that counts the colors spent on it: a note each.
- **A Treasure or Lotus Petal** is sacrificed for its mana: it is gone, so there is nothing to
  click and nothing to take back. Cancel already says "Treasure's mana stays in your pool."
- Cancel still untaps everything that can be untapped, as before.

### Fix a: every mode is a button

A modal spell's "Choose one" window lists each legal mode as a button, even when only one mode is
legal (Abrade with no artifact anywhere). Before, a single legal mode had no button in the window;
it was only under "List choices" or by clicking the card.

### Fix b: Cancel says its whole sentence

The action button's Cancel grows upwards to show its whole sentence ("It goes back to your hand.
Nothing is spent. (Esc)") instead of cutting it off at 1920x1080. It grows into the place
"All attack" uses, which is empty while a Cancel shows. Every other action button is unchanged.

## Calls I made

- The sign on a land tapped for mana is spec 0070's TAP sign, not leaning (the land is tapped
  already); it has no gold number and no Done (a payment has no count).
- The take-back undoes exactly what that one mana did to the cost, read from the game before and
  after it paid (which symbols were unpaid, what X was paid with), and uses the game's own undo of
  the mana ability (the same undo the game uses when a whole spell is cancelled). No Forge patch.
- A mana ability that also does something else (a SubAbility, such as a pain land's damage) is
  never taken back: the game would give the mana back but not the damage.
- A sacrificed source is not named on the question at all.
- Sunburst and converge count the colors of the mana that paid; a taken-back mana is no longer
  in that list, so they count right.

## How it is built

- **Worker** (`forge-worker/.../game/`):
  - `ManaPayment.pay` keeps a `Tapped` record for each permanent tapped for this payment: its
    ability, the mana it made, the mana of it that paid, and the change it made to the cost.
    Before each question it offers the take-back-able ones as picks (`CostPicks.MANA`, TAP) and
    each other tapped permanent's reason (`unavailable`). An `unpick:card:N` answer runs
    `takeBack`: the mana back into the pool and out of the payment, Forge's `SpellAbility.undo()`
    (the mana leaves the pool, the permanent untaps), the ability out of the payment's list
    (`MagicStack.clearUndoStack`), and the cost's symbols and X put back (`undoChange`).
  - `ManaPayment.whyNotBack`: the reasons, from Forge's facts only.
  - `Payments.takenBack` / `GameHost.takenBack`: a payment record with no mana and `back`, the
    step it takes back, so both seats' pages put that step's symbols out again.
  - `GameHost.noteConvoked` (called by `MatchController.chooseCardsForConvokeOrImprovise`): which
    creatures or artifacts were tapped for convoke or improvise, for the reason.
- **Page** (`frontend/src/`):
  - `match.ts`: a payment record's `back`.
  - `battlefield/manaBalls.tsx`: a step taken back lights no symbol.
  - `battlefield/choosing.ts`, `QuestionWindows.tsx`, `GameScreen.tsx`: a payment's picks have
    no gem and no Done, and keep the payment's own window.
  - `battlefield/interaction.ts`: a spell's modes are always listed (fix a).
  - `battlefield/game.css`: the Cancel action button grows upwards (fix b).
- **Lab:** `scripts/check-mana-take-back.py`, in CI's Lab list as `mana-take-back`.

## Checks

- **F-0183-A** (the cost goes back to what it was): `Payment0183Test.aTakeBackOwesWhatThatManaPaid`
  (a basic land's red, generic, hybrid, {2/R} with green, phyrexian, a two-color land) and
  `xGivesBackItsColor`. On the page, `fixes0183.test.ts`: a step taken back lights nothing, what
  is owed is the take-back's, a later step still lights, and the snapshot keeps `back`.
- **F-0183-B** (what can't be taken back says why): `Payment0183Test.sacrificedManaCantComeBack`,
  `aPainLandsColorCantComeBack`, `aMountainCanUnlessItsManaMoved`, `aPartOtherManaFinishedStays`,
  `theWords`.
- **F-0183-C** (the sign and the click): `Payment0183Test.theSignAndItsAnswer`;
  `fixes0183screen.test.tsx`: a click on the TAP-marked land sends its take-back, an untapped land
  still pays, no gem and no Done.
- **F-0183-D** (fix a): `fixes0183.test.ts` and `fixes0183screen.test.tsx`: Abrade's one legal
  mode is a button and one click.
- **F-0183-E** (fix b): `fixes0183screen.test.tsx` (the whole sentence is on the button), and the
  real page at 1920x1080 (below).
- **Real game** (Mechanics Lab, `scripts/check-mana-take-back.py`): `basic` (Mountain), `dual`
  (Taiga), `creature` (Llanowar Elves), `hybrid` (Manamorphose), `phyrexian` (Vault Skirge), `x`
  (Blaze, X = 2) are each tapped first and taken back: the next question owes what was owed
  before, the permanent is untapped, both seats' records take the step back, and the spell then
  resolves. `pain` (Shivan Reef's red), `sacrificed` (Lotus Petal) and `convoke` (Stoke the
  Flames with two Raging Goblins, a Mountain taken back) check the reasons. No take-back is ever
  an option on the wire.
- **Real page** (`frontend/e2e/match-mana-take-back.spec.ts`): pictures in
  `local/notes/phase-12/shots/0183/`.
