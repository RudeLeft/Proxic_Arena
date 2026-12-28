# 0306 — The game screen's files in folders, and the largest ones split

**Status:** Approved, being built. Approved by the owner 2026-12-27, by prompt ("Approve the layout", Canvas 100; Decision 182). Phase 15, area 6.

**Rules:** Presentation only -- where the game screen's code lives; no Magic rule changes. Every look, word, click and movement
stays as it is.

Paths are under `frontend/src/battlefield/`. `catalog/` stays as it is. A test goes with what it tests.

## 1. The folders

| Folder | What it holds | Files |
|---|---|---|
| `board/` | the table itself: where each thing sits, and what the server sent turned into it | `biggerText.ts`, `Board.tsx`, `cardClicks.ts`, `carry.ts`, `catchUp.ts`, `companion.ts`, `copies.ts`, `FanCards.tsx`, `fromSnapshot.ts`, `interaction.ts`, `knownTop.tsx`, `layout.ts`, `NextLabel.tsx`, `pileFan.ts`, `piles.ts`, `poolHeld.ts`, `replay.tsx`, `reports.ts`, `sameProps.ts`, `stackRead.ts`, `stackRoll.ts`, `tabOrder.ts`, `thisTurn.tsx`, `uiScale.ts`, `zoneTray.ts` |
| `card/` | what is drawn on one card, and its close-up | `abilities.ts`, `artFailures.ts`, `CardBadges.tsx`, `closeUpLines.ts`, `CloseUpSections.tsx`, `DayMedallion.tsx`, `ManaCost.tsx`, `manaPictures.ts`, `RoomDoors.tsx`, `RulesWords.tsx`, `SizeFigure.tsx`, `SpellMarks.tsx` |
| `sigils/` | the sigils and what each one means | `ControlNote.tsx`, `marks.tsx`, `sigilEmblems.tsx`, `SigilParts.tsx`, `sigils.tsx`, `SigilTile.tsx`, `stateCards.ts`, `states.ts` |
| `plate/` | a player's plate and the act button | `actFit.ts`, `actPictures.tsx`, `cornerButtons.ts`, `plate.ts`, `PlateFace.tsx`, `plateMarks.tsx`, `PlateRows.tsx`, `playerMarks.tsx`, `PopOut.tsx`, `stops.ts`, `testPlate.tsx` |
| `casting/` | casting, paying, choosing targets, attackers and blockers | `AbilityPaying.tsx`, `AimPointer.tsx`, `Arrows.tsx`, `cardPlans.ts`, `CastingCard.tsx`, `choosing.ts`, `CombatAim.tsx`, `combatPlan.ts`, `dealing.ts`, `discard.ts`, `fireArrow.ts`, `leaving.ts`, `manaBalls.tsx`, `payPicks.ts`, `PaySign.tsx`, `PickGem.tsx`, `pointing.ts`, `stepAside.ts`, `TargetPointer.tsx`, `theirCast.ts`, `theirRing.ts` |
| `motion/` | everything that moves | `alive.ts`, `Breath.tsx`, `breathMotion.ts`, `effects.ts`, `fights.ts`, `flights.tsx`, `gameEnd.ts`, `goneAfter.ts`, `graves.ts`, `lifeTicks.ts`, `markMotion.ts`, `motion.ts`, `reducedMotion.ts`, `sizeTicks.ts`, `survive.ts`, `turnStart.tsx`, `umbra.ts` |
| `windows/` | the windows a game opens | `AwayWindow.tsx`, `CardTrays.tsx`, `chatPlace.ts`, `CloseMark.tsx`, `DealWindow.tsx`, `DiceWindows.tsx`, `Die3D.tsx`, `focusHold.ts`, `GameChat.tsx`, `GameWindow.tsx`, `keys.ts`, `LibraryTop.tsx`, `LoadingRing.tsx`, `noLabel.ts`, `opening.ts`, `OpeningHand.tsx`, `pause.tsx`, `questionState.ts`, `QuestionWindows.tsx`, `reportLight.ts`, `restart.ts`, `RevealTray.tsx`, `StickerWindows.tsx`, `Titled.tsx`, `triggers.ts`, `TriggerWindows.tsx`, `windowParts.tsx` |
| `look/` | colours, sizes and layers | `colours.ts`, `iconPaths.ts`, `layers.ts`, `lookTokens.ts`, `lookValues.ts` |
| `dev/` | the test boards players never see | `benchBudgets.ts`, `benchScenes.ts`, `DevBenchPage.tsx`, `DevBoardPage.tsx`, `fixture.ts`, `scenarios.ts` |
| (loose) | the way in | `GameScreen.tsx` |

## 2. The splits

| File | Parts |
|---|---|
| `Board.tsx` | the table; one card; the hand; piles; tabs and marks; and each kind of movement: opening hand, drawing, the stack, piles, cards leaving, fights |
| `GameScreen.tsx` | the screen; clicks on the board; which window opens; the turn bar; the plates; the side column; the close-up; the pile viewer; the menu |
| `game.css`, `battlefield.css` | the styles, beside the folder they style, in the order they load today |
| `layout.ts` | sizes; rows; the hand; the stack; the plates |
| `QuestionWindows.tsx` | one file for each kind of question |
| `fromSnapshot.ts` | players; cards; the stack; combat |
| `effects.ts` | lines; hits; shields |
| `CastingCard.tsx` | the card; its choices; its payment |

Smaller files that do several jobs follow the same rule. The movement code comes last.

## What proves it

- The source checks and the tests that read every game file read the folders too (`gameFiles`, in `ci/game-scope.mjs` and
  `frontend/src/testing/gameFiles.ts`): done first, before any file moves, and proven with faults planted in a folder.
- One folder or one file a commit, with no other change in it, so each can be undone.
- After each: types, ESLint, Prettier, the source checks and the whole page suite, with the same tests as before.
- After each split: whole games in the browser. At the end: pictures and movements before and after, and what a game loads.
