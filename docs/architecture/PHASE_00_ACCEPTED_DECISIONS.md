# Accepted architectural decisions

The architectural facts the rest of the app is built on: which Forge is used, how it is built, run and spoken to, and what must
hold when it changes. All of it is **the owner's choice**. Changing any of it needs the owner's approval first (AGENTS PHASE-002);
it is never an implementation choice.

---

## Forge commit

```text
forge-2.0.16
583714b8bfbd9cb04f8bc39ad95861190caf7691
```

`forge-pin.properties` is the single source of the pin; both builds read it. The worker is built in the Dockerfile's `worker`
stage (Maven 3.10.3, Temurin 25) and compiled for Java 25 (`maven.compiler.release` in `forge-worker/pom.xml`). Forge's own jars
inside it are Java 17 bytecode.

## Forge packaging model

Build from a **complete upstream checkout** at the pin, selecting modules (`forge-core`, `forge-game`, `forge-ai`, each with what it
needs). No patched POM and no local edit; the approved patches below are applied by the image build to its own fresh clone.

`forge-gui` is never built or used: it is Swing. `forge-ai` has no GUI coupling and brings one library, Apache Commons Math 3.6.1.
It is there for the computer opponent (`computer-player/`, Decision 195) and for three checks of what can be paid:

- `ComputerUtilMana.canPayManaCost` in test mode: can this be paid now? The board dims what cannot be afforded;
- `ComputerUtilMana.calculateManaCost`: a spell's current cost;
- `ComputerUtilMana.getConvokeOrImproviseFromList`: which creatures and artifacts could pay a convoke or improvise cost, while it is
  only being checked (`Paying.java`, `couldConvoke`).

Ship only produced artifacts at runtime: no Forge source and no Maven in the runtime image.

## Forge source preservation model

Upstream Forge is **never modified**. All Proxic code lives outside the Forge tree. A patch needs the owner's approval, lives in
`forge_patches/` as a patch file, and carries a regression test (AGENTS VEND-001, VEND-002). The Docker build applies the patches,
in order, to a fresh clone of the pin; one that does not apply fails the build. **Exactly two are approved and applied**
(`forge_patches/README.md` has each one's defect, reason and test):

| Patch | What it does |
| --- | --- |
| `0001-leyline-last-known-state.patch` | One `game.copyLastState()` after the opening-hand actions, so Leyline of the Void works before anyone has acted |
| `0003-combat-tax-refund.patch` | Gives back an attack or block tax when the declaration is abandoned |

Before proposing a patch, confirm that the defect is Forge's, that the newest Forge has not already fixed it, and that Arena can't
adapt around it without changing a rule. Then consider reporting or fixing it upstream; a local patch is the last choice.

### Reflective reads of Forge

The worker reads two private parts of Forge by reflection, both approved by the owner (AGENTS VEND-004). Each fails soft: the detail
is simply not told.

- `CostAdjustment.checkRequirement(SpellAbility, StaticAbility)` (private, static) is read to name the cards that change a spell's
  cost, by Forge's own test (`CanPay.java`, `costApplies`). If Forge changes it, the words say the change without names
  ("Costs {1} less") and nothing else breaks. `TargetWordsTest.forgeStillHasTheCostTest` and `scripts/lab/check-costs.py`
  "warchief" cover it.
- `ReplacementHandler.replaceDamageList` (private) is read to tell how much damage was prevented, which Forge never announces
  (`Survivors.java`, `damageList`). If Forge changes it, prevented damage is not told.
  `SurvivorsTest.forgeStillHasTheDamageList` and `scripts/lab/check-survivors.py` "holy-day" cover it.

### Dependencies on Forge's order of steps

- **Cancel at a spell's first "Choose one"** relies on Forge asking the modes (`CharmEffect.makeChoices`, from
  `PlaySpellAbility.playAbility`) before the card moves to the stack or anything is paid, with nothing between that question and
  the worker's `MatchController.playChosenSpellAbility` that catches an exception. The worker stops the cast there and calls
  Forge's own clean-up (`Game.clearTopLibsCast`). If Forge moved the card first, the card would not be back in hand. The "cancel"
  scenarios of `scripts/lab/check-modes.py` guard it on every Forge update.
