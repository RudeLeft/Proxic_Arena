# Rules coverage — who applies each rule, and the proof

**2026-10-23**, after the Phase 8 rules review. A living document: change
it in the same commit as any change to how a rule is applied.

Proxic Arena never implements a Magic rule (AGENTS ARCH-002, PHASE_06
§6.50). **Forge** applies every rule of the Comprehensive Rules (CR).
Arena's part is four things, and each has its proof:

1. **Ask the right player every question Forge has** -- 175 entries
   (170 at forge-2.0.15; spec 0129 added forge-2.0.16's three sticker
   questions and two sideboarding entries, all unreachable then, 2026-12-06;
   spec 0218 made the three sticker questions asked, `scripts/lab/check-stickers.py`),
   generated from Forge itself and held by the build
   (`forge-worker/src/test/resources/forge-questions.tsv`, Phase 8).
2. **Show each player only what they may see** -- every Mechanics Lab
   game is checked (`check-hidden-hands`, `check-snapshot-first`).
3. **Deck legality** -- Open Format is Proxic's own rule, not Forge's
   (`docs/game/OPEN_FORMAT.md`, AGENTS FMT-001/002).
4. **Enforce what Forge leaves to its own screen** -- where Forge's game
   code takes whatever answer its controller returns and only its desktop
   screen checks it (below).

## The rulebook, chapter by chapter

| CR chapter | Applied by | Arena asks / does | Proof (in CI) |
|---|---|---|---|
| 1. Game concepts: starting player, mulligans, winning and losing, conceding | Forge | Who starts; keep or mulligan; which cards go to the bottom; concede | `check-mulligan`, `check-alternate-win`, `check-results`, `check-concede`, `check-karn` |
| 2. Parts of a card | Forge's card data | Shown on the board, as each player may know it | `check-characteristics`, `check-text-effects`, `check-multiface`, `check-printings`, `check-shapes` |
| 3. Card types (Contraptions, Attractions, dungeons, battles included) | Forge | A board row for every type | `check-kinds` over every Lab game, `check-unset`, `check-board-data` |
| 4. Zones, hidden and public | Forge's visibility | Each player's snapshot filtered; since spec 0215 a player's own sideboard (outside the game, CR 400.11a) is sent to that player alone and a chosen companion to both | `check-hidden-hands`, `check-face-down`, `check-library-order`, `check-bottom-order`, `check-surveil`, `check-hidden-information` (sideboard), `check-sideboard` |
| 5. Turn structure, priority, combat | Forge | Attackers, blockers, damage assignment; priority stops and the response window | `check-stops`, `check-blocks`, `check-combat-choices`, `check-results` |
| 6. Spells, abilities, effects: casting, the 40 cost kinds, targets, modes, X, trigger order, replacements | Forge | Every question in the record, answered by the player | the record; `check-you-choose`, `check-cost-kinds`, `check-costs`, `check-modes`, `check-mana-*`, `check-sacrifice`, `check-mindslaver`, `check-panglacial-wurm` |
| 7. Keywords and special rules | Forge | Every keyword that asks a question is built; companion (CR 702.139, spec 0215): Forge's own question before the opening hands, asked as "Use Lurrus of the Dream-Den as your companion?" (spec 0227), and its {3} special action from the card beside the plate | the record; `check-dice`, `check-unset`, `check-coin-flip`, `check-attachments`, `check-tracked-state`, `check-sideboard` companion |
| 8. Multiplayer | -- | Not offered (two players); Commander and Two-Headed Giant are planned | -- |
| 9. Casual variants (Planechase, Archenemy, Vanguard...) | -- | Not offered; the questions only they ask are proven unreachable | `check-unreachable`, `UnreachableQuestionsTest`, `check-dice planar` |

## What Forge leaves to its screen, and Arena enforces

Forge's game code applies what its player controller returns; for these,
Forge's own desktop screen does the checking, so Arena's worker must.

