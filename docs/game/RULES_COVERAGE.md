# Rules coverage — who applies each rule, and the proof

Change this file in the same commit as any change to how a rule is applied. Entries marked "(owner's choice)" may not
change without asking.

Proxic Arena never implements a Magic rule (AGENTS ARCH-002). **Forge** applies every rule of the Comprehensive Rules (CR).
Arena's part is four things, and each has its proof:

1. **Ask the right player every question Forge has:** 175 entries, generated from Forge itself and held by the build
   ("The question record", below).
2. **Show each player only what they may see:** every Mechanics Lab game is checked (`check-hidden-hands`,
   `check-snapshot-first`).
3. **Deck legality:** Open Format is Proxic's own rule, not Forge's (`docs/game/OPEN_FORMAT.md`, AGENTS FMT-001/002).
4. **Enforce what Forge leaves to its own screen:** Forge's game code takes whatever answer its controller returns, and
   only its desktop screen checks it (below).

## The rulebook, chapter by chapter

| CR chapter | Applied by | Arena asks / does | Proof (in CI) |
|---|---|---|---|
| 1. Game concepts: starting player, mulligans, winning and losing, conceding | Forge | Who starts; keep or mulligan; which cards go to the bottom; concede | `check-mulligan`, `check-alternate-win`, `check-results`, `check-concede`, `check-karn` |
| 2. Parts of a card | Forge's card data | Shown on the board, as each player may know it | `check-characteristics`, `check-text-effects`, `check-multiface`, `check-printings`, `check-shapes` |
| 3. Card types (Contraptions, Attractions, dungeons, battles included) | Forge | A board row for every type | `check-kinds` over every Lab game, `check-unset`, `check-board-data` |
| 4. Zones, hidden and public | Forge's visibility | Each player's snapshot filtered; a player's own sideboard (outside the game, CR 400.11a) is sent to that player alone and a chosen companion to both | `check-hidden-hands`, `check-face-down`, `check-library-order`, `check-bottom-order`, `check-surveil`, `check-hidden-information` (sideboard), `check-sideboard` |
| 5. Turn structure, priority, combat | Forge | Attackers, blockers, damage assignment; priority stops and the response window | `check-stops`, `check-blocks`, `check-combat-choices`, `check-results` |
| 6. Spells, abilities, effects: casting, the 40 cost kinds, targets, modes, X, trigger order, replacements | Forge | Every question in the record, answered by the player | the record; `check-you-choose`, `check-cost-kinds`, `check-costs`, `check-modes`, `check-mana-*`, `check-sacrifice`, `check-mindslaver`, `check-panglacial-wurm` |
| 7. Keywords and special rules | Forge | Every keyword that asks a question is built; companion (CR 702.139): Forge's own question before the opening hands, asked as "Use Lurrus of the Dream-Den as your companion?", and its {3} special action from the card beside the plate | the record; `check-dice`, `check-unset`, `check-coin-flip`, `check-attachments`, `check-tracked-state`, `check-sideboard` companion |
| 8. Multiplayer | Forge | Commander for 3 and 4 is being built (spec 0312); Two-Headed Giant is planned | spec 0312's acceptance tests |
| 9. Casual variants (Planechase, Archenemy, Vanguard...) | -- | Not offered; the questions only they ask are proven unreachable | `check-unreachable`, `UnreachableQuestionsTest`, `check-dice planar` |

## What Forge leaves to its screen, and Arena enforces

Forge's game code applies what its player controller returns; for these,
Forge's own desktop screen does the checking, so Arena's worker must.

