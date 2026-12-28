# 0306 — The game screen's files in folders, and the largest ones split

**Status:** Built, released in 1.143.0 (2026-12-27). Approved by the owner 2026-12-27, by prompt ("Approve the layout", Canvas 100; Decision 182). Phase 15, area 6.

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

| Part of the screen | Its new files |
|---|---|
| The table (`Board.tsx`, `layout.ts`, `fromSnapshot.ts`) | `boardData.ts`, `boardTypes.ts`, `cardActs.ts`, `connectGame.ts`, `fanViews.tsx`, `fans.css`, `gameMoments.ts`, `geometry.ts`, `handCard.tsx`, `handCards.ts`, `landRow.ts`, `layoutTypes.ts`, `lines.ts`, `membership.ts`, `pickCard.ts`, `pileNumbers.css`, `pileWords.ts`, `readingOf.ts`, `screen.css`, `sides.ts`, `sizes.ts`, `stack.css`, `stackGroups.ts`, `stackViews.tsx`, `table.css`, `tableCard.tsx`, `tableCards.ts`, `tableItems.tsx`, `tableOverlay.tsx`, `tabs.tsx` |
| One card | `CardFace.tsx`, `ReadingCard.tsx`, `Shields.tsx`, `cardFace.css`, `closeUp.css`, `counterWords.ts`, `marks.css`, `roomDoors.css`, `tabs.css` |
| Casting (`CastingCard.tsx`, the lines) | `CastingFlight.tsx`, `PayPips.tsx`, `TablePointer.tsx`, `aims.css`, `castAside.ts`, `castFaces.tsx`, `castOnItsWay.ts`, `castingCard.css`, `castingTimes.ts`, `choosing.css`, `combatWords.ts`, `costPips.tsx`, `lineViews.tsx`, `lines.css`, `options.css`, `seeThrough.ts`, `stackBeam.ts`, `targetPointer.css` |
| Movement (`Board.tsx`, `effects.ts`): one file for each kind | `GhostCard.tsx`, `arcs.ts`, `boardTimes.ts`, `changes.css`, `drawn.ts`, `effectViews.tsx`, `flyers.css`, `ghosts.tsx`, `hitFrames.ts`, `hits.css`, `idle.ts`, `journeys.css`, `leavingCards.css`, `marksDrawn.tsx`, `playAlive.ts`, `playDamage.ts`, `playDeaths.ts`, `playFans.ts`, `playFights.ts`, `playGoneMarks.ts`, `playHands.ts`, `playLandings.ts`, `playLeaving.ts`, `playLife.ts`, `playMoves.ts`, `playOpening.ts`, `playPiles.ts`, `playResolved.ts`, `playShuffles.ts`, `playSizes.ts`, `playStack.ts`, `playSurvive.ts`, `playTabs.ts`, `playTicks.ts`, `poison.tsx`, `restartSweep.ts`, `shields.css`, `stackPlaces.ts`, `stackRest.ts`, `tableUpdate.ts`, `tokensMade.ts` |
| Plates, turn bar and column (`GameScreen.tsx`) | `Rail.tsx`, `SeatBlock.tsx`, `TurnBar.tsx`, `gameMenu.css`, `plateEnd.tsx`, `plateIcons.tsx`, `plateMoves.css`, `playerMarks.css`, `quietActs.tsx`, `rail.css`, `seats.ts`, `steadyAct.ts`, `thisTurn.css`, `turnBar.css` |
| Windows (`GameScreen.tsx`, `QuestionWindows.tsx`) | `ActionPopup.tsx`, `ChoiceWindow.tsx`, `GameMenu.tsx`, `Inspect.tsx`, `LookingWindow.tsx`, `NameWindow.tsx`, `NumberWindow.tsx`, `ResultBanner.tsx`, `Spectating.tsx`, `TableQuestionWindow.tsx`, `ZoneViewer.tsx`, `chat.css`, `dice.css`, `modes.css`, `opening.css`, `openingWindow.tsx`, `pause.css`, `playersWords.ts`, `questionParts.tsx`, `questionWindow.tsx`, `questionWords.ts`, `questions.css`, `replay.css`, `reportColumn.css`, `reports.css`, `restart.css`, `result.css`, `spectating.css`, `stickers.css`, `window.css` |
| The keyboard ring | `focus.css` |

`game.css` and `battlefield.css` are now lists: each part stands in the folder it styles, in the order it loads.
`Board.tsx` went from 11,900 lines to about 3,500 and `GameScreen.tsx` from 7,800 to about 3,200.

Smaller files that do several jobs follow the same rule. The movement code comes last.

## What proves it

- The source checks and the tests that read every game file read the folders too (`gameFiles`, in `ci/game-scope.mjs` and
  `frontend/src/testing/gameFiles.ts`): done first, before any file moves, and proven with faults planted in a folder.
- One folder or one file a commit, with no other change in it, so each can be undone.
- After each: types, ESLint, Prettier, the source checks and the whole page suite, with the same tests as before.
- After each split: whole games in the browser. At the end: pictures and movements before and after, and what a game loads.

## Measured, 2026-12-27

- **Pictures:** 20 test boards the same to the pixel. The catalogue of game pieces (93 screens, file names hidden) differs only
  by the few stray pixels that two runs of the old version differ by.
- **Styles:** the built style sheets are byte for byte the same.
- **Movement:** the timed moments (F-0090-A) measured on both versions, one after the other: the usual frame 16.7 ms in both, and
  every moment within its budget.
- **What a game loads:** the same styles; 29 code files for 25, 458 KB compressed for 447 KB (2.5% more).