| Rule | Where | Proof |
|---|---|---|
| Legal attacks and blocks -- the whole block (menace, "can't block alone") | `CombatChoices` validates with Forge's `CombatUtil` before answering | `check-blocks` |
| Trample: lethal damage to every blocker before any to the player (CR 702.19b; cited as 702.19c until 2026-12-07, spec 0162); deathtouch makes 1 lethal (702.2c) | `DamageSplits.allLethal`, as Forge's `VAssignCombatDamage.canAssignTo`, for every split asked; since spec 0107 a trampler's split is made for its player (`DamageSplits.usualSplit`: lethal-first by construction) unless changed with "Change split" (`DamagePlans`, used at damage only while `DamagePlans.Plan.fits`), and Forge still checks the map it is given | `check-combat-choices` trample-auto, trample-kept, trample-two-blockers, trample-elf-dies, trample-elf-plan, trample-deathtouch, trample-unblocked |
| Trample over planeswalkers: attacking a planeswalker, lethal to every blocker, then at least the planeswalker's loyalty to it, before any to its controller (CR 702.19c); without it, nothing to the player (702.19f) | Forge puts the planeswalker last in the list it hands `assignCombatDamage` (alone when unblocked) with its controller as the defender (`Combat.assignAttackersDamage`); `DamageSplits.allLethal` reads its loyalty as its lethal, so the player is offered only after it. Since spec 0162 the "Change split" window and its kept plan hold it too (`DamageSplits.damageOrder`), and it is offered also when unblocked (`DamageSplits.trampleSplits`). Not followed: 702.19c's "damage from other creatures assigned in the same step counts toward the loyalty" -- Forge's own screen (`VAssignCombatDamage.getDamageToKill`) and Arena read the loyalty alone (spec 0162, Decisions) | `check-trample-walkers` walker-usual, walker-all, walker-blocked, walker-short, walker-no-over |
| Divided damage or counters: at least 1 to each target, all of it assigned, the split after every target is chosen (CR 601.2d) | `Divisions.divideAll` / `divide` / `finishDivision` | `check-numbers` (split: order, contents, the board after); `check-shapes` (divided damage); `check-you-choose` (Harm's Way's shield) |
| Targets: Forge's candidates only, no more than the most, stopping ("Done") only once enough are chosen; backing out at any point casts nothing (CR 601.2c) | `Targets.selectTargets` -- `enough`, and its own cancel answer `target:cancel` (Phase 9 Amendment 17) | `check-numbers` (targets: what is chosen at each step, cancel at two backs out, Done at one) |
| "Must choose at least one Flagbearer if able" (Standard Bearer, Coalition Flag, Coalition Honor Guard): only the targets the rule allows are offered; a target list the engine still refuses is told, not dropped (spec 0206) | `Targets.selectTargets` applies Forge's own `StaticAbilityMustTarget.filterMustTargetCards` under its client's condition (`canFilterMustTarget`: no parent or sub-ability also targets), and when it filtered offers no player or spell, as Forge's `InputSelectTargets`; Forge's end check (`SpellAbility.setupTargets`) still decides, and its refusal reaches the player (`notifyOfValue` -> `isTargetsRefused` -> `decision.refused`) | `MustTargetTest`; `check-groups-4` SA-TARGET-RULE |
| "A source of your choice" (Harm's Way, the Circles of Protection): only real sources are offered, never the list's own headings, which Forge does not accept (spec 0206) | `OneChoice.chooseOne` drops Forge's "--..." heading cards (`isListHeading`, Forge's own `ChooseSourceEffect.hasSourceLeft` test) | `MustTargetTest`; `check-groups-2` CH-SOURCE |
| Convoke / Improvise / Waterbend: each tapped card pays a mana it can | `MatchController.chooseCardsForConvokeOrImprovise` | `check-costs` |
| Costs paid in a rules-legal order that never loses a card for nothing (CR 601.2h) | `MatchController.orderCosts` -- refundable first, sacrifices last (Phase 8 Amendment 2) | `check-cost-kinds mill-no` |
| Choices between min and max (sacrifice, discard, reveal, "any number") | `pickSeveral` / `pickCards`: never fewer than required, a pass only when allowed | the record's scenarios |
| A card in another player's graveyard or exile that a player may use (Gonti's, Hostage Taker's: CR 109.5's "you may cast") is offered to that player, as its own cards are (FMT-003) | `MatchController` adds Forge's own `Player#getCardsActivatableInExternalZones` to the player's zones; the offer is still Forge's (`getAllPossibleAbilities`, its restrictions and timing). Before spec 0087 such a card was never offered | `check-piles gonti` |
| What is offered: Forge's `getAllPossibleAbilities`, screened by its own restrictions and timing, and a required target exists (Forge `TargetRestrictions.hasCandidates`, spec 0108); a charm (its mode first) and an "up to" target stay offered, and what is left out for want of a target says why ("There's no attacking creature to target."). *(2026-12-22, a documentation check: since spec 0264 the restrictions and timing are asked of the card as it is cast (`CanPay.allowedNow`, Forge's `getAlternateHost`), so a foretold Saw It Coming is an instant; and a target on the stack is counted with Forge's `getNumCandidates`, since `hasCandidates` answers yes for any stack target, so with nothing to counter it is greyed, "No spell to counter".)* | `MatchController.chooseSpellAbilityToPlay`'s offer loop, `WhyNot.targetless` / `WhyNot.noTarget` | `check-no-target`; `ForetoldTest` (spec 0264) |