| Rule | Where | Proof |
|---|---|---|
| Legal attacks and blocks -- the whole block (menace, "can't block alone") | `CombatChoices` validates with Forge's `CombatUtil` before answering | `check-blocks` |
| Trample: lethal damage to every blocker before any to the player (CR 702.19b); deathtouch makes 1 lethal (702.2c) | `DamageSplits.allLethal`, as Forge's `VAssignCombatDamage.canAssignTo`, for every split asked; a trampler's split is made for its player (`DamageSplits.usualSplit`: lethal-first by construction) unless changed with "Change split" (`DamagePlans`, used at damage only while `DamagePlans.Plan.fits`), and Forge still checks the map it is given | `check-combat-choices` trample-auto, trample-kept, trample-two-blockers, trample-elf-dies, trample-elf-plan, trample-deathtouch, trample-unblocked |
| Trample over planeswalkers: attacking a planeswalker, lethal to every blocker, then at least the planeswalker's loyalty to it, before any to its controller (CR 702.19c); without it, nothing to the player (702.19f) | Forge puts the planeswalker last in the list it hands `assignCombatDamage` (alone when unblocked) with its controller as the defender (`Combat.assignAttackersDamage`); `DamageSplits.allLethal` reads its loyalty as its lethal, so the player is offered only after it. The "Change split" window and its kept plan hold it too (`DamageSplits.damageOrder`), and it is offered also when unblocked (`DamageSplits.trampleSplits`). Not followed: 702.19c's "damage from other creatures assigned in the same step counts toward the loyalty". Forge's own screen (`VAssignCombatDamage.getDamageToKill`) and Arena read the loyalty alone | `check-trample-walkers` walker-usual, walker-all, walker-blocked, walker-short, walker-no-over |
| Divided damage or counters: at least 1 to each target, all of it assigned, the split after every target is chosen (CR 601.2d) | `Divisions.divideAll` / `divide` / `finishDivision` | `check-numbers` (split: order, contents, the board after); `check-shapes` (divided damage); `check-you-choose` (Harm's Way's shield) |
| Targets: Forge's candidates only, no more than the most, stopping ("Done") only once enough are chosen; backing out at any point casts nothing (CR 601.2c) | `Targets.selectTargets` -- `enough`, and its own cancel answer `target:cancel` | `check-numbers` (targets: what is chosen at each step, cancel at two backs out, Done at one) |
| "Must choose at least one Flagbearer if able" (Standard Bearer, Coalition Flag, Coalition Honor Guard): only the targets the rule allows are offered; a target list the engine still refuses is told, not dropped | `Targets.selectTargets` applies Forge's own `StaticAbilityMustTarget.filterMustTargetCards` under its client's condition (`canFilterMustTarget`: no parent or sub-ability also targets), and when it filtered offers no player or spell, as Forge's `InputSelectTargets`; Forge's end check (`SpellAbility.setupTargets`) still decides, and its refusal reaches the player (`notifyOfValue` -> `isTargetsRefused` -> `decision.refused`) | `MustTargetTest`; `check-groups-4` SA-TARGET-RULE |
| "A source of your choice" (Harm's Way, the Circles of Protection): only real sources are offered, never the list's own headings, which Forge does not accept | `OneChoice.chooseOne` drops Forge's "--..." heading cards (`isListHeading`, Forge's own `ChooseSourceEffect.hasSourceLeft` test) | `MustTargetTest`; `check-groups-2` CH-SOURCE |
| Convoke / Improvise / Waterbend: each tapped card pays a mana it can | `MatchController.chooseCardsForConvokeOrImprovise` | `check-costs` |
| Costs paid in a rules-legal order that never loses a card for nothing (CR 601.2h) | `MatchController.orderCosts` -- refundable first, sacrifices last | `check-cost-kinds mill-no` |
| Choices between min and max (sacrifice, discard, reveal, "any number") | `pickSeveral` / `pickCards`: never fewer than required, a pass only when allowed | the record's scenarios |
| A card in another player's graveyard or exile that a player may use (Gonti's, Hostage Taker's: CR 109.5's "you may cast") is offered to that player, as its own cards are (FMT-003) | `MatchController` adds Forge's own `Player#getCardsActivatableInExternalZones` to the player's zones; the offer is still Forge's (`getAllPossibleAbilities`, its restrictions and timing) | `check-piles gonti` |
| What is offered: Forge's `getAllPossibleAbilities`, screened by its own restrictions and timing, and a required target exists (Forge `TargetRestrictions.hasCandidates`); a charm (its mode first) and an "up to" target stay offered, and what is left out for want of a target says why ("There's no attacking creature to target."). The restrictions and timing are asked of the card as it is cast (`CanPay.allowedNow`, Forge's `getAlternateHost`), so a foretold Saw It Coming is an instant. A target on the stack is counted with Forge's `getNumCandidates`, because `hasCandidates` answers yes for any stack target, so with nothing to counter it is greyed, "No spell to counter". | `MatchController.chooseSpellAbilityToPlay`'s offer loop, `WhyNot.targetless` / `WhyNot.noTarget` | `check-no-target`; `ForetoldTest` |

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

