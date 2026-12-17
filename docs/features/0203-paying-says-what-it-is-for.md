# 0203 — Paying a tax or an "unless" says what it is for

**Status:** **Approved by the owner 2026-12-14** as Phase 12 **Decision 72** (attack and block taxes,
Canvas 25 v2 "A: under the Bears") and **Decision 73, first bullet** (paying for an opponent's
"unless you pay", Canvas 27 v1 section A). **Built (on main), not released.** *(2026-12-17, a documentation check: released in 1.101.0.)*
**Follows:** Phase 12 Gate 9 defects **B4-D3** (Propaganda's tax read "Pay {2} for Grizzly Bears's
ability", `local/notes/phase-12/gate-9/fix-research-screen.md` item 2) and **G9-B2-D06** (paying for
Make Disappear read "Cancel Make Disappear -- it goes back to your hand",
`local/notes/phase-12/gate-9/fix-research-rules.md` #7). No Forge patch.

## Why

Two payments did not say what they were for, and their "no" button said something untrue.

- **Attack and block taxes** (Propaganda, Ghostly Prison, Sphere of Safety, Archangel of Tithes,
  War Cadence and the rest). The engine pays the tax with an empty ability hosted by the creature
  (`CombatUtil.checkPropagandaEffects`, `payRequiredBlockCosts`), so the window called it the
  creature's own ability ("Pay {2} for Grizzly Bears's ability"), drew a small ABILITY card for the
  Bears on the stack, and its button read "Cancel Grizzly Bears / The ability is not used". Nothing
  named Propaganda.
- **"Unless you pay"** (Make Disappear, Mana Leak, Rhystic Study, about 680 cards). The worker sent
  no words for the payment, so the window said only "Pay the mana", and the button -- written for
  backing out of casting your own spell -- read "Cancel Make Disappear / It goes back to your
  hand", while really not paying lets Make Disappear counter your spell.

## What it does (plain English)

**A tax.** RudeLeft attacks with Grizzly Bears into Pat's Propaganda. The window comes from
Propaganda: its small picture in the corner, the from-line PROPAGANDA, the title "Pay {2} for
Grizzly Bears to attack", the line "Propaganda: pay it, or pass and Grizzly Bears doesn't attack.",
and the escape button "Don't attack with Grizzly Bears / Nothing is spent." The window points at
the Bears; the two "still to pay" coins sit at the Bears' foot (each mana ball flies there), and
Propaganda is lit in Pat's colour. No ABILITY card. A block tax reads "Pay {2} for Wall of Wood to
block" and "Don't block with Wall of Wood". Two taxes at once (Propaganda and Ghostly Prison) are
both named -- "PROPAGANDA AND GHOSTLY PRISON", "Pay {4} ...", "Propaganda and Ghostly Prison: pay it,
or pass ..." -- with the first one's picture, and both lit.

**An "unless".** RudeLeft casts Make Disappear at Pat's Giant Growth. As it resolves, Pat is asked
"Pay {2} for Giant Growth?" with the line "Make Disappear: counter Giant Growth unless its controller
pays {2}." and the escape button "Don't pay / Giant Growth is countered." No corner picture: the
window points at Make Disappear's stack card, where the coins are, as before. An "unless" that is
not a counter says its own effect: paying for Rhystic Study reads "Pay {1}?", Rhystic Study's
sentence, and "Don't pay / Rhystic Study: RudeLeft draws a card."; a "sacrifice it unless you pay"
reads "Pay {G} for <the card>?" and "<the card> is sacrificed."

## Built

1. **The worker** (`forge-worker/.../game/PayingFor.java`, new; `MatchController.payCombatCost`,
   `MatchController.payCostToPreventEffect`; `GameHost.payingAbout` / `dressPayment` /
   `payingTax`; `ManaPayment.pay` and `chooseAbility` call `dressPayment`).
   - **Tax:** `PayingFor.taxSources` finds the tax's sources by the engine's own loop
     (`CombatUtil.getAttackCost` / `getBlockCost`: each static ability in
     `ZoneType.STATIC_ABILITIES_SOURCE_ZONES` whose `getAttackCost(attacker, defender, [])` or
     `getBlockCost(blocker, attacker)` is not null), an effect's static named by the card that made
     it (`Card.getEffectSource`, War Cadence). Exert and enlist (`OptionalAttackCost`, the creature's
     own) are not taxes: no attacker list is passed, as for any creature that did not choose them;
     a payment with no tax source keeps its old words. While the tax is paid, the payment
     question's subject is replaced: `name` the sources ("Propaganda and Ghostly Prison"), `kind`
     "tax", `tax` "attack" | "block", `creature`, `card` and `seen` the creature, `source` (the
     first source on the battlefield, the picture) and `sources` (every source on the battlefield,
     lit), `pay` "for Grizzly Bears to attack"; the prompt is "Propaganda: pay it, or pass and
     Grizzly Bears doesn't attack."; its `payments` steps say `kind` "tax" (`GameHost.record`).
   - **"Unless"** (an ability with `UnlessCost`, all-mana costs only -- another cost keeps the
     engine's own "(or: ...)" confirm words): the prompt is the asking ability's sentence, its
     stack words with the target named, or the card's own words when the stack's drop the "unless"
     (a trigger: Rhystic Study); the amount asked replaces the script's word for it ("{X}"). The
     subject (still the asking card) gains `cancel` "decline", `unless` (a counter's targets, or
     the card itself for "sacrifice it unless"), and `decline`: "Giant Growth is countered.", "<card>
     is sacrificed.", "Nothing happens." for an `UnlessSwitched` ability, else "<card>: <the stack's
     words before unless>." Echo and cumulative upkeep keep their words.
   - The dressing lasts only for that payment (`try` / `finally`) and only for that ability, so a
     mana ability paid inside it is not dressed.
2. **The page.** `match.ts` reads the new `about` fields. `matchText.tsx` `cancelWords`: `cancel`
   "decline" -> "Don't pay" with `decline` (and what you tapped, when something was); `kind` "tax"
   -> "Don't attack with <creature>" / "Don't block with <creature>" with "Nothing is spent." (or
   what untaps). `QuestionWindows.tsx`: `payTitle` "Pay {2} for Giant Growth?" ("Pay {1}?" when it
   is no one card); `sourceOf` takes `about.source` first (the tax's picture); no corner picture
   for an "unless". `Board.tsx`: `stackPayAt` draws the "still to pay" coins at the foot of that
   card (`.bf-owe-foot`, at `LEVEL.stackSplit`, the words hidden as on an ability's card) instead
   of the stack's next spot; `sourceLight` lights the sources as a pointed stack card's source is
   (gold yours, the other player's colour theirs, Decision 61). `GameScreen.tsx` passes both for
   the payer's tax question, and `stackPayAt` from the payment record (`kind` "tax", `for`) for the
   other player while the balls fly. `payingAbility` (spec 0184's ABILITY card) is unchanged: a
   tax is not `kind` "ability".
3. **The Lab.** `groups-2.json` CH-UNLESS-PAY's `asked` step holds the subject (`cancel` "decline",
   `unless` "Giant Growth", `decline` "Giant Growth is countered.") and the prompt;
   `groups-4.json` SA-ATTACK-COST's holds `name` "Propaganda", `kind` "tax", `tax` "attack",
   `creature` "Grizzly Bears" and the line, and its witness is the payment question about
   Propaganda (was: about the Bears). The batches' `asked` steps gained the optional `about`
   (Lab) and `contains` (Lab: the prompt; page: the window) (`steps_batch2.py`, `steps_batch4.py`,
   `groups-steps-2.ts`, `groups-steps-4.ts`).
4. **Protocol** (`protocol/README.md`): the new `decision.about` fields and `payments` kind "tax".

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0203-A | Propaganda's tax through the engine's real `checkPropagandaEffects`: the sources found by the engine's loop; the question's subject names Propaganda (`kind` "tax", `tax` "attack", the Bears pointed at and seen, Propaganda's picture and light, `pay` "for Grizzly Bears to attack"), the prompt line, no "'s ability"; a Forest tapped is a `payments` step of kind "tax" about the Bears, told to seat 2; passing: not paid | `PayingFor0203Test.propagandaNamesItselfAndTheAttack` |
| F-0203-B | Propaganda and Ghostly Prison: both named in the from-line and the line, the first's picture, both lit, {4} owed | `PayingFor0203Test.twoTaxesAreBothNamed` |
| F-0203-C | A block tax (Archangel of Tithes attacking) through `payRequiredBlockCosts`: "to block", the blocker pointed at | `PayingFor0203Test.aBlockTaxSaysToBlock` |
| F-0203-D | Make Disappear's "unless" through the controller's real `payCostToPreventEffect`: the prompt "Make Disappear: counter Giant Growth unless its controller pays {2}.", the subject still Make Disappear with `cancel` "decline", `unless` "Giant Growth", `decline` "Giant Growth is countered."; passing: not paid; the next payment is not dressed | `PayingFor0203Test.anUnlessSaysWhatPassingDoes` |
| F-0203-E | Rhystic Study's "unless": the card's own sentence (the stack's drop "unless"), no title card, "Rhystic Study: Bob draws a card." | `PayingFor0203Test.anotherUnlessSaysItsEffect` |
| F-0203-F | On the real game screen: the tax window's from-line, Propaganda's picture, title, line, "Don't attack with Grizzly Bears / Nothing is spent." (clicking it answers no); the coins at the Bears' foot, no ABILITY card, Propaganda lit in the other player's colour | `pay0203screen.test.tsx` |
| F-0203-G | The block form (War Cadence: "to block", "Don't block with Wall of Wood", the coins at the Wall's foot) and two taxes (both named, the first's picture, both lit, four coins) | `pay0203screen.test.tsx` |
| F-0203-H | The "unless" window: "Pay {2} for Giant Growth?", the sentence, "Don't pay / Giant Growth is countered.", no corner picture, the coins on Make Disappear's stack card | `pay0203screen.test.tsx` |
| F-0203-I | The words alone: `cancelWords` and `payTitle` for attack, block, an "unless" with and without a title card, with something tapped | `pay0203screen.test.tsx` |
| F-0203-J | In a real game (Lab): the tax question about Propaganda with its line; the "unless" question with its decline facts and sentence | `scripts/check-groups-4.py` SA-ATTACK-COST, `scripts/check-groups-2.py` CH-UNLESS-PAY (CI's Lab list) |
| F-0203-K | The same by real clicks on stack D, shot from both seats | `frontend/e2e/match-groups.spec.ts` (batches 2 and 4), shots below |

### As built (2026-12-14)

- **Worker.** As above. An "unless" payer's escape counts only what that payer tapped: the
  asking spell's own mana (its caster's lands) sits on the same ability, and without the filter
  "Don't pay" said "What you tapped untaps." before anything was tapped (seen on stack D, fixed,
  F-0203-D holds it).
- **Page.** The escape button's name may take three lines (was two), so "Don't attack with
  Grizzly Bears" is read whole on a 1920 x 1080 screen; the coins at a creature's foot sit side by
  side (not squeezed to the card's width).
- **Bite (TEST-004).** Each new branch removed in turn failed its tests: `ManaPayment` without
  `dressPayment` (4 of 5 worker tests), the unless payer filter (F-0203-D), `cancelWords`'s tax and
  decline branches, `payTitle`'s decline branch, `sourceOf`'s `about.source`, the "unless" picture
  rule, `Board`'s foot coins and the other player's light, and `GameScreen`'s `stackPayAt`
  (`pay0203screen.test.tsx`); restored, all pass.
- **Lab.** CH-UNLESS-PAY and SA-ATTACK-COST PASS with the new `asked` facts and line; the full
  groups-2 and groups-4 runs pass.
- **Real clicks (stack D, 8083, worker and page rebuilt, restart checked).** `match-groups.spec.ts`
  batch 4 SA-ATTACK-COST and batch 2 CH-UNLESS-PAY passed; each recipe now shoots the question
  from both seats. Shots in `local/notes/phase-12/shots/gate-9-groups/`:
  - SA-ATTACK-COST--question--seat1: the window from Propaganda (picture, from-line, "Pay (2) for
    Grizzly Bears to attack", the line), pointing at the Bears, two coins at the Bears' foot,
    Propaganda lit red, "Don't attack with Grizzly Bears / Nothing is spent."; no ABILITY card.
  - SA-ATTACK-COST--question--seat2: no window; "RudeLeft's move -- Making a choice for their
    Grizzly Bears".
  - CH-UNLESS-PAY--question--seat2: "Pay (1) for Giant Growth?" (one Forest already tapped), Make
    Disappear's sentence, no corner picture, "Still to pay" on Make Disappear's stack card, "Don't
    pay / Giant Growth is countered. What you tapped untaps."
  - CH-UNLESS-PAY--question--seat1: no window; "Pat's move -- Making a choice for your Make
    Disappear".
- **Seen, not this spec's:** the other player's waiting line during a tax still says "Making a
  choice for their Grizzly Bears" (the creature, as the window points), not Propaganda; and the
  tax's source is lit only on the payer's screen.

## Follow-ups

- **Non-mana "unless" costs** ("unless that player pays 3 life", "unless they sacrifice a land")
  are asked as a yes/no confirm with the engine's own words, as before; not changed here.
  Trigger: the owner asks, or a Gate 9 group shows one reading wrong.

## Amendments

None.
