# Phase 0 — Accepted Architectural Decisions

**Accepted by the project owner: 2026-10-15.**
**Required by:** `PHASE_01` §1.3
**Evidence:** `docs/history/phases/phase-00/research/` — this document carries
decisions, not the narrative.

> These are the architectural facts established by Phase 0A. Later
> phases build on them. Changing one is an amendment requiring owner
> approval (AGENTS PHASE-002), not an implementation choice.

---

## Forge commit

```text
forge-2.0.15
4ec5f1a2c32fa90ecb983a72b9eb47aa5c5d7676   (2026-09-28)
Java 17  ·  Maven 3.9.16
```

Chosen over `master` after a full review of the 197-commit delta
(976 files, diffed locally). Nothing we depend on changes; `master`
would add three abstract `PlayerController` methods and a new mechanic
for no identified benefit. See `forge-pin-delta-review.md`.

**Amended 2026-11-29 (owner decision, spec 0129):** the pin is
**forge-2.0.16, `583714b8bfbd9cb04f8bc39ad95861190caf7691`**, after the
update procedure below and the before/after report in
`docs/features/0129-forge-2-0-16.md`. `forge-pin.properties` holds it.
*(2026-12-06, a documentation check:)* the "Java 17 · Maven 3.9.16" line
above is Phase 0A's toolchain. Since spec 0130 the worker is built in the
Dockerfile's `worker` stage on Maven 3.10.3 with Temurin 25 and compiled
for Java 25 (`forge-worker/pom.xml`, `maven.compiler.release`); Forge's
own jars inside it stay Java 17 bytecode (`FORGE_WORKER_RUNTIME.md`).

## Forge packaging model