- A spell on the stack is offered once as a target, as the spell itself (`target:stack:<id>`,
  "Lightning Bolt on the stack"), never also as its card (owner's choice). Forge's candidate
  list holds the card too when the target zone includes the stack, but an answer with the card
  makes counter, copy, change-target and gain-control effects silently do nothing.

## The question record

- Every question Forge can put to a player, and every cost kind, has one row in
  `forge-worker/src/test/resources/forge-questions.tsv` with a status and its proof: ASKS (put
  to the player; a Mechanics Lab game must really ask it), TELLS (the player is informed,
  privately when it is private), ENGINE (housekeeping with no choice in it), UNREACHABLE (cannot
  arise under Open Format; a test asserts why), ROUTES-TO (forwards to another row),
  NOT-A-QUESTION (a property) and UNBUILT (stops the match loudly). A status changes only
  together with its evidence.
- Three checks hold the record: `ForgeQuestionRecordTest` (a row for every entry in the compiled
  Forge, and a status that matches the code), `scripts/records/check-question-record.py` (the
  evidence exists and runs in CI) and `scripts/traces/check-questions-asked.py` (every ASKS
  question was really asked in that run's Lab games).
- The record cannot see a method that quietly returns a sensible-looking default: to the checks
  it counts as answered. When adding or changing an answer in the worker, check by hand that it
  is not choosing for the player, and list every answer given without asking in the table below.

## Every answer Arena gives without asking -- and why it is not a guess

Phase 8 point 5: nothing is answered for a player. These are the only
places a question Forge puts is answered by Arena, each matching Forge's
own human screen or a rule that leaves no choice:

| Question | Arena's answer | Why |
|---|---|---|
| A priority pass with nothing on the stack, outside the stops rule's moments | pass | One rule for everyone, nothing to set (spec 0035; was PHASE_07 Amendment 13) |
| A priority pass with something on the stack but nothing you could do | pass | Nothing to choose |
| A required choice whose only candidate is a target the same ability already holds (Equip: Forge asks again over the target just clicked) | that target | The player's own click chose it. An optional choice, or a candidate the ability did not target, is still asked (`TargetRefusalsTest`) |
| The pass that lets the top of the stack resolve when nobody was asked about it (both seats passed for) | pass, held first: the boards mark the top `rest` and the game thread waits 2.5 s plus the card's arrival allowance (3400 ms a cast spell since spec 0105 Amendment 2, owner 2026-11-20; 700 an ability, trigger or copy), 0.8 s for each further one in a run; nothing about who is asked or what resolves changes (`StackRests`, `GameHost.restBeforePass`) | Spec 0105 (owner Q2 B): a spell nobody could answer resolved before either screen drew it on the stack. `check-stack-rests` |
| Your own Main 1 with nothing you could play (no land to play, nothing payable) | pass, and the rest of the turn too -- said on the act button ("Passing" / "Nothing to play", with the reason in its hover note: "Nothing to play: One land; no land in hand"; spec 0097 item 2, a notice before), each step held 0.4 s so the turn moves where you can see it. Since spec 0124 it is re-checked at every such point (`PriorityStops#passedTurn`): a card drawn that can be played ends it, a land played gives a fresh reason, and once something you could play was passed up it does not come back that turn; while the other player acts the button says their move | Spec 0061, item 2: the turn used to vanish in a tenth of a second, unexplained |
| Your OWN spell or trigger on top, and you could act | asked, as a **response window**: your page passes after a visible 5-second countdown you let run out (a click on it passes at once); the pause in its circle holds it until you pass, and a tab not in front never counts down (Phase 9 Amendments 13, 15) | Phase 8 Amendment 4, specs 0005 and 0035 |
| One legal answer: a colour, number, counter kind, keyword, face, type, protection, name, replacement or cost reduction with one legal answer (one defender, one blocker taking all the damage) | that answer. What a token that enters attacking attacks (Hero of Bladehold's Soldiers), with one possible defender: that defender, not asked; two or more (a planeswalker, a battle): asked (spec 0256 item 6, Phase 12 Decision 123, `OneChoice.onlyDefenderForAToken`). A card or player an effect has you choose, a mode, a new target or a spell to cast: always asked otherwise, even with one (spec 0104; `MatchController.chooseSingleEntityForEffect`, `chooseModeForAbility`, `chooseTarget`, `chooseSingleSpellForEffect`, `chooseSpellAbilitiesForEffect`). The half of an adventure card a free cast offers (Forge's Play effect: cascade): always asked, even when only one half can be cast (spec 0104 Amendment 1, `MatchController.getAbilityToPlay`, `freeCastOfAdventure`); any other card with one ability: the card clicked is the choice | Forge's human screen does the same for the first group; the second reverses part of this row as accepted at the Phase 8 exit gate, by the owner's decision (spec 0104, Q1 A). `check-always-choose` |
| A battle entering (a Siege: Invasion of Zendikar): Forge's "which effect applies" between choosing its protector and entering with its defense counters | the protector first, not asked; the counters follow, then the protector is chosen as usual | Both happen whichever applies first (CR 616.1: each applies in turn, and neither changes the other), so the order is no choice; Forge's question showed two rules texts and explained nothing. Only this pair: any other "which applies first" is still asked (spec 0258 item 16, Phase 12 Decision 125, `OneChoice.battleProtectorOfPair`). `BattleEntersTest`, `check-shapes` battle |
| Who splits the cards of Fact or Fiction (a two-piles effect's `Separator$` or `Chooser$`) when only one player can | that player, not asked | The card says who ("An opponent separates..."); with one opponent Forge's "Chooser:" offers one name. The same as the `Chooser$ You` step of spec 0104 (spec 0258 item 18, Phase 12 Decision 125, `OneChoice.chooseOne`). `check-card-trays` piles |
| Attacks and blocks chosen as a selection pointed at what they attack or block (Phase 9 W-14; the block-many chooser is gone) | the player's page answers Forge's own per-creature questions ("attack with which?", "attack what?", "block with which?", "block what?") for each creature it was given, stopping at the first Forge does not offer, the rest still selected | Phase 9 Amendment 11, spec 0037 Amendment 2: the player's choice, given once |
| A blocked trampler's damage split, by its own player, when it can trample over (its damage beats its blockers' total lethal), or one blocker takes it all; since spec 0162 also a trampler over planeswalkers attacking a planeswalker, blocked or not (the planeswalker last in the split, its loyalty its lethal) | the usual split: each blocker in Forge's order its lethal (deathtouch 1, damage already marked counted: `DamageSplits.lethal`), the rest to the defender (`DamageSplits.usualSplit`, `DamageSplits.automatic`). The player may change it before damage: at declare blockers their seat is stopped with a "Change split" option per such attacker (`DamageSplits.trampleSplits`, `PriorityStops.shouldAsk`'s `splitOpen`), which asks today's damage window then and keeps the answer (`DamagePlans`); at damage a kept plan that still fits is used, one that no longer fits (an Elf died: Heedless One hits for less) is asked again, filled in with the new usual split. When a changed split kept the extra on the blockers, the defender is told (`ActionReports` kind `TRAMPLE_KEPT`). Two or more blockers with no excess, and a creature that divides its damage as it chooses, are asked as before | **An owner-approved exception to "you always choose"** (spec 0107, Q5b, 2026-11-19; spec 0162 extended it to the planeswalker trampled over, owner 2026-12-07): the choice stays the player's, but its default is applied without a click. `check-combat-choices` trample-*, `check-trample-walkers` |
| `chooseNumberForCostReduction` | the whole reduction | Forge's human screen asks only in its "full control" mode |
| `chooseManaFromPool` (Forge's automatic pool payment, a tie) | the first | as Forge's screen; only reached while a cost is checked |
| `sideboard` | none | Sideboarding between games: a match is one game and a sideboard is never swapped (spec 0215, Phase 12 Decision 90 R5; FMT-002 as amended allows an optional sideboard, which this question never touches) |
| `sideboardsByItself`, `getSideboardingReport` (forge-2.0.16) | Forge's defaults: no, nothing | Read only while sideboarding between games, which one game a match never reaches (spec 0129; `UnreachableQuestionsTest`) |
| A question while Forge only *checks* whether a cost can be paid (assist) | none asked | `CHECKING` guard: a check is not a payment |
| Convoke, improvise, waterbend or delve while Forge only *checks* a cost (can it be paid? what does it cost now?) | none asked; the check counts what those cards COULD pay -- Forge's AI matcher `ComputerUtilMana.getConvokeOrImproviseFromList` over cards with no mana ability of their own (`Paying.couldConvoke`), and for delve as many graveyard cards as count | `CHECKING` guard, owner 2026-11-08: Forge asks these even in test mode, so Venerated Loxodon in hand asked "tap a creature for Convoke" twice per priority and Treasure Cruise about ten delve questions. Casting still asks, card by card. `check-costs` delve/convoke/improvise: no question outside a cast, dimmed exactly when lands and those cards cannot pay |
| A question interrupted while a match is being stopped | the first answer | Only as the game ends; recorded in the Phase 8 exit gate |

Every other question is asked of the player Forge names, and a question
Proxic cannot answer stops the game loudly, naming the card (Phase 8
P8-G), never guessing. One exception, for costs (spec 0208, Phase 12
Decision 81 A): a cost Proxic can't pay yet, on the player's **own** spell
or activated ability, is answered "not paid" -- Forge takes the action back
and refunds it, the player alone is told "Proxic can't do this yet: ...
Nothing happened, and your {R} is back.", and admins still get the loud log
line and the reached-costs record. A cost asked of an effect or a trigger
still stops the game loudly. Since spec 0208 every cost form found in the
pool is asked (the 17 the Gate 9 research listed: exile from the top of a
library or a single graveyard, totals, shared type, different or same
names, Jotun Grunt's upkeep), so the net is a backstop
(`CantPayYetTest`, Lab `check-cost-forms.py`).

- A trigger's own "you may pay" mana cost is asked as yes or no before the payment. When Forge's
  own check says it can't be paid it is not asked, because not paying is the only answer, and
  both players get a report that says so (owner's choice).
- A changed trample split is used once, for the first damage it meets. With double strike the
  second damage step goes back to the usual split.
- Copies of one trigger (same card name, same words apart from the cause and card numbers) are
  not asked for an order, because any order gives the same result. When the ability reads what
  caused it (`Triggered...`), the full words are compared, so a difference in cause keeps the
  question. (owner's choice)
- "Which applies first?" is not asked when all the replacement effects read the same apart from
  card numbers (two Leylines of the Void): the first is taken and their permanents pulse.
  (owner's choice)
- An answer given once for all copies of a trigger is still sent copy by copy, and ends when
  another card's trigger asks or a new batch starts.

## Cards Arena does not cover

The answer to "which cards don't we cover?" (owner, Phase 12 Decision 94,
2026-12-17: "if I ask which cards we don't cover I don't want you to
forget"). Counts are from the engine's card list and are approximate.

| Family | Cards | Why | ROADMAP |
| --- | --- | --- | --- |
| Planechase planes and phenomena | ~173 | need a planar deck and the planar die | Planechase (planned, not scoped) |
| Archenemy schemes | ~102 | need a scheme deck | Archenemy (noted, not planned) |
| Conspiracy cards | ~25 | start the game beside the deck; draft-set cards | Conspiracy cards (noted, not planned) |
| Draft bonuses ("as you draft") | ~63 | the cards play normally; only the drafting bonus does nothing | Draft mode (noted, not planned) |
| Ante cards (Jeweled Bird, Contract from Below, Darkpact...) | ~9 | Arena never plays for ante | Ante (planned, not scoped) |
| Commander-only effects (a card becoming a commander, the command zone) | a few | no Commander format | Commander (planned, not scoped) |
| Cards the engine cannot play (digital-only Alchemy, some promos) | ~26 | refused at import; the Deck Builder page marks them "Can't be played yet" | none |

Gate 9's card groups for these are "excluded-unreachable" (Decisions 88, 89,
93, 94); everything else in the pool is checked (385 of 400 groups; the other 15
are dispositions, `docs/register/group-verification.json`). Covered
since Phase 12: sideboard cards, wishes and companions (spec 0215), Unfinity
stickers (0218), Contraptions and Attractions (checked with spec 0219's Lab
dice).

## Known limits

- A few dozen real cards Forge cannot play at all (digital-only Alchemy,
  some promos; ~26 measured 2026-10-02, before the joke sets were added):
  refused at import, and marked "Can't be played yet" on the Deck Builder
  page.
- Forge's own bugs: two carried as patches (`forge_patches/0001`, the
  Leyline; `0003`, attack and block taxes given back when the declaration
  is abandoned, RD-001, spec 0217); the second (0002, token speed) dropped at Forge 2.0.16, whose
  own lookup made it unneeded in the measured case (spec 0129; not to be
  redone: the owner took it off the Phase 12 list the same day, "Take it
  off", 2026-11-29).
- Not offered: multiplayer, the casual variants, clocks or time limits.
  (Unfinity stickers were refused from spec 0129 until spec 0218, Decision
  92: Forge plays them, Arena gives a sticker deck its ten sheets and asks
  the three sticker questions, CR 123.)