- **The Lab's dice** (test only: `LabDice`, behind the test-deal switch) go behind Forge's public `MyRandom.setRandom` and
  recognise a die roll by name on the call stack (`RollDiceEffect.rollAction`). They rely on Forge's counting `Random` drawing
  `source.nextInt() >>> (32 - bits)`. Every fixed roll is checked against Forge's `GameEventRollDie`, and a roll that is not the
  planned one stops the game (`LabDiceTest`, `scripts/lab/check-groups-5.py` "MECH:ClaimThePrize"). They are never in a real game:
  `scripts/records/check-test-switch.py`.

## Forge adapter strategy

**A Proxic-owned `PlayerController`** on `forge-core` and `forge-game` (and `forge-ai` for the checks above). Forge's own network
layer is not used: it is remote invocation of **GUI** methods over Java serialization, lives entirely in `forge-gui`, and is tied to
Swing, its event thread, `GuiBase` and `FModel`. A browser cannot speak it.

## Forge worker protocol

Proxic's own: JSON lines between server and worker (`FORGE_WORKER_RUNTIME.md`), JSON over WebSocket to the browser
(`MATCH_PROTOCOL.md`). Binding constraints:

- **Object ids MUST be typed** (`card:51`, `stack:3`). Card ids and stack ids share a number space, so a bare
  integer is ambiguous.
- `state_version` must be **server-authoritative and monotonic**.
- A response must be rejected **before** it reaches the waiting game thread: ownership, decision id, duplicate ledger, state version.
- **Keep both duplicate defences**, the ledger *and* the single slot cleared on each ask. Removing either alone appears safe;
  removing both leaked 203 answers in one game.
- The protocol must distinguish **the player being acted for** from **the connection authorised to answer**.
- The browser must never depend on English prompt text.

## Forge process model

**One JVM per match**, started on demand, with no pre-warming (`MatchWorker`). A worker that is killed takes only its own match with
it. Consider a shared JVM only above about 8 matches at once, or below about 4 GB of free memory. Measured memory and start times
are in `FORGE_WORKER_RUNTIME.md`.

## Forge bootstrap requirements

In this order, from a clean JVM (`ForgeRuntime.ensureLoaded`):

```text
Localizer.initialize("en-US", <res>/languages)
Lang.createInstance("en-US")
ImageKeys.initializeDirs("", <empty map>, "", ...)   // empty strings, never null: hasImage() throws otherwise
CardType.Helper.parseTypes(...)                      // each "...Types" section of <res>/lists/TypeLists.txt
CardStorageReader(<res>/cardsfolder)
CardStorageReader(<res>/tokenscripts)                // getAllTokens() throws otherwise
new StaticData(cards, tokens, null, null, editions, <new empty temp folder>,
               blockdata, setlookup, "Latest", false, true, false, false)
```

- **The custom-editions folder is a new empty temporary folder**, never `editions` again: Forge reads custom editions with their type
  forced to custom set and lays each over the real edition of the same code, so passing `editions` twice makes every edition a
  custom set. It may not be a missing folder either: Forge creates one, and the production resource tree is read-only.
- **`loadNonLegalCards` is true** (the one `true` in the call): the card pool is unrestricted, joke sets included.
- Loading the cards takes about 2.8 seconds (measured with forge-2.0.15), so it happens once per worker, on the first request that
  needs it. forge-2.0.16 has 34,465 card scripts and 686 edition files.

## Forge resource requirements

The worker's own check (`ForgeResources.java`) requires all of these, not empty:

```text
cardsfolder/   languages/   editions/   tokenscripts/   lists/   blockdata/
```

- The image ships Forge's whole `res/` tree, `setlookup/` included.
- `lists/` passes a naive absence test, because `editions/` also feeds the type vocabulary. But it is the **only** source of
  `BasicTypes`, `SpellTypes`, `DungeonTypes` and `BattleTypes`. **Ship it.**
- **Forge creates missing resource directories**, which means it writes to the resource tree. The server runs with a read-only root
  filesystem (`read_only: true` in `docker-compose.yml`), so every directory Forge looks for must be in the image.

## State serialization strategy

**Build Proxic's own messages using Forge's visibility APIs.** Do not serialize Forge's `GameView` or `CardView`: that ties the browser
to the shape of Forge's classes and risks sending data meant to be filtered later (AGENTS HID-001).

The worker sends the server a full snapshot per viewer, never a delta. The server sends each page that asks for it a `MATCH_DELTA`
made from that viewer's own full snapshots, and history as "keep N" counts (`docs/game/MATCH_STATE_VISIBILITY.md`).

## Hidden-information strategy