Build from a **complete, unmodified upstream checkout**, selecting
modules (`-pl forge-core,forge-game -am`). Zero local edits, no
patched POM. **Since 2026-10-21 also `forge-ai`** (owner decision,
PHASE_07 §7.61 B8), for one check alone: Forge's "can this be paid
now?" (`ComputerUtilMana.canPayManaCost` in test mode), so the board
can dim what cannot be afforded. (As built, 2026-11-04: two -- also
`ComputerUtilMana.calculateManaCost`, each spell's current cost.)
*As of 2026-11-18 (a documentation check):* three -- since 2026-11-08
also `ComputerUtilMana.getConvokeOrImproviseFromList`, which creatures
and artifacts could pay a convoke or improvise cost while it is only
checked (code: forge-worker/.../game/ask/Paying.java, `couldConvoke`). No computer player is created or
used, and Strategy A's line -- no `forge-gui`, which is Swing -- is
unchanged: `forge-ai` has no GUI coupling. It brings one library,
Apache Commons Math 3.6.1. Ship only produced artifacts at runtime; no Forge source
and no Maven in the runtime image.

## Forge source preservation model

Upstream Forge is **never modified**. All Proxic code lives outside
the Forge tree. A patch requires owner approval, lives in
`forge_patches/`, and carries a regression test (AGENTS VEND-001/002).
Phase 0A required **no patches and no reflection**.

**Amended 2026-10-20 (owner decision):** one patch is approved --
`forge_patches/0001-leyline-last-known-state.patch`, a single
`game.copyLastState()` after opening-hand actions, so Leyline of the
Void works before anyone has acted. The vendored checkout stays
unmodified; the Docker build applies the patch to a fresh clone of the
pin. See `forge_patches/README.md`.

**Amended later (owner decision):** a second patch,
`forge_patches/0002-replacement-last-state-index.patch`, is approved and
applied the same way; `forge_patches/README.md` lists both. *Dropped
2026-11-29 (owner decision, spec 0129):* 0002 no longer applies to
forge-2.0.16 and is not carried; its record stays in that README.
*Note 2026-12-07 (documentation pass 32):* "later" was 2026-10-21
(`forge_patches/README.md`); the patch file was removed 2026-11-29 and
is in git history.

*Added 2026-12-22 (documentation pass 43):* a third patch,
`forge_patches/0003-combat-tax-refund.patch` (spec 0217, Phase 12
Decision 82), gives back an attack or block tax when the declaration is
abandoned; 0001 and 0003 are the patches applied today
(`forge_patches/README.md`).

*As of 2026-11-18 (a documentation check):* "no reflection" held for
Phase 0A only. The worker now makes two reflective reads of Forge
internals, each owner-approved in its spec and each failing soft (the
detail is simply not told): `CostAdjustment.checkRequirement`, to name
cost changes (spec 0058; code: forge-worker/.../game/ask/CanPay.java, `costApplies`),
and `ReplacementHandler.replaceDamageList`, for prevented damage (spec
0080; code: forge-worker/.../game/report/Survivors.java, `damageList`). AGENTS VEND-004's
record of them is in those two specs.

*Added 2026-12-11 (owner decision, Decision 55, spec 0180):* no reflection,
but one dependency on Forge's ORDER of steps. Cancel at a spell's first
"Choose one" relies on Forge asking the modes (`CharmEffect.makeChoices`,
from `PlaySpellAbility.playAbility`) before the card moves to the stack or
anything is paid, with nothing between that question and the worker's
`MatchController.playChosenSpellAbility` that catches an exception. The
worker stops the cast there and calls Forge's own clean-up
(`Game.clearTopLibsCast`). The Lab's `check-modes.py` "cancel" scenarios
guard it on every Forge update (VEND-005): if Forge moved the card first,
the card would not be back in hand.

*Added 2026-12-17 (owner decision, Phase 12 Decision 93, spec 0219):* no
reflection, but a test-only dependency on how Forge rolls a die. The Lab's
dice (`LabDice`, behind the test-deal switch only) go behind Forge's public
`MyRandom.setRandom` and recognise a die roll by name on the call stack
(`RollDiceEffect.rollAction`); they rely on Forge's counting `Random`
drawing `source.nextInt() >>> (32 - bits)`. Every fixed roll is checked
against Forge's `GameEventRollDie`, and a roll that is not the planned one
stops the game (`LabDiceTest`, Lab `groups-5` MECH:ClaimThePrize). Never in
a real game: `scripts/records/check-test-switch.py`.

- `CostAdjustment.checkRequirement(SpellAbility, StaticAbility)` (private, static) is read to
  name the cards that change a spell's cost, by Forge's own test. If Forge changes it, the words
  say the change without names ("Costs {1} less") and nothing else breaks;
  `TargetWordsTest.forgeStillHasTheCostTest` and `scripts/lab/check-costs.py` "warchief" cover
  it.
- `ReplacementHandler.replaceDamageList` (private) is read to tell how much damage was
  prevented, which Forge never announces. If Forge changes it, prevented damage is simply not
  told; `SurvivorsTest.forgeStillHasTheDamageList` and `scripts/lab/check-survivors.py`
  "holy-day" cover it.
- Before proposing a patch, confirm that the defect is Forge's, that the newest Forge has not
  already fixed it, and that Arena can't adapt around it without changing a rule. Then consider
  reporting or fixing it upstream; a local patch is the last choice.

## Forge adapter strategy

**Strategy A — a Proxic-owned `PlayerController`**, on `forge-core` +
`forge-game` (and, since 2026-10-21, `forge-ai` for a few checks of
what can be paid -- see the packaging amendment above). Scored 53, against 24 for reusing Forge's network
layer and 30 for a hybrid.

Forge's own network layer is remote invocation of **GUI** methods over
Java serialization, lives entirely in `forge-gui`, and is HIGH-coupled
to Swing/EDT/`GuiBase`/`FModel`. A browser cannot speak it.

## Forge worker protocol

Proxic-owned, JSON over WebSocket to the browser; the worker protocol
is Phase 6's to specify. Binding constraints from Phase 0A:

- **Object ids MUST be typed** (`card:51`, `stack:3`, `ability:266`).
  Card ids `[1..130]` and stack-instance ids `[1..18]` share a number
  space; a bare integer is ambiguous.
- `state_version` must be **server-authoritative and monotonic**.
- A response must be rejected **before** it reaches the synchronous
  waiter — ownership, decision id, duplicate ledger, state version.
- **Keep both duplicate defences** (ledger *and* single-slot
  clear-on-ask). Removing either alone appears safe; removing both
  leaked 203 answers in one game.
- The protocol must distinguish **"the player being acted for"** from
  **"the connection authorised to answer"**.
- The browser must never depend on English prompt text.

## Forge process model

**One JVM per match**, spawned on demand, no pre-warming.

```text
~611 MB per worker, flat
3,055 MB for 5 concurrent (the stated ceiling)
2.8 s startup alone, 5.7-5.9 s with five starting at once
crash isolation verified: one killed mid-run, others unaffected
```

Revisit shared-JVM only above ~8 concurrent matches or below ~4 GB
free (Phase 0B §0B.19).

*Note 2026-12-07 (documentation pass 32):* these are Phase 0A's harness
numbers. The production worker measured 824-940 MiB each and 12.9-13.9 s
from room setup to first question (P6-AY, 2026-10-20;
`FORGE_WORKER_RUNTIME.md`), not re-measured since forge-2.0.16 and
Java 25. One JVM per match with no pre-warming still holds
(`MatchWorker`).

## Forge bootstrap requirements

In order, from a clean JVM:

```text
Localizer.initialize("en-US", <res>/languages)
Lang.createInstance("en-US")
ImageKeys.initializeDirs(...)              // CardDb.hasImage() NPEs otherwise
CardType.Helper.parseTypes(<res>/lists/TypeLists.txt)
CardStorageReader(<res>/cardsfolder)
CardStorageReader(<res>/tokenscripts)      // getAllTokens() NPEs otherwise
new StaticData(cards, tokens, null, null, editions, editions,
               blockdata, setlookup, "Latest", false, false, false, false)
```

**Amended 2026-10-27 (owner decision, spec 0023):** the custom-editions
argument is a new empty temporary folder, not `editions` again. Forge
reads custom editions with their type forced to custom set and lays each
over the real edition of the same code, so passing `editions` twice made
all 682 editions custom sets. Not a missing folder: Forge creates one, and
the production resource tree is read-only. The line also predates Phase 8
Amendment 3, which made `loadNonLegalCards` true. Today's call:

```text
new StaticData(cards, tokens, null, null, editions, <new empty temp folder>,
               blockdata, setlookup, "Latest", false, true, false, false)
```

~2.8 s to load 96,916 cards from 33,980 scripts.
*Note 2026-12-07 (documentation pass 32):* the counts here and the 682
editions above are forge-2.0.15's; forge-2.0.16 has 34,468 card scripts
and 686 edition files.

## Forge resource requirements

Required, each proven by the observed failure when absent:

```text
cardsfolder/   languages/   editions/   tokenscripts/   lists/
```

Not required for Open Format: `blockdata/`, `setlookup/`.
*Note 2026-11-04:* the worker's resource check (`ForgeResources.java`)
requires `blockdata/` too, since Forge's `StaticData` reads it; the image
ships Forge's whole `res/` tree.

`lists/` passes a naive absence test because `editions/` also feeds the
type vocabulary — but it is the **only** source of `BasicTypes`,
`SpellTypes`, `DungeonTypes` and `BattleTypes`. **Ship it.**

**Forge creates missing resource directories**, i.e. it writes to the
resource tree. A read-only mount is unresolved (Phase 0B §0B.5).
*Note 2026-11-04:* resolved in practice: the image ships every directory
Forge looks for, and the server runs with a read-only root filesystem
(`read_only: true` in `docker-compose.yml`), which holds Forge's
`res/`.

## State serialization strategy

**Build Proxic DTOs using Forge's visibility APIs.** Do not serialize
Forge's `GameView`/`CardView` directly — that couples the browser to
Forge class shapes (`§0.45`) and risks sending data intended to be
filtered later (AGENTS HID-001).

Full per-viewer snapshots, not deltas. A prior dedup attempt measured
one saved snapshot in 27 and was reverted.

*As of 2026-11-28 (a documentation check):* still so from the worker to
the server. From the server to each page, since P11-D4 (spec 0117) a
page that asks is sent each board as a `MATCH_DELTA` made from that
viewer's full snapshots, and
since P11-D3 history goes as "keep N" counts (`docs/game/MATCH_STATE_VISIBILITY.md`).

## Hidden-information strategy

Ask Forge **both** questions, per card, per viewer:

```text
canBeShownTo          zone-level    -- TRUE for everything on the battlefield
canFaceDownBeShownTo  identity      -- governs a face-down permanent
```

Asking only the first leaks face-down identities. Asking only the
second blanks the card for its own controller, who may look
(CR 708.5). **Both halves are requirements.**

`Card.getName()` returns the **current** state's name, which for a
face-down card is the **empty string**, not null. Fall back to the
original state, and require a *meaningful* name — "not null" is not
"identifies the card".

## Semantic-event strategy

Translate Forge's `GameEvent` bus for **presentation only**. The
snapshot is authoritative; a dropped event costs an animation, never
correctness, and reconnect rebuilds from snapshot alone. 58 event
types exist; 9 were translated previously as a starting point.

## Object identity strategy

`Card.getId()` is **stable for the lifetime of a match**, including
across zone changes — distinct ids equal cards plus tokens, nothing
recycled. Expose it as the public object id, **typed by kind**.

CR 400.7's "new object on zone change" is **not** reflected in the id;
represent that separately if a rule ever needs it.

## Decision ownership strategy

Forge routes a controlled player's decisions to the **controlling**
player's `PlayerController` (`Player.getController`). The protocol must
therefore carry both identities. Runtime verification is Phase 0B
§0B.6; the protocol requirement is settled now.

## Formats

```text
Open Format is the ONLY supported mode.
  60-65 cards, max 4 copies of a card, basic lands unlimited,
  no sideboard, 2 players, unrestricted card pool.
  (Amended since: 60-100 cards, spec 0051; an optional sideboard, spec 0215.)

Commander             REMOVED from scope by owner decision.
Two-Headed Giant      REMOVED, and UNSUPPORTED by Forge at this pin
                      and at master (no TwoHeadedGiant GameType, no
                      shared turns, no shared life).
```

**Amended 2026-11-01 (owner decision, spec 0051):** decks are 60-100
cards. Everything else above is unchanged.

**Note (2026-11-04, a documentation check):** since the owner's decision
of 2026-10-17, Commander and Two-Headed Giant are not "removed" but
**planned, not built** (ROADMAP; AGENTS FMT-001, FMT-005): nothing offers
them, and the runtime is kept so they stay reachable. Two-Headed Giant
is still unsupported by Forge at this pin.

Deck legality is **Proxic's**, not Forge's: `DeckFormat.Constructed`
is min 60 with no maximum. Do **not** use
`DeckFormat.canHaveAnyNumberOf()` as the copy-limit exemption — it also
exempts "any number" cards the owner did not exempt.

## Forge update procedure

```text
advance the pinned commit
build Forge
build the Proxic adapter   (regenerate the generated adapter base --
                            the diff IS the decision-surface change)
run the Forge compatibility suite
run Proxic integration tests
review behaviour changes
accept the new pin
```

Never silently; never because it compiles (AGENTS VEND-005).

- `ManaPayment.payFromAbility` repeats Forge's `ManaPool.payManaFromAbility` step for step, so
  that Arena knows which symbol each mana paid. It uses only public Forge code, so a Forge
  change does not break the build: compare the two methods by hand on every Forge update. The
  Lab's `check-mana-balls` fails on a symbol paid wrongly.
- Regenerate both generated bases, not one: `scripts/engine/generate-controller-base.py` (the
  questions Forge can ask) and `scripts/engine/generate-cost-decision-base.py` (the costs it can
  ask to be paid). Each diff is the change in what Arena must answer, and a new method stays a
  loud stop until it is built.
- `scripts/engine/forge-release-report.py` compares two Forge checkouts before a move: new
  questions and costs, whether each Forge patch still applies, and cards added, changed or gone.
- Forge no longer marks a destroyed card, so the worker works it out: a "card destroyed" event
  marks the next card move, unless Forge is checking state-based actions at that moment. That is
  why Murder's target "was destroyed" while a creature with lethal damage "died". Check this
  order of events again at every Forge update.
- The before and after report of a Forge update states: the old and new commit, the reason, the
  build results of Forge and of the worker, the compatibility tests, behavior changes, adapter
  changes needed, and known regressions.
- On a Forge update, run `ForgeQuestionRecordTest` as soon as the worker builds, and give every
  new or changed question a row before any other work: a question Forge added has no row, so the
  build fails until it is classified.
- On a Forge update, rebuild the card register and look at what is new: a card whose lines land
  in "unknown" needs a group, and a new group needs a machine check and a look on screen before
  it counts as verified.

## Required Forge compatibility tests

Minimum set, all of which exist as Phase 0A harnesses:

```text
clean build of the pinned commit
bootstrap + resource inventory
headless two-player game to completion
targeted spell, response, stack resolution
hidden information H1-H4 from both seats
object identity across zones, duplicates, tokens
wrong-player / duplicate / stale rejection
reconnect and continue
action offered from a non-hand/battlefield zone
abstract-method count diff on PlayerController
```

---

## Unresolved items affecting Phase 1 (§1.4)

*Note 2026-11-04: all four are settled now* -- the resource tree runs
read-only (above); the battlefield decisions were made in Phase 7; "any
number" cards are not exempt (owner, `docs/game/OPEN_FORMAT.md` §4.3); back faces
travel in the package (`DECK_PACKAGE_FORMAT.md` §5.0). As recorded then:

None blocking. For completeness:

| Item | Owner | Blocks |
| --- | --- | --- |
| Forge writes to the resource tree | 0B.5 | Docker image, not Phase 1 |
| §7.51 battlefield decisions (6) | owner | Phase 7 only |
| "Any number" cards exempt? | owner | Phase 2 validation; default no |
| DFC faces in the deck package | Phase 2 | Phase 2/7 |

## Phase 0A acceptance tests — all passed

```text
P0A-A build   P0A-B game    P0A-C stack    P0A-D resources
P0A-E hidden  P0A-F identity P0A-G authority P0A-H reconnect
P0A-K zones   P0A-J adapter recommendation
```
