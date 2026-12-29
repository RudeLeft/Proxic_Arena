# Forge patches

**Two local Forge patches are applied: 0001 and 0003.** Proxic's own deliberate rule
exceptions, which are not engine patches, are listed at the end
("Proxic's rule exceptions"), so the answer to "what do we patch?"
includes them. Each of the two patches is a file in this
directory, applied in order by the Docker build to a fresh clone of the pinned
commit in `../forge-pin.properties`. Patch 0002 was approved too and was
dropped at the move to forge-2.0.16 (owner, 2026-11-29; below), its file
removed; its record stays here. The vendored checkout under
`spikes/` is never edited (`scripts/records/check-integrity.py` holds it to the
pin). A patched Forge must be reproducible from upstream plus these
files, and nothing else.

Rules for a patch (AGENTS VEND-002):

1. It needs an owner decision, recorded here.
2. It lives here as a patch file, never as an edit to a checkout.
3. It names the exact upstream commit it applies to.
4. The reason it cannot be solved outside Forge is recorded.
5. A regression test fails without it.

A Forge update (VEND-005) re-applies every patch; one that no longer
applies, or that upstream has made unnecessary, is a finding for that
update's before/after report.

---

## 0001 — Leyline of the Void: last-known state after opening-hand actions

| | |
|---|---|
| File | `0001-leyline-last-known-state.patch` |
| Applies to | Forge `583714b8bfbd9cb04f8bc39ad95861190caf7691` (forge-2.0.16; written for `4ec5f1a2`, forge-2.0.15, and applies to both unchanged), `forge-game/src/main/java/forge/game/GameAction.java` |
| Change | One call, `game.copyLastState()`, at the end of `GameAction.runOpeningHandActions` |
| Approved | By the owner, 2026-10-20 ("Fix it in the engine") |
| Regression test | `scripts/lab/check-leyline.py` (in CI) |

**The defect.** Forge applies a "would be put into a graveyard"
replacement only for permanents in its LAST-KNOWN-STATE copy of the
battlefield. It refreshes that copy whenever a player does something --
plays a land, casts, resolves -- but not after putting opening-hand
permanents onto the battlefield. So with Leyline of the Void begun on
the battlefield from an opening hand, if nobody acts before the first
card is discarded, the Leyline is skipped and the card reaches the
graveyard. Forge's own desktop client takes the same path. Found by
`check-leyline.py`, 2026-10-20.

**Why not outside Forge.** The refresh has to happen inside the game's
start-of-game sequence, between the opening-hand actions and the first
turn. Proxic's controller can only act when Forge asks it something;
doing it there (the experiment that confirmed the cause) would be a
Proxic-side rules work-around, which AGENTS ARCH-002 forbids, and would
run once per chosen card rather than once after all of them.

