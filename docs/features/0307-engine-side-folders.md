# 0307 — Our code around the rules engine in folders, and the largest files split

**Status:** Built, released in 1.144.0 (2026-12-28). Approved by the owner 2026-12-27, by prompt ("Approve the layout", Canvas 101; Decision 183). Phase 15, area 7.

**Rules:** Presentation only -- where our own code beside the rules engine lives; no Magic rule changes. Every rule, question,
word and report stays as it is. Forge's own code is not touched: official 2.0.16 with patches 0001 and 0003, as before.

Paths are under `forge-worker/src/main/java/net/barnflix/proxic/worker/game/`. The 5 files that start the worker stay in
`worker/`. A test goes with what it tests.

## 1. The folders

| Folder | What it holds | Files |
|---|---|---|
| `run/` | starting a game, waiting for a player, whose turn it is to act | `DecisionGate.java`, `GameHost.java`, `PriorityStops.java`, `StackRests.java`, `WorkerLobbyPlayer.java` |
| `ask/` | each question a player answers: targets, cards, piles, votes | `GeneratedControllerBase.java`, `MatchController.java`, `NotChosen.java`, `PileWords.java`, `Rebalanced.java`, `SacrificeTurns.java`, `VoteWords.java`, `WhyNot.java`, `YesNoWords.java` |
| `combat/` | attackers, blockers and combat damage | `BlockRefusals.java`, `CombatChoices.java`, `CombatDamage.java`, `DamagePlans.java`, `PrivateCombat.java` |
| `pay/` | mana and every other cost | `CostPicks.java`, `CostWords.java`, `GeneratedCostDecisionBase.java`, `ManaPayment.java`, `MatchCostDecision.java`, `NumberCosts.java`, `OneMove.java`, `PayingFor.java`, `Payments.java` |
| `view/` | what each player sees of the table | `Lasting.java`, `LibraryTops.java`, `Marks.java`, `PileUses.java`, `PlayerMarks.java`, `PlayerRules.java`, `PlayerStates.java`, `Polish.java`, `SpellChoices.java`, `Spent.java`, `States.java`, `Stickers.java`, `ViewerSnapshot.java` |
| `hidden/` | keeps a hidden card secret: hands, libraries, face-down cards | `HiddenIds.java`, `KnownTops.java`, `SeenHands.java`, `WireIds.java` |
| `report/` | what happened: the report windows and the play log, in plain words | `ActionReports.java`, `Causes.java`, `Copies.java`, `DestroyWatch.java`, `LifeChanges.java`, `Moves.java`, `PlainWords.java`, `PlayLog.java`, `ReportBook.java`, `Skips.java`, `StackLeft.java`, `Survivors.java` |
| `lab/` | for tests only: set hands and dice | `LabDeal.java`, `LabDice.java`, `Timing.java` |

Java keeps a class or a method that is not `public` to its own folder. Where another folder needs one, that one is made
`public`, and nothing else is.

## 2. The splits

The largest files are split by job. The class the engine calls stays, and each question it is asked is answered by the file for
that kind of question.

| File | Lines before | Lines now | Its new files, beside it |
|---|---|---|---|
| `MatchController.java` | 8,534 | 927 | `ActionWords.java`, `CanPay.java`, `CardPicks.java`, `DiceAndUnsets.java`, `Divisions.java`, `Looking.java`, `Modes.java`, `NamesAndColors.java`, `Numbers.java`, `OneChoice.java`, `OpeningChoices.java`, `Ordering.java`, `Paying.java`, `Playing.java`, `PlayLines.java`, `Reveals.java`, `Targets.java`, `ToldValues.java`, `TriggerOrder.java`, `YesOrNo.java` |
| `GameHost.java` | 4,013 | 1,106 | `BoardSender.java`, `CardNamesKept.java`, `DamageWatch.java`, `GameEnd.java`, `LabHands.java`, `MovesWatch.java`, `QuestionFacts.java`, `SeenCards.java` |
| `ActionReports.java` | 3,458 | 1,140 | `ReportReader.java`, `ReportWords.java`, `TargetWatch.java`, `TurnReports.java`, `WhoChooses.java` |
| `MatchCostDecision.java` | 2,569 | 1,172 | `CardCosts.java`, `CostTotals.java`, `CounterCosts.java`, `TapCosts.java` |
| `ViewerSnapshot.java` | 1,746 | 784 | `CardFacts.java`, `CardNames.java`, `CombatFacts.java`, `StackEntries.java` |
| `PlayLog.java` | 1,566 | 844 | `CastLines.java`, `CombatLines.java`, `MoveLines.java` |
| `PlainWords.java` | 1,269 | 788 | `CostSentences.java`, `EngineWords.java` |
| `CombatChoices.java` | 1,092 | 316 | `Attacks.java`, `DamageSplits.java` |

## What proves it

- One folder or one part a commit, with no other change in it, so each can be undone.
- After each folder and each split file: all the worker's own tests against the real engine, the same 577 as before.
- At the end: the same games played on the old and the new code, with what each player is sent compared; whole games in the
  browser; and GitHub's full run, the Mechanics Lab in it.

## Measured, 2026-12-28

- **The code itself:** of 18,466 statements, 19 read differently, each because the code now names itself by its new address. The
  only new code is one line for each question that hands it to its file, and the parts' own first lines.
- **What each player is sent:** the Lab's 105 scenarios played on the old and the new code with the same luck, 1,177 recordings
  compared line by line, hidden cards included. 1,162 are the same in every line (150,070 boards). 10 differ only in which of two
  messages sent at the same moment came first, or in a clock time. The last 5 differ from run to run on the old code too: the
  engine's own order for a room's two doors and for two creatures that hit together, and the games where the test's own dice take
  the place of the fixed luck.
- **The tests:** the same 577 after every folder and every split file; every GitHub check green, browser games and Lab included.
