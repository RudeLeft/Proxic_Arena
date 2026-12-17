# 0217 — Forge patch 0003: a declined attack or block tax gives back what was paid

**Status:** **Approved by the owner 2026-12-15 (by prompt, "Patch the engine"; Phase 12 Decision
82).** **Built (on main), not released.** *(2026-12-17, a documentation check: released in 1.106.0.)*
**Follows:** RD-001 in `docs/phase-12/register/RULES_DISCREPANCIES.md`, reproduced by spec 0208
(Lab `check-cost-forms.py rd-001`); the proposal in VEND-002's form,
`local/notes/phase-12/gate-9/rd-001-proposal.md`; Forge patch 0001 (the only patch applied until
now) for the mechanism.

## Why

Propaganda is on the other side. You declare Mogg Flunkies (it can't attack alone) and Grizzly
Bears. The game asks the Flunkies' {2}: you pay, two Mountains tap. It asks the Bears' {2}: you
pass. Now the Flunkies would attack alone, so the attack is illegal and you declare again -- and
the two Mountains stayed tapped. Attack with nobody and the {2} is simply lost. The rules say an
illegal declaration is undone with its payments (CR 508.1h-i: the total cost is locked in and paid
together; 734.1: an illegal action is reversed and its payments cancelled). Forge's own source said
so too: "currently doesn't refund previous attackers".

Blocks had the same hole. Archangel of Tithes attacks ("creatures can't block unless their
controller pays {1} for each of those creatures"). You block a Bear with Mogg Flunkies and your own
Grizzly Bears, with one Mountain. The Flunkies' {1} is paid; the Bears' can't be, so the Bears
leave the block, the Flunkies would block alone and leave too -- and the Mountain stayed tapped.

## What the player sees

The same questions in the same order. When the declaration starts over (attacks), or a creature
whose tax was paid has to leave the block (blocks), the lands tapped for it untap and the mana is
back. In the example: the declaration is asked again with both Mountains untapped; in the block,
nothing blocks and the Mountain is untapped. No new window, no words, no page change.

## Scope

- `forge_patches/0003-combat-tax-refund.patch`, applied by the image build after 0001
  (`Dockerfile`: every `forge_patches/*.patch`, in order, with `git apply`, which refuses a patch
  that does not apply). Two Forge files:
  - `CombatUtil`: `checkPropagandaEffects` and `payRequiredBlockCosts` each get an overload with a
    `List<SpellAbility> paidTaxes`; a tax that was paid adds the payment's spell ability (Forge's
    own fake ability that carries the payment) to it. The old signatures call the new ones with
    `null`: unchanged for any other caller (the worker's `PayingFor0203Test` uses them).
  - `PhaseHandler`: the attack declaration keeps this attempt's paid taxes; where a declined tax
    makes the attack illegal and the declaration starts over, each is refunded with
    `new ManaRefundService(paid).refundManaPaid()` -- the refund Forge already uses when a payment
    is cancelled (`PlaySpellAbility.payCostDuringAbilityResolve`) or a spell is rolled back. The
    block declaration keeps the paid taxes per blocker; a blocker removed by the "can't block
    alone" pass gets its taxes refunded the same way.
- The Lab regression: `scripts/check-cost-forms.py` `rd-001` turned from a recorder into a check,
  and a new `rd-001-block`.
- Docs: this spec, `forge_patches/README.md`, RD-001 (fixed), RULES_FIDELITY, ROADMAP, AGENTS.

Not changed: the order of the questions, the per-creature asking, the worker, the page, the
server.

## Rules and boundaries

- **VEND-001/002.** No vendored source is edited: the patch is a file, applied to a fresh clone of
  the pinned commit at build time. Owner decision recorded in `forge_patches/README.md`.
- **Why not outside Forge.** The tax is asked and paid inside Forge's turn-based action
  (`declareAttackersTurnBasedAction` -> `CombatUtil.checkPropagandaEffects` ->
  `PlayerController.payCombatCost`; blocks: `declareBlockersTurnBasedAction` ->
  `payRequiredBlockCosts`). The worker only answers the questions; when Forge restarts the
  declaration or removes the blocker, the worker is not asked anything, and untapping lands from
  the worker would be a Proxic-side rules work-around (ARCH-002) that would have to guess which
  payments Forge meant to keep.
- **Minimal.** Mana only, through Forge's own refund (which untaps the lands, returns mana spent
  from the pool and keeps anything that cannot be reversed, CR 733.1 as Forge applies it). A
  non-mana tax (life, a sacrifice, enlist's tap) is not undone; none of the taxes in the corpus
  that cause a restart is one. The CR-exact form (one total cost for all attackers, asked once) is
  a larger change to Forge's combat flow and to every controller; not made.
- **Forge updates (VEND-005).** The patch is re-applied on every update; one that no longer
  applies fails the image build, and `scripts/forge-release-report.py` says so before then.

## Rules (ARCH-007)

CR 508.1g-j (attack costs: determined, locked in, paid together), 509.1d-f (the same for
blockers), 734.1 (an illegal declaration is reversed with its payments). **Fixed toward the
rules**: the mana paid for a declaration that was abandoned comes back (RULES_FIDELITY row 0217;
RD-001 fixed).

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0217-A | Propaganda; Mogg Flunkies and Grizzly Bears attack; the Flunkies' {2} paid, the Bears' declined: when the declaration is asked again both Mountains are untapped and no mana floats; seat 1 attacks with nobody and the Mountains stay untapped | Lab `check-cost-forms.py rd-001` (`cost-forms` in CI's Lab list) |
| F-0217-B | Archangel of Tithes and a Bear attack; Mogg Flunkies and Grizzly Bears block the Bear with one Mountain: the Flunkies' {1} paid, the Bears' not; nothing blocks, the Mountain is untapped, no mana floats | Lab `check-cost-forms.py rd-001-block` |
| F-0217-C | Both fail without the patch (the same worker jar built with forge-game with 0001 only): rd-001 "2 Mountains tapped", rd-001-block "1 Mountain tapped" -- and pass with it | run 2026-12-16, below |
| F-0217-D | The patch applies with `git apply` to the pinned commit after 0001; the worker's own tests pass with the patched forge-game | below |

## As built (2026-12-16) -- what was built, not a change to the spec

- **Patch.** 35 lines added, 5 changed in two files (`CombatUtil.java`, `PhaseHandler.java`);
  applies cleanly after 0001 to `583714b8` (checked on a fresh export of the two files).
- **With and without.** Forge's `forge-game` built offline twice from the pinned source in a
  scratch clone (`mvn -o package`, the module alone): once with 0001 + 0003, once with 0001 only;
  each put into the worker jar in place of the stock `forge-game` classes (as the image build
  shades it). Twice each, the same every time: without -- `WRONG rd-001` (2 Mountains tapped when
  asked again and after) and `WRONG rd-001-block` (1 Mountain tapped); with -- `OK` both. With the
  patch every `check-cost-forms.py` scenario passes (14 of 14), and `check-combat-choices.py`,
  `check-blocks.py` and `check-leyline.py` (patch 0001) pass.
- **Worker tests.** `mvn -o test`: 474 tests, 0 failures, both against the stock `forge-game` and
  with the patched one put first on the test classpath.
- **rd-001 made sturdier.** The scenario took seat 1's attack on turn 1 only; when seat 2 won the
  toss it never reached its moment (INCONCLUSIVE in about half of the games). It now takes seat
  1's first attack, turn 1 or 2.
- **CI.** Nothing new to wire: the image build applies every `forge_patches/*.patch`, CI's Lab jobs
  take the worker jar out of that image, and `cost-forms` is already in CI's Lab list.
  `ci/touch-map.json` already routes `forge_patches/**` to the game specs.