**The test.** `check-leyline.py` forces the exact case every run: seat 1
begins with two Leylines, nobody plays anything, and seat 2's first
discard must be exiled. Run against a worker built WITHOUT this patch
it fails ("seat 2's discard reached its graveyard ... is
forge_patches/0001 applied?") -- measured 2026-10-20, three runs of
each.

---

**At forge-2.0.16 (spec 0129):** still needed. Forge 2.0.16's
`runOpeningHandActions` still ends without refreshing the last-known
state; the patch applies cleanly and `check-leyline.py` passes with it
(RUN, 2026-11-29).

---

## 0002 — Replacement effects: index the last-known battlefield once per check

**DROPPED at forge-2.0.16, by the owner, 2026-11-29** (spec 0129, by
prompt: "Drop it for now but add it to phase 12 we need to fix it
later"). Why: Forge 2.0.16 reorganised `ReplacementHandler.getReplacementList`,
so the patch no longer applies (the linear-looking `.get(c)` call is still
there). The file is removed; the record below is kept. Redoing it was put on
the Phase 12 list, then taken off by the owner the same day ("Take it
off"): Forge 2.0.16's own lookup is hashed and Krenko's 2,048 Goblins
take 38.9 s with no patch, inside the unchanged 100 s budget.

What the move found (RUN and SOURCE, spec 0129): the cost the patch took
away is gone upstream too. Forge 2.0.16's `FCollection.get(obj)` -- the
lookup the patch replaced -- now builds a hash table for any collection
over 64 elements (`FCollection`, "LAZY_HASH_THRESHOLD"), and
`getReplacementList` skips a card with no replacement effects before it
looks anything up. `scripts/engine/check-token-speed.py` without the patch, on
the development machine: **38.9 s** for the activation that makes 2,048
Goblins (forge-2.0.15: 110 s without, 41 s with), inside CI's 100 s
budget, which is unchanged. The owner decided on that measurement: no
patch to redo, and no Phase 12 item (2026-11-29, "Take it off"; ROADMAP's
row is closed).

| | |
|---|---|
| File | `0002-replacement-last-state-index.patch` (removed 2026-11-29; in git history) |
| Applies to | Forge `4ec5f1a2c32fa90ecb983a72b9eb47aa5c5d7676` (forge-2.0.15), `forge-game/src/main/java/forge/game/replacement/ReplacementHandler.java` |
| Change | In `getReplacementList`, the last-known battlefield is put in a `HashMap` once per call, and each card is looked up there instead of with `CardCollectionView.get(card)` |
| Approved | By the owner, 2026-10-21 ("Patch Forge + slim our updates"), after the measurement below |
| Regression test | `scripts/engine/check-token-speed.py` (in CI) |

**The defect.** Krenko, Mob Boss with a few thousand Goblins took 10-15
minutes per activation on the live server (owner report). Sampled
against the worker: half the time was in one line. For every card moved
(each token entering), `getReplacementList` visits every card in the
game, and for each one looks it up in the last-known battlefield with
`FCollection.get(card)` -- a linear scan. So each token cost
(cards in game) x (cards on the battlefield): making N tokens grows with
N cubed.

**Why not outside Forge.** The lookup is inside Forge's replacement-
effect machinery; nothing the worker controls is on the path.

**Why it changes nothing else.** `FCollection.get(card)` returns the
first element equal to `card` (equal: same id and class,
`GameEntity.equals`), or `card` itself. The index is built with
`putIfAbsent` in iteration order and read with `getOrDefault(card,
card)`: the same element, every time. The whole Mechanics Lab passes
with it.

**Measured** (development machine, Krenko doubling, the activation that
makes 2,048 Goblin tokens): **110 s without, 41 s with**; 1,024 tokens
3.2 s -> 1.8 s. What remains is Forge recomputing static abilities
(devotion and the layer system) for each token entering -- quadratic, and
inherent to its design; not patched.

---

## 0003 — Attack and block taxes: give back what was paid when the declaration is abandoned

| | |
|---|---|
| File | `0003-combat-tax-refund.patch` |
| Applies to | Forge `583714b8bfbd9cb04f8bc39ad95861190caf7691` (forge-2.0.16), after 0001; `forge-game/src/main/java/forge/game/combat/CombatUtil.java` and `forge-game/src/main/java/forge/game/phase/PhaseHandler.java` |
| Change | `CombatUtil.checkPropagandaEffects` and `payRequiredBlockCosts` get an overload that records each paid tax's payment (the old signatures unchanged, calling it with `null`); `PhaseHandler` refunds this attempt's paid attack taxes with Forge's own `ManaRefundService` when a declined tax makes the attack illegal and the declaration starts over, and refunds a blocker's paid taxes when the "can't block alone" pass removes it |
| Approved | By the owner, 2026-12-15 ("Patch the engine", Phase 12 Decision 82) |
| Spec | 0217 (under the Git tag `with-old-papers`); RD-001 in `docs/register/RULES_DISCREPANCIES.md` |
| Regression test | `scripts/lab/check-cost-forms.py rd-001` and `rd-001-block` (in CI, `cost-forms`) |

**The defect** (RD-001, reproduced by spec 0208). Propaganda; Mogg
Flunkies (can't attack alone) and Grizzly Bears attack. The Flunkies' {2}
is paid, the Bears' declined: the Flunkies would attack alone, so Forge
starts the declaration again -- with the two Mountains still tapped. Its
own source said "currently doesn't refund previous attackers". Blocks
the same: with Archangel of Tithes attacking, the Flunkies' {1} paid and
the other blocker's not, the Flunkies leave the block and the Mountain
stayed tapped. CR 508.1h-i, 509.1d-f and 734.1: an illegal declaration
is reversed with its payments.

**Why not outside Forge.** The tax is asked and paid inside Forge's
turn-based actions (`declareAttackersTurnBasedAction`,
`declareBlockersTurnBasedAction`). When Forge restarts the declaration or
removes the blocker it asks the worker nothing; untapping lands from the
worker would be a Proxic-side rules work-around (ARCH-002) that would
have to guess which payments Forge meant to keep.

**Minimal.** Mana only, through the refund Forge already uses when a
payment is cancelled (`PlaySpellAbility.payCostDuringAbilityResolve`):
lands untap, mana from the pool returns, a mana ability that cannot be
reversed keeps its mana. A non-mana tax (life, a sacrifice, enlist's tap)
is not undone. The questions, their order and every other caller are
unchanged.

**The test.** Both scenarios fail against a worker built with forge-game
carrying 0001 only ("2 Mountains tapped ... is forge_patches/0003
applied?", "1 Mountain tapped") and pass with 0001 + 0003 -- measured
2026-12-16, twice each.

---

## Proxic's rule exceptions (not engine patches)

Changes that let a player do something the Magic Comprehensive Rules
themselves don't allow. They change no game result and use Forge's own
undo, so nothing here touches the engine. Each one was accepted by the
owner by name as a deliberate exception (Phase 12 Decision 78,
2026-12-15; `docs/register/RULES_DISCREPANCIES.md` RD-003).

| Exception | What the player can do | Rule it goes beyond | Spec | Check |
|---|---|---|---|---|
| Cancel during a cast | Back out at the target or payment step; the card goes back, nothing is paid | CR 734.1 undoes only illegal actions | Phase 9, words in 0176 | Lab `check-modes.py` |
| Cancel at "Choose one" | Back out at a spell's first mode pick | CR 734.1 | 0180 (Decision 55) | Lab `check-modes.py` |
| Take back a land | Untap one permanent just tapped for mana, only when nothing else happened (no trigger, mana not spent elsewhere) | CR 605.3b, 734.1 | 0183 (Decision 54) | Lab `check-mana-take-back.py` |
| Take back a cost Proxic can't pay yet | A player's own spell or ability whose cost Proxic can't pay yet is taken back, mana returned, with "Proxic can't do this yet: ..." | CR 734.1 (reversal) applied to a cost the rules allow but Proxic can't ask yet | 0208 (Decision 81) | `CantPayYetTest`, Lab `check-cost-forms.py` |
| Modes asked before the stack (engine order, accepted) | Nothing for the player: a spell's "Choose one" is asked before the card moves to the stack; the result is the same | CR 601.2a-b order | engine behaviour, no Proxic code (RD-002) | Lab `check-modes.py` |
