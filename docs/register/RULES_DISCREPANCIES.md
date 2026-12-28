# Rules discrepancy register

**Purpose.** Phase 12's master prompt §1A Rule 2 asks that any place where Forge, the integration
or the interface differs from the official Magic rules is recorded, with evidence, and never hidden
or worked around in the page. This file is that record. It exists even when it is empty, so that
"none found" is a statement someone made after looking, not a silence.

**Rules version.** Comprehensive Rules of 2026-11-06 (`local/notes/phase-12/rules/`, on the
owner's PC). Forge 2.0.16 at the pin (`forge-pin.properties`). Each entry names the version it was
checked against.

**Format.** One entry per discrepancy, numbered RD-NNN, never renumbered:

- **What**: the card or mechanic, in one line.
- **Official rule**: the CR rule(s) and, where it matters, the card's Oracle text.
- **Expected**: what the rules say happens.
- **Actual**: what Forge, the worker or the page does.
- **Evidence**: how it was seen: RUN (a game or test), SOURCE (read in the code, by file and
  symbol) or THINK (a reading, not proven).
- **Where it comes from**: Forge, the worker or the page; and whether Phase 12 caused it.
- **Coverage records**: the behaviour groups, specs or rows in `docs/game/RULES_COVERAGE.md`
  it touches.
- **Status**: open, owner asked (with the canvas), accepted by the owner (with the Decision),
  fixed (with the spec), or Forge patch proposed (VEND-002).

## Phase 12 statement (2026-12-14)

**No Phase 12 change introduced a rules discrepancy.** Checked: every spec 0169 to 0206 with its fix
records (0180b, 0181b, 0181c, 0184b, 0184c), one row each with the rules it touches, in
`RULES_FIDELITY.md`; the four that take something back (0180, 0183, 0177, 0186) read against
CR 601.2, 605, 700.2, 734 and the combat rules in the pinned Forge source. Seven specs moved
behaviour toward the rules (0175, 0176, 0200, 0201, 0202, 0204, 0206).

While checking, three things that differ from the rules were found. None was caused by Phase 12.
They are recorded below.

## RD-001 — Attack and block taxes are paid one creature at a time, with no refund on a restart

- **What**: Propaganda, Ghostly Prison, Sphere of Safety, War Cadence, Archangel of Tithes and other
  attack or block taxes, when more than one creature attacks or blocks.
- **Official rule**: CR 508.1h-j (attacks) and 509.1d-f (blocks): the player determines the
  **total** cost for every attacker (or blocker), it is locked in, then paid at once; "Partial
  payments are not allowed." If the declaration can't be completed it is illegal and the whole
  declaration is reversed with its payments cancelled (508.1, 734.1); the player declares again.
- **Expected**: one total cost; if the player won't pay it, the whole declaration is undone, every
  payment refunded, and the player chooses again from scratch.
- **Actual**: Forge asks the tax per creature (`PhaseHandler`, its declare-attackers loop calling
  `CombatUtil.checkPropagandaEffects` for each attacker; for blocks, `CombatUtil.payRequiredBlockCosts`
  for each blocker). A creature whose tax is declined is removed and the rest stay. If removing it
  makes the attack illegal (a creature that must attack), Forge starts the declaration again **without
  refunding** the taxes already paid for earlier attackers; its own source comment says so ("currently
  doesn't refund previous attackers"). For blocks, removing an unpaid blocker can then remove others
  (a "can't block alone" creature) after their tax was paid, with no refund and no new declaration.
- **Evidence**: SOURCE (pinned Forge 2.0.16, `PhaseHandler` and `CombatUtil`, read 2026-12-14),
  and **RUN** (spec 0208, Lab `scripts/lab/check-cost-forms.py rd-001`, three games on 2026-12-14, the
  same every time): seat 2 has Propaganda; seat 1 has Mogg Flunkies ("can't attack or block alone"),
  Grizzly Bears and five Mountains. Seat 1 declares both. Forge asks the Flunkies' {2} first: paid,
  two Mountains tapped. It asks the Bears' {2}: declined. The Bears leave the attack, the Flunkies
  would attack alone, so Forge starts the declaration again: both creatures untapped, **the two
  Mountains still tapped**, and the declaration offered again with the Flunkies still marked to
  attack. Seat 1 takes the Flunkies out and attacks with nobody; the turn goes on to its end with the
  two Mountains tapped and nothing attacking: the {2} is lost. Declaring both again would ask the
  Flunkies' {2} a second time.
- **Where it comes from**: Forge. Pre-dates Phase 12. Spec 0203 changed only the words of this
  payment (it names the tax's source); the worker answers Forge's per-creature question
  (`MatchController.payCombatCost`) as asked.
- **Coverage records**: spec 0203; behaviour groups for attack and block costs; RULES_COVERAGE's
  combat row (chapter 5).
- **Impact**: the common case (one taxed creature, or paying for some and not others with nothing
  else forcing an attack) ends where a legal redeclaration would. Only the restart case loses mana or
  other payments. Rare.
- **Status**: **Fixed** by Forge patch 0003, spec 0217 (owner, 2026-12-15, Phase 12 Decision 82:
  "Patch the engine"; reproduced by spec 0208, 2026-12-14). `forge_patches/0003-combat-tax-refund.patch`
  refunds, with Forge's own `ManaRefundService`, the attack taxes paid in a declaration that starts
  over, and the block taxes paid for a blocker the "can't block alone" pass removes. The blocks half
  was reproduced too (RUN, 2026-12-16, Lab `check-cost-forms.py rd-001-block`: Archangel of Tithes,
  Mogg Flunkies' {1} paid, the Flunkies leave the block, the Mountain stayed tapped). Both Lab
  scenarios fail without the patch and pass with it. Still as Forge does it, and within the rules'
  result: the tax is asked creature by creature, not as one total; a non-mana tax (life, a
  sacrifice) is not given back. No page or worker workaround (ARCH-002).

## RD-002 — Forge asks a spell's modes before moving it to the stack

- **What**: every modal spell (Abrade, Izzet Charm, Library of Lat-Nam ...).
- **Official rule**: CR 601.2a (the card moves to the stack first), then 601.2b (modes announced).
- **Expected**: while the modes are chosen the card is on the stack, a public zone (400.2).
- **Actual**: Forge asks the mode while the card is still in the hand, then moves it
  (`PlaySpellAbility.playAbility`, recorded in spec 0180 and in
  `docs/architecture/PHASE_00_ACCEPTED_DECISIONS.md`).
- **Evidence**: SOURCE and RUN (spec 0180's research; the Lab's `check-modes.py` scenarios guard
  the order on every Forge update).
- **Where it comes from**: Forge. Pre-dates Phase 12.
- **Impact**: no card was found whose outcome changes. Two Arena behaviours rest on it: spec 0180's
  Cancel at the mode step, and spec 0180b, which names the card less to an opponent choosing its mode
  (Library of Lat-Nam) than the CR would allow. Naming less is safe; the opponent still reads the
  modes.
- **Coverage records**: specs 0180 and 0180b; the Lab's `check-modes.py` scenarios;
  `docs/architecture/PHASE_00_ACCEPTED_DECISIONS.md`.
- **Status**: **accepted by name** (owner, 2026-12-15, Phase 12 Decision 83): no change; listed with
  the patches in `forge_patches/README.md` ("Proxic's rule exceptions"). Guarded by `check-modes.py`.

## RD-003 — Convenience reversals: Cancel during a cast, and taking back one land

- **What**: the cast Cancel (target and payment steps, Phase 9, words in spec 0176), Cancel at the
  first mode pick (spec 0180), and taking back one permanent tapped for mana (spec 0183).
- **Official rule**: CR 734.1 reverses only an illegal action or one that "can't legally" be
  completed; a player's own choice to stop a legal cast is not in the CR. Mana abilities resolve at
  once (605.3b, 405.6c).
- **Expected**: under the CR alone, a legal cast once begun is finished.
- **Actual**: the player may back out, and each back-out ends exactly as 734.1 would: the card back
  where it was, payments cancelled, nothing triggered, priority kept (734.2); a land is taken back
  only inside 734.1's limits on mana abilities (no trigger, nothing else done, mana not spent
  elsewhere, no library moved). Forge's own client offers the same Cancel and the same undo
  (`Game.clearTopLibsCast`, `SpellAbility.undo`); the worker uses Forge's, never its own.
- **Evidence**: SOURCE (`ManaPayment.whyNotBack`, `Modes.cancelsAtModes`, Forge's
  `TriggerHandler.adjustUndoStack`) and RUN (the Lab's `check-modes.py` and
  `check-mana-take-back.py`).
- **Where it comes from**: Forge's client convention, reached by the worker. The owner approved
  specs 0180 and 0183 (Decisions 54 and 55) as interface changes; neither Decision names them as a
  rules deviation.
- **Impact**: none on the game's result; the other player sees nothing of a cancelled cast
  (specs 0174, 0179). Every digital Magic client works this way.
- **Coverage records**: specs 0176 (the Cancel's words), 0180 and 0183; the Lab's
  `check-modes.py` and `check-mana-take-back.py`; Decisions 54, 55 and 78.
- **Status**: **accepted by name** (owner, 2026-12-15, Phase 12 Decision 78): kept as deliberate
  exceptions, and listed with the patches in `forge_patches/README.md` ("Proxic's rule exceptions")
  so a question about patches includes them.

## RD-004 — "Each player sacrifices" is carried out one player at a time

- **What**: Barter in Blood, Innocent Blood and other effects where each player sacrifices.
- **Official rule**: CR 101.4: the players choose in turn order, then the actions happen together.
- **Expected**: every choice is made first, then all the creatures leave at once.
- **Actual**: Forge sacrifices one player's choice before it asks the next player.
- **Evidence**: SOURCE (Forge's `SacrificeEffect`, whose loop over the players both asks and sacrifices) and
  RUN (`frontend/e2e/match-sacrifice.spec.ts`, a real game of Barter in Blood).
- **Where it comes from**: Forge. Arena does not work around it.
- **Impact**: the order of "dies" triggers can differ.
- **Coverage records**: `frontend/e2e/match-sacrifice.spec.ts` and `barterScreen.test.tsx`.
- **Status**: **open**: not yet put to the owner by name.

## Notes checked and found not to be discrepancies

- **A locked Room's name** (spec 0205): CR 709.5 gives a Room with both doors locked no name for
  the rules; the page names it by its printed card, which is face up and public (400.2). Presentation
  only.
- **A chosen colour that lingers** (spec 0186, Not built): Forge keeps a colour chosen for an
  activated ability on the card, so its sigil can outlast the choice. It shows Forge's stored value
  and changes no rule; the spec records it as a known limit.
- **Hiding unsent attackers and blockers** (spec 0177): nothing is attacking or blocking until the
  declaration is complete (508.1k, 509.1g); showing less earlier is faithful.
- **A foretold counterspell's offer** (spec 0264 item 1): fixed, not open. The worker's own offer
  filter asked whether the face-down foretold card in exile could be cast now; a face-down card has
  no types, so Saw It Coming was taken for a sorcery (sorcery timing) and never offered in answer
  to a spell, a departure from 702.143a and 117.1a. Forge itself casts it face up (its
  `getAlternateHost`) and was right. The worker now asks of the card as it is cast. Separately,
  Forge's `TargetRestrictions.hasCandidates` answers yes for any stack target, so the worker
  offered it live with nothing to counter (Forge then rolls the cast back, 601.2e); the worker now
  counts the real candidates (`getNumCandidates`, as Forge's CharmEffect does) and shows it greyed,
  "No spell to counter". No Forge change (`ForetoldTest`).
