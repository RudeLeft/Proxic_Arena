# 0208 — The 17 costs the game couldn't pay, paid; and a safety net

**Status:** **Approved by the owner 2026-12-15** (Phase 12 Decision 81, "make all 17 work + A",
Canvas 32 v2 section C; and Decision 79, "Prove it, then decide", for RD-001). Worker, server test
switch and one line of the page; no new look, no engine patch. **Built (on main), not released.** *(2026-12-17, a documentation check: released in 1.103.0.)*
**Follows:** spec 0199 (Specialize, the same kind of fix), the Gate 9 research
`local/notes/phase-12/gate-9/specialize-research.md` (§2's table of cost forms, §6 option A) and
`local/notes/phase-12/gate-9/item2-research.md` (decision 3).

## Why

Seventeen cards in the playable pool had a cost the worker refused loudly: paying it ended the whole
game with no winner (PHASE_06 §6.105, STUB-002), as Specialize did before spec 0199. The engine's
own screen asks each of them (`HumanCostDecision`); the worker's cost adapter did not. The owner
asked for all of them to work, and for a backstop: a cost the worker still can't pay, on a player's
own spell or ability, takes the action back instead of ending the game.

## What it does (plain English)

- **Arc-Slogger** ({R}, exile the top ten cards of your library: 2 damage): "Exile the top ten
  cards of your library?" Yes exiles the ten and the ability goes on; no takes it back. The same
  yes or no for Phyrexian Devourer, Royal Herbalist, Seasoned Tactician, Storm Elemental, Thought
  Lash and Whirling Catapult.
- **Night Soil** (exile two creature cards from a single graveyard): "from whose graveyard?" (only
  graveyards holding two), then the two, one click each.
- **Spinning Darkness** (exile the top three black cards of your graveyard): nothing to ask; the
  three topmost black cards go, as the engine does.
- **Totals** — Fabrication Foundry (other artifacts with total mana value exactly X), The
  Capitoline Triad (historic cards, total mana value 30 or more), Baron Helmut Zemo (black cards
  with fifteen or more black mana symbols), Nethergoyf's escape (cards with four or more card
  types among them): the cards are picked one at a time, the question keeps count ("Mana value so
  far: 2 of 3."), Done only once the total is reached, and a card that would go past an exact
  total is refused with the reason at a click ("That would make the total mana value 9; it must
  be 3.").
- **Eye of Ojer Taq's craft** (two permanents that share a card type): after the first, a card
  sharing no type is refused ("It shares no card type with Grizzly Bears.").
- **Transmutation Font** (three artifact tokens with different names): a second of a name is
  refused ("You already chose Clue Token: the names must be different.").
- **Sphinx of the Chimes** (two nonland cards with the same name): only cards with a namesake are
  offered; after the first, another name is refused ("It doesn't have the same name as Opt.").
- **Jötun Grunt's cumulative upkeep** (cards from a single graveyard on the bottom of their
  library): the engine asks it while the trigger resolves; "from whose graveyard?" is where the
  player says no, and once a graveyard is chosen the cards are required (a pass there ended the
  match inside the engine — found by this spec's Lab game).
- **The safety net** (Decision 81 A): a cost the worker still can't pay, on the player's **own**
  spell or activated ability, takes the action back; the engine refunds it (the lands untap) and
  that player alone gets the standard report window: "Proxic can't do this yet: exile the top
  card of your library. Nothing happened, and your {W}{W} is back." (the mana drawn as symbols).
  The other player is told nothing. Admins still get the loud log line (`[COST TAKEN BACK]`) and
  the REACHED_COSTS record. A cost asked of an effect or a trigger still fails the match loudly:
  not paying there has consequences.

## Built

1. **The worker's cost adapter** (`forge-worker/.../game/MatchCostDecision.java`), each a port of
   the engine's `HumanCostDecision`:
   - `visit(CostExile)`: from the top of a library (a yes or no, then the top N); `FromTopGrave`
     (the topmost N of the kind, nothing asked); a single graveyard (`ExileSameGrave`: whose,
     then exactly N); totals `withTotalCMCEQ`/`withTotalCMCGE`/`withTotalManaSymbols_<colour>_`/
     `withTypesGE` (`exileToTotal`, the `Total` helper measuring as the engine does:
     `CardLists.getTotalCMC`, `getTotalChroma`, `AbilityUtils.countCardTypesFromList`,
     `Expressions.compare`); `withSharedCardType` (`exileSharingAType`).
   - `visit(CostSacrifice)` with `WithDifferentNames` (`oneNameEach`), `visit(CostDiscard)` with
     `WithSameName` (`sameName`), `visit(CostPutCardToLib)` from a single graveyard (ported; the
     upkeep itself goes through the engine's `payCostDuringAbilityResolve`).
   - Refused cards carry their reason (`GameHost.offerUnavailable`, spec 0176's wrong-click note).
2. **The safety net**: `scripts/generate-cost-decision-base.py` now sends every unanswered cost
   kind to one overridable `refuse(costType)` (which is `loud`); `MatchCostDecision.refuse` takes
   back the player's own non-effect, non-trigger ability (`takesBack`) — the decision is null, so
   the engine rolls the activation back and refunds its mana — records it, and asks
   `GameHost.cantPayYet` to report it (`ActionReports` kind `CANT_PAY_YET`, personal, never told
   to the other player). `GeneratedCostDecisionBase.java` regenerated.
3. **Jötun Grunt**: `MatchController.chooseCardsForCost` makes the card question required for a
   same-graveyard put-on-library cost (the engine hands a pass's null to
   `GameActionUtil.orderCardsByTheirOwners`, a NullPointerException that ended the match).
4. **Test switch** (TEST ONLY, behind spec 0098's `PROXIC_TEST_DEALS`): a deal's `cantPayYet` card
   names force the safety net on a real card (`LabDeal`, `TestDeals.kt`, `WorkerFrames.kt`), so the
   Lab and a browser test can show the report. Empty in every real game.
5. **The words** (`PlainWords`): the yes button of "Exile the top ten cards of your library?"
   reads "Exile ten" (Canvas 32 v2; `costAct`), and the engine's selection rules left inside a
   cost's label ("cardwithTotalManaSymbols_Black_GE15", "FromTopGrave") are taken out of every
   label (`costFilters`, run by `tidy`): "Exile one or more black cards from your graveyard".
6. **The page**: a report's words draw mana symbols (`RevealTray.tsx`, `ManaText`), so "your {W}{W}
   is back" shows the symbols.
7. **The record**: `forge-questions.tsv` rows `CostExile` (asks `CostExile,confirmPayment`),
   `CostSacrifice`, `CostDiscard`, `CostPutCardToLib` name the new forms and the new evidence.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0208-A | Arc-Slogger: "Exile the top ten cards of your library?" with "Exile ten", ten cards from library to exile, 2 damage kills the Bears | Lab `check-cost-forms.py` top-library |
| F-0208-B | Night Soil: whose graveyard, then two creature cards; a Saproling | top-grave's sibling `same-grave` |
| F-0208-C | Spinning Darkness: the three topmost black cards exiled with nothing asked (Glimpse the Unthinkable, then the two Duress milled last), the two bottom Duress kept; 3 damage, 3 life | `top-grave` |
| F-0208-D | Fabrication Foundry X=3: Done only at 3; after Millstone (2) the Platinum Angel (7) refused with "must be 3"; Millstone and Bonesplitter exiled; the Ornithopter returned | `total-eq` |
| F-0208-E | The Capitoline Triad: no Done at 28, Done at 35; five Angels exiled | `total-ge` |
| F-0208-F | Baron Helmut Zemo after attacking: no Done at 12 black symbols, Done at 16; four exiled | `symbols` |
| F-0208-G | Nethergoyf's escape: no Done at three card types, Done at four; cast from the graveyard | `types` |
| F-0208-H | Eye of Ojer Taq's craft: after Grizzly Bears the lands refused with the reason; Savannah Lions pays; the Eye turns over | `shared-type` |
| F-0208-I | Transmutation Font: the second Clue refused with the reason; a Clue, the Blood and the Food sacrificed | `different-names` |
| F-0208-J | Sphinx of the Chimes: Duress (no namesake) not offered; two Opts discarded; four drawn | `same-name` |
| F-0208-K | Jötun Grunt's upkeep paid from the other player's graveyard; the card question required; the Grunt stays | `cumulative` |
| F-0208-L | The safety net in a game: Royal Herbalist taken back, no match failure, the Plains untapped, nothing exiled, no life, the report to seat 1 only, the game goes on | `cant-pay-yet` |
| F-0208-M | The safety net unit: the player's own activation not paid (null), the match not failed, the record counts it, the words with the mana; an effect's cost still fails loudly; a trigger, an effect or another player's activation never taken back | `CantPayYet0208Test` |
| F-0208-N | The test switch: `cantPayYet` reaches the worker's labDeal only when named, at most ten names | `TestDealsTest` |
| F-0208-O | RD-001 (Decision 79): the restart case reproduced — Propaganda, Mogg Flunkies + Grizzly Bears, Flunkies paid, Bears declined, the attack starts over with the two Mountains still tapped | `rd-001` (records, never fails on the reading) |
| F-0208-Q | No engine rule words in a label ("cardwithTotalManaSymbols_Black_GE15", "FromTopGrave"); the yes reads "Exile ten" | `PlainWordsTest`; Lab `check-wording.py` on the cost-forms traces |
| F-0208-P | By real clicks on stack E: Arc-Slogger's question and result; the safety net's report on seat 1 only | `local/notes/phase-12/shots/0208/` |

## Not covered

- Thought Lash's own cumulative upkeep (exile the top card) and Jötun Grunt's are paid inside the
  engine's `payCostDuringAbilityResolve`, which asks its own yes/no and card questions; the visitor
  forms above are the activations'.
- `CostExert` of another creature (no card in the pool at the pin) still refuses — now through the
  safety net on a player's own ability.
- RD-001's fix: a Forge patch proposal for the owner
  (`local/notes/phase-12/gate-9/rd-001-proposal.md`, VEND-002); nothing patched.
  *(2026-12-21, a documentation check: RD-001 was fixed by spec 0217, released in 1.106.0, with
  `forge_patches/0003-combat-tax-refund.patch`; `check-cost-forms.py`'s `rd-001` is now a check
  (F-0208-O no longer only records) and `rd-001-block` was added. Since spec 0243 (1.111.0) a cost
  with several parts is asked first and paid together; see that spec for the order.)*