Ask Forge **both** questions, per card, per viewer:

```text
canBeShownTo          zone-level    -- TRUE for everything on the battlefield
canFaceDownBeShownTo  identity      -- governs a face-down permanent
```

Asking only the first leaks face-down identities. Asking only the second blanks the card for its own controller, who may look
(CR 708.5). **Both halves are requirements.**

`Card.getName()` returns the **current** state's name, which for a face-down card is the **empty string**, not null. Fall back to the
original state, and require a *meaningful* name: "not null" is not "identifies the card".

## Semantic-event strategy

Translate Forge's `GameEvent` bus for **presentation only**. The snapshot is authoritative. A dropped event costs an animation, never
correctness, and a reconnect rebuilds from the snapshot alone.

## Object identity strategy

`Card.getId()` is **stable for the lifetime of a match**, including across zone changes, and nothing is recycled. Expose it as the
object id, **typed by kind**. (A card that goes to a hidden zone has its id hidden: `docs/game/MATCH_STATE_VISIBILITY.md`.)

CR 400.7's "new object on zone change" is **not** reflected in the id. Represent it separately if a rule ever needs it.

## Decision ownership strategy

Forge routes a controlled player's decisions to the **controlling** player's `PlayerController` (`Player.getController`). The protocol
therefore carries both identities.

## Formats

**Open Format**: 60 to 100 cards, at most 4 copies of a card, basic lands unlimited, an optional
sideboard, 2 players, unrestricted card pool. The full rules are `docs/game/OPEN_FORMAT.md`.

**Commander** is offered for 2 players (spec 0310). For 3 and 4 it is **planned, not built**, as Two-Headed Giant is (AGENTS
FMT-001, FMT-005): nothing offers them, and the runtime is kept so that they stay reachable. Forge does not support Two-Headed Giant at this pin: no game type, no shared turns, no shared life.

Deck legality is **Proxic's**, not Forge's: `DeckFormat.Constructed` is at least 60 cards with no maximum. Do **not** use
`DeckFormat.canHaveAnyNumberOf()` as the copy-limit exemption: it also exempts "any number" cards, which the owner did not exempt.

## Forge update procedure

```text
1. compare the two checkouts    scripts/engine/forge-release-report.py
2. advance the pinned commit    forge-pin.properties
3. build Forge, with the patches
4. regenerate both generated bases and build the worker
5. run the Forge compatibility tests
6. run Proxic's integration tests
7. review the behaviour changes and write the report
8. the owner accepts the new pin
```

Never silently; never because it compiles (AGENTS VEND-005).

- `forge-release-report.py` tells, before a move: new questions and costs, whether each Forge patch still applies, and cards added,
  changed or gone.
- Regenerate both generated bases, not one: `scripts/engine/generate-controller-base.py` (the questions Forge can ask) and
  `scripts/engine/generate-cost-decision-base.py` (the costs it can ask to be paid). Each diff is the change in what Arena must
  answer, and a new method stays a loud stop until it is built.
- Run `ForgeQuestionRecordTest` as soon as the worker builds, and give every new or changed question a row before any other work: a
  question Forge added has no row, so the build fails until it is classified.
- `ManaPayment.payFromAbility` repeats Forge's `ManaPool.payManaFromAbility` step for step, so that Arena knows which symbol each mana
  paid. It uses only public Forge code, so a Forge change does not break the build: compare the two methods by hand on every Forge
  update. The Lab's `check-mana-balls` fails on a symbol paid wrongly.
- Forge no longer marks a destroyed card, so the worker works it out: a "card destroyed" event marks the next card move, unless Forge
  is checking state-based actions at that moment. That is why Murder's target "was destroyed" while a creature with lethal damage
  "died". Check this order of events again.
- Rebuild the card register and look at what is new: a card whose lines land in "unknown" needs a group, and a new group needs a
  machine check and a look on screen before it counts as verified.
- The report of the update states: the old and new commit, the reason, the build results of Forge and of the worker, the
  compatibility tests, behavior changes, adapter changes needed, and known regressions.

## Required Forge compatibility tests

The minimum set:

```text
clean build of the pinned commit
bootstrap + resource inventory
headless two-player game to completion
targeted spell, response, stack resolution
hidden information from both seats
object identity across zones, duplicates, tokens
wrong-player / duplicate / stale rejection
reconnect and continue
action offered from a non-hand/battlefield zone
abstract-method count diff on PlayerController
```