Nothing is answered for a player. These are the only places a question Forge puts is answered by Arena, each matching
Forge's own human screen, a rule that leaves no choice, or an exception the owner approved:

| Question | Arena's answer | Why |
|---|---|---|
| A priority pass with nothing on the stack, outside the stops rule's moments | pass | One rule for everyone, nothing to set |
| A priority pass with something on the stack but nothing you could do | pass | Nothing to choose |
| A required choice whose only candidate is a target the same ability already holds (Equip: Forge asks again over the target just clicked) | that target | The player's own click chose it. An optional choice, or a candidate the ability did not target, is still asked (`TargetRefusalsTest`) |
| The pass that lets the top of the stack resolve when nobody was asked about it (both seats passed for) | pass, held first: the boards mark the top `rest` and the game thread waits 2.5 s plus the card's arrival allowance (3400 ms a cast spell, the owner's choice; 700 ms an ability, trigger or copy), 0.8 s for each further one in a run; against the computer a cast spell takes the 700 ms too, and a click ends the wait (`REST_OVER`); nothing about who is asked or what resolves changes (`StackRests`, `GameHost.restBeforePass`) | Otherwise a spell nobody could answer resolves before either screen has drawn it on the stack (owner's choice). `check-stack-rests` |
| Your own Main 1 with nothing you could play (no land to play, nothing payable) | pass, and the rest of the turn too -- said on the act button ("Passing" / "Nothing to play", with the reason in its hover note: "Nothing to play: One land; no land in hand"), each step held 0.4 s so the turn moves where you can see it. It is re-checked at every such point (`PriorityStops#passedTurn`): a card drawn that can be played ends it, a land played gives a fresh reason, and once something you could play was passed up it does not come back that turn; while the other player acts the button says their move | Otherwise the turn vanishes in a tenth of a second, unexplained |
| Your OWN spell or trigger on top, and you could act | asked, as a **response window**: your page passes after a visible 5-second countdown you let run out (a click on it passes at once); the pause in its circle holds it until you pass, and a tab not in front never counts down | The player is asked; only the waiting ends by itself (owner's choice) |
| One legal answer: a colour, number, counter kind, keyword, face, type, protection, name, replacement or cost reduction with one legal answer (one defender, one blocker taking all the damage) | that answer. What a token that enters attacking attacks (Hero of Bladehold's Soldiers), with one possible defender: that defender, not asked; two or more (a planeswalker, a battle): asked (`OneChoice.onlyDefenderForAToken`). A card on the battlefield or a player an effect makes you choose, with only one: the page answers it after the gold gem has been on it for a moment (`oneAnswer.ts`); never a "may", a target, or cards you are looking at. Any other card, a mode, a new target or a spell to cast: always asked otherwise, even with one (`MatchController.chooseSingleEntityForEffect`, `chooseModeForAbility`, `chooseTarget`, `chooseSingleSpellForEffect`, `chooseSpellAbilitiesForEffect`). The half of an adventure card a free cast offers (Forge's Play effect: cascade): always asked, even when only one half can be cast (`MatchController.getAbilityToPlay`, `freeCastOfAdventure`); any other card with one ability: the card clicked is the choice | Forge's human screen does the same for the first group; always asking for the second is the owner's choice. `check-always-choose` |
| A battle entering (a Siege: Invasion of Zendikar): Forge's "which effect applies" between choosing its protector and entering with its defense counters | the protector first, not asked; the counters follow, then the protector is chosen as usual | Both happen whichever applies first (CR 616.1: each applies in turn, and neither changes the other), so the order is no choice; Forge's question showed two rules texts and explained nothing. Only this pair: any other "which applies first" is still asked (`OneChoice.battleProtectorOfPair`). `BattleEntersTest`, `check-shapes` battle |
| Which mana a source makes for a payment | only the colors the cost asks for, each once, by the ability that costs nothing if there is one; with 1 left, that one. Every color when the card counts what was spent on it (converge, "was spent") | A color that only pays generic mana is worth no more than another (`ManaWays`). `ManaWaysTest`, `check-mana-choice` |
| The order of copies of one card (Brainstorm putting back two of the same) | Forge's own order | Nothing tells them apart, so there is nothing to choose; a card changed for good is told apart (`Ordering.allTheSame`) |
| A cost exiling as many cards as there are (Ox of Agonas: 8 of 8) | one question, "Exile all 8", which can be cancelled | The cards are not a choice, paying is (`CardCosts`) |
| Abilities at once in an order the player said "Always This Order" to | that order, for exactly the same abilities, until the game ends (`keptOrders.ts`) | The player's own choice, given once |
| Who splits the cards of Fact or Fiction (a two-piles effect's `Separator$` or `Chooser$`) when only one player can | that player, not asked | The card says who ("An opponent separates..."); with one opponent Forge's "Chooser:" offers one name. The same for a `Chooser$ You` step (`OneChoice.chooseOne`). `check-card-trays` piles |
| Attacks and blocks chosen as a selection pointed at what they attack or block | the player's page answers Forge's own per-creature questions ("attack with which?", "attack what?", "block with which?", "block what?") for each creature it was given, stopping at the first Forge does not offer, the rest still selected | The player's choice, given once |
| A blocked trampler's damage split, by its own player, when it can trample over (its damage beats its blockers' total lethal), or one blocker takes it all; also a trampler over planeswalkers attacking a planeswalker, blocked or not (the planeswalker last in the split, its loyalty its lethal) | the usual split: each blocker in Forge's order its lethal (deathtouch 1, damage already marked counted: `DamageSplits.lethal`), the rest to the defender (`DamageSplits.usualSplit`, `DamageSplits.automatic`). The player may change it before damage: at declare blockers their seat is stopped with a "Change split" option per such attacker (`DamageSplits.trampleSplits`, `PriorityStops.shouldAsk`'s `splitOpen`), which asks today's damage window then and keeps the answer (`DamagePlans`); at damage a kept plan that still fits is used, one that no longer fits (an Elf died: Heedless One hits for less) is asked again, filled in with the new usual split. When a changed split kept the extra on the blockers, the defender is told (`ActionReports` kind `TRAMPLE_KEPT`). Two or more blockers with no excess, and a creature that divides its damage as it chooses, are asked as before | **An owner-approved exception to "you always choose"** (the planeswalker trampled over included): the choice stays the player's, but its default is applied without a click. `check-combat-choices` trample-*, `check-trample-walkers` |
| `chooseNumberForCostReduction` | the whole reduction | Forge's human screen asks only in its "full control" mode |
| `chooseManaFromPool` (Forge's automatic pool payment, a tie) | the first | as Forge's screen; only reached while a cost is checked |
| `sideboard` | none | Sideboarding between games: a match is one game and a sideboard is never swapped. The optional sideboard (FMT-002) never touches this question |
| `sideboardsByItself`, `getSideboardingReport` | Forge's defaults: no, nothing | Read only while sideboarding between games, which one game a match never reaches (`UnreachableQuestionsTest`) |
| A question while Forge only *checks* whether a cost can be paid (assist) | none asked | `CHECKING` guard: a check is not a payment |
| Convoke, improvise, waterbend or delve while Forge only *checks* a cost (can it be paid? what does it cost now?) | none asked; the check counts what those cards COULD pay -- Forge's AI matcher `ComputerUtilMana.getConvokeOrImproviseFromList` over cards with no mana ability of their own (`Paying.couldConvoke`), and for delve as many graveyard cards as count | `CHECKING` guard: Forge asks these even in test mode, so without it Venerated Loxodon in hand asks "tap a creature for Convoke" twice per priority and Treasure Cruise about ten delve questions (owner's choice). Casting still asks, card by card. `check-costs` delve/convoke/improvise: no question outside a cast, dimmed exactly when lands and those cards cannot pay |
| A question interrupted while a match is being stopped | the first answer | Only as the game ends |

Every other question is asked of the player Forge names, and a question Proxic cannot answer stops the game loudly, naming
the card, never guessing. **One exception, for costs (owner's choice):** a cost Proxic can't pay yet, on the player's
**own** spell or activated ability, is answered "not paid". Forge takes the action back and refunds it, the player alone is
told "Proxic can't do this yet: ... Nothing happened, and your {R} is back.", and admins still get the loud log line and
the reached-costs record. A cost asked of an effect or a trigger still stops the game loudly. Every cost form found in the
pool is asked (exile from the top of a library or a single graveyard, totals, shared type, different or same names, Jotun
Grunt's upkeep and the rest), so this is a backstop (`CantPayYetTest`, Lab `check-cost-forms.py`).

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

The answer to "which cards don't we cover?". Keep it complete: the owner asked that nothing be forgotten here. Counts are
from the engine's card list and are approximate.

| Family | Cards | Why | ROADMAP |
| --- | --- | --- | --- |
| Planechase planes and phenomena | ~173 | need a planar deck and the planar die | Planechase (planned, not scoped) |
| Archenemy schemes | ~102 | need a scheme deck | Archenemy (noted, not planned) |
| Conspiracy cards | ~25 | start the game beside the deck; draft-set cards | Conspiracy cards (noted, not planned) |
| Draft bonuses ("as you draft") | ~63 | the cards play normally; only the drafting bonus does nothing | Draft mode (noted, not planned) |
| Ante cards (Jeweled Bird, Contract from Below, Darkpact...) | ~9 | Arena never plays for ante | Ante (planned, not scoped) |
| Commander-only effects (a card becoming a commander, the command zone) | a few | do nothing in Open Format | Commander for 2 players (spec 0310; `check-commander`) |
| Cards the engine cannot play (digital-only Alchemy, some promos) | ~26 | refused at import; the Deck Builder page marks them "Can't be played yet" | none |

The behaviour groups that hold only these cards have the owner's disposition "excluded-unreachable"; everything else in the
pool is checked (385 of the 400 groups verified, the other 15 with a disposition: `docs/register/group-verification.md`).
Sideboard cards, wishes and companions, Unfinity's stickers, Contraptions and Attractions are covered.

## Known limits

- A few dozen real cards Forge cannot play at all (digital-only Alchemy, some promos; about 26, not counting the joke
  sets): refused at import, and marked "Can't be played yet" on the Deck Builder page.
- Forge's own faults are patched in `forge_patches/`: `0001` (the Leyline) and `0003` (attack and block taxes given back
  when the declaration is abandoned, RD-001). There is no 0002: it made tokens faster, Forge's own lookup now does that, and
  it is not to be redone (owner's choice).
- Not offered: multiplayer, the casual variants, clocks or time limits.
