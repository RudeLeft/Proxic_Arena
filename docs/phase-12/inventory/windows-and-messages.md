# Phase 12 inventory: windows and messages

*A snapshot of 2026-12-09 (1.91.1); only a few rows were marked later (spec 0251's search box, for one), so most of it is the game screen as it was then. Today's rules are `../PHASE_12_APPROVED_STANDARDS.md` Standards 3 and 4; how each finding ended is `../register/FINDINGS_CLOSURE.md`. (2026-12-22, a documentation check.)*

Gate 2, read-only. Written 2026-12-09 from branch `p12` (equal to main, 1.91.1). Nothing in the game was changed to make this.

This lists everything on the game screen that tells or asks the player something, every question the game can ask and what draws it, the game's own words, and what was found against the master prompt's sections 5, 6, 7 and 8A. It records; it does not propose designs.

## How to read the labels

- **RUN**: a script or search run in this session produced it.
- **SOURCE**: read in the code.
- **THINK**: an inference, not checked.

Nothing here was seen on screen. No server was started and no screenshot was taken, so every claim about what a player sees is SOURCE at best.

Files are cited by name and by component or function name, never by line.

## Counts

| What | Count | Label |
|---|---|---|
| Components | 80 | SOURCE |
| Question kinds the game asks | 88 | RUN (read from `forge-worker/src/test/resources/forge-questions.tsv`) |
| Question kinds with only the general window | 53 | SOURCE |
| Text rows | 1413 (874 page, 529 worker fragments, 10 server) | RUN, plus rows added by hand (SOURCE) |
| Findings | 27 (4 high, 11 medium, 12 low) | see each |
| Things to keep | 16 | SOURCE |

## Earlier work reused

Three files in the main checkout's local notes, `Window wording list 2026-11-19.md`, `... - second sweep.md` and `... - third pass.md`, list the game's wording line by line with rewrites. Most of those rewrites shipped as spec 0113 (the code cites its item numbers, for example W1-024). They were read and reused for: the list of places where the engine's text passes through (finding F-WIN-03), the whole-sentence templates of the worker (reports, play log, cost prompts), and the window-to-file map. The current code was checked against them by search; where the code has moved on, this file follows the code.

## 1. Component inventory

Each row is SOURCE. 'Shared frame' means the `Bubble` or `Tray` in `GameWindow.tsx`.

| Id | Name | Family | Where in the code | What triggers it | Who sees it | Blocking | Dismissed by | Covers | Anatomy | Introduced by |
|---|---|---|---|---|---|---|---|---|---|---|
| W-001 | Bubble frame (quick question beside the card asking) | frame | frontend/src/battlefield/GameWindow.tsx: Bubble, bubbleSpot, anchorByCard | Any quick question; wraps W-005, W-006 (few short choices), W-008, W-009, W-010, W-011, W-020 to W-025 | actor | Yes for the actor (the game waits); the board stays clickable; never modal | An answer; Esc or the act button backs out where the rules allow; clicking away answers nothing | Beside the card asking: left of the stack card, right or left of a battlefield card, above a hand card; about a third of the play area wide; never over the stack | Shared frame. Pointer at the card; optional lead; head = small picture + gold 'from' line (card name) + title; body; refusal and 'Playing for X' lines (W-003); footer = Peek + 'or hold Space' on the left, buttons on the right (gs-win-btn; main answer gold gs-win-btn-main, quiet gs-win-btn-quiet). No player medallion. | Phase 9 W-00 (owner 2026-10-30); spec 0057 item 6 (placing) |
| W-002 | Tray frame (big question, many cards, from the bottom of the table) | frame | frontend/src/battlefield/GameWindow.tsx: Tray | Questions with many cards or long choices; wraps W-006 (tray form), W-007, W-012 to W-019 | actor | Yes for the actor; not modal | An answer (Done, a card, Pass) | Bottom of the play area, centred at 45% of its width, at most 82% wide (88% for another player's hand); over the hand; lifts above the corner buttons when it would reach under them | Shared frame. Gold 'from' line + title + optional prompt; body; refusal and acting-for lines; footer = Peek hint + buttons. No picture slot, no medallion. | Phase 9 W-00; Amendment 22 (lift); spec 0104 (wide) |
| W-003 | Refusal line and 'Playing for X' line inside a window | error surface | frontend/src/battlefield/GameWindow.tsx: WindowFacts, WindowFactLines | The game refused the last answer (game.notice), or the answer is for another seat (Mindslaver) | actor | No | Goes with the next answer | Inside the open window, above its buttons | Two paragraphs: gs-win-acting, and gs-win-notice with role=alert. Drawn by Bubble, Tray; AwayWindow draws its own copy. | Phase 9 Amendment 22 (W-23); spec 0102 |
| W-004 | Peek controls (hold to see the table) | frame | frontend/src/battlefield/GameWindow.tsx: PeekButton, PeekHint, PeekFoot, usePeek | Any open window | whoever has the window | No | Release the button or Space | Fades every open window at once | Button 'Peek' + words 'or hold Space'. PeekHint is reused by Bubble, Tray and (through PeekFoot) the report, close-ups, zone viewer and status list; AwayWindow, PauseWindow and OpeningHand hand-copy the 'or hold Space' span. | Phase 9 Amendment 18 |
| W-005 | Table question window (the answer is a click on the board) | question window | frontend/src/battlefield/QuestionWindows.tsx: TableQuestionWindow, DoneButton, ChosenLine, PassButton, payTitle, payLine, targetsTitle | A question whose options are on the board and at most three are listed: targets, paying mana, sacrifices, cost picks | actor | Yes | Click a highlighted card or player; Done with N targets; a decline button ('Don't deal 1 damage'); Cancel is the act button and Esc | Bubble (W-001) | Bubble. From = card name, else 'Your answer'. Title from GameScreen heading (the action, 'Pay {cost}', 'Choose a target'...). Body: the card's sentence made plain (hidden in the short form beside your own spell), 'Next, you'll pay its cost' line, 'Chosen so far: ...', what to click, up to three listed buttons (gs-option). | Phase 9 W-01; spec 0055 (say what it does); spec 0109 item 5 (short form); Amendment 17 (Done) |
| W-006 | Choice window (general window for anything not on the board) | question window | frontend/src/battlefield/QuestionWindows.tsx: ChoiceWindow, OptionButton, PickedTile, fitsBubble | Every question with no window of its own (see question kinds) | actor | Yes | Click a choice; Pass or No where allowed | Bubble for up to six short choices; otherwise Tray | Bubble or Tray. From = card name, else 'Choose' (bubble) or 'N choices' (tray). Choices as buttons, chips (short labels), mana symbols (colours) or card tiles; search box above twelve choices; hint line; 'Or click a highlighted card or player on the table.' | Phase 9 W-02 |
| W-007 | List tray ('List choices') | question window | frontend/src/battlefield/QuestionWindows.tsx: ListTray, listGroups; frontend/src/battlefield/GameScreen.tsx: GameMenu (the 'List choices (N)' button) | The player presses 'List choices (N)' in the corner menu | actor | No (optional view of the current question) | Hide the list; an answer | Tray | Tray. From = 'N choices'; title 'Everything you can do' on your move, else the question's title; choices grouped by card; buttons: Done, Pass or 'Cancel {name}', 'Hide the list'. | Phase 9 W-03; Amendment 17 |
| W-008 | Number window (dial) | question window | frontend/src/battlefield/QuestionWindows.tsx: NumberWindow, dialWords | announceRequirements, chooseNumber, chooseNumberForKeywordCost when the worker sends a number layout | actor | Yes | The gold button ('Cast X with X = 3', 'Kick it twice', 'Choose 3') | Bubble | Bubble. From = card name, else 'Your spell'. Dial with 'One less' / 'One more', 'Least: N', 'More than you can pay now', cost line, one gold button (gs-dial-go). | Phase 9 W-11 (Amendment 14) |
| W-009 | Name a card window | question window | frontend/src/battlefield/QuestionWindows.tsx: NameWindow | chooseCardName with a name layout | actor | Yes | Pick a matching name or click a card on the table | Bubble | Bubble. From = card name, else 'Your spell'. Search box 'Type any card's name', results list, 'Searching…', 'No card has that name.', refusal line gs-name-refused. | Phase 9 W-12 (Amendment 16) |
| W-010 | Yes/no window | question window | frontend/src/battlefield/TriggerWindows.tsx: ConfirmWindow; frontend/src/battlefield/triggers.ts: yesNo, confirmTitle, copiesOnStack | confirmTrigger, confirmAction, confirmPayment, confirmReplacementEffect, confirmStaticApplication, confirmBidAction when the options are a yes and a no | actor | Yes | Yes / No; Pay / Skip; the cost's own action / Cancel; 'Yes to all N', 'Just this one', 'Skip all N' | Bubble | Bubble. From = card name, 'Name: N copies on the stack', else 'Confirm'. Title made from the worker's Yes label ('Use Boggart Shenanigans?') or the prompt. Body: 'At {targets}', prompt or effect line. Three button sets depending on the kind. | Phase 9 group 1 (W-04, W-05); spec 0043 (Pay/Skip); spec 0057 item 3 (cost action/Cancel); Amendment 20 |
| W-011 | Trigger copy target window | question window | frontend/src/battlefield/TriggerWindows.tsx: CopyTargetWindow | chooseTargetsFor for one of several copies of the same trigger | actor | Yes | Click a target on the board or a listed one; 'Same target for all N' tick | Bubble | Bubble. From = 'Name: trigger two of seven'. Title = the action or 'Choose a target'. Checkbox gs-win-check. | Phase 9 W-06 (owner 2026-10-30) |
| W-012 | Trigger order tray | question window | frontend/src/battlefield/TriggerWindows.tsx: OrderTray | orderSimultaneousAbilities | actor | Yes | Done (pre-numbered order) or click in your own order; Start over | Tray | Tray. From = 'Three triggers at once'. Title 'Which resolves first?'. Tiles numbered; buttons Start over, Done. | Phase 9 group 1 |
| W-013 | Order cards tray | question window | frontend/src/battlefield/CardTrays.tsx: OrderCardsTray; frontend/src/battlefield/cardPlans.ts: orderSteps, placeWords | orderMoveToZoneList with cards shown; the 'which goes on top' half of a scry | actor | Yes | Done; Any order; Shuffle instead | Tray | Tray. From = 'Name: only you can see these'. Titles 'Put them back in order', 'Put them on the bottom', 'Choose the order they go to your graveyard', 'Put them in order'. | Phase 9 W-07 |
| W-014 | Scry / surveil rows tray | question window | frontend/src/battlefield/CardTrays.tsx: RowsTray; frontend/src/battlefield/cardPlans.ts: rowSteps | arrangeForScry, arrangeForSurveil, willPutCardOnTop with cards shown | actor | Yes | Done | Tray | Tray. Title 'Scry N' / 'Surveil N'. Two rows 'Top of library' and 'Bottom of library' (or graveyard); 'Sooner' chip buttons. | Phase 9 W-08 |
| W-015 | Hidden zone tray (search a library, look at a hand) | question window | frontend/src/battlefield/CardTrays.tsx: HiddenZoneTray | A choice from a hidden zone (arrange.zone): library search, a card from another player's hand | actor | Yes | Click a card; Done; 'Find nothing' or the game's own decline word | Tray (wide for a hand) | Tray. Titles 'Search your library', 'Look at Bob's hand', 'Choose a card from their hand', 'Choose from these'. Filter chips (All, Spells, Lands) and no search box (spec 0251): the cards scroll; dimmed cards say why ('can't be chosen'). | Phase 9 W-09; spec 0104 |
| W-016 | Split tray (split into two piles) | question window | frontend/src/battlefield/CardTrays.tsx: SplitTray | A pile split (arrange.split), for example the opponent's half of Fact or Fiction | actor | Yes | Done | Tray | Tray. Title 'Split these into two piles'. From = 'Name, Bob's spell'. 'Pile 1' / 'Pile 2'. | Phase 9 W-10 |
| W-017 | Piles tray (choose a pile) | question window | frontend/src/battlefield/CardTrays.tsx: PilesTray | chooseCardsPile with piles | actor | Yes | Take this pile | Tray | Tray. Title 'Choose a pile'. One 'Take this pile' button per pile. | Phase 9 W-10 |
| W-018 | Combat damage tray | question window | frontend/src/battlefield/CardTrays.tsx: DamageTray | assignCombatDamage with a damage layout (several blockers, trample) | actor | Yes | Done | Tray | Tray. Title 'Assign combat damage'. From = 'Name: N damage'. Steppers 'One less' / 'One more'; pre-filled split with an 'Already filled in: ...' line. | Phase 9 item 5; spec 0107 |
| W-019 | Divide tray (split damage or counters among targets) | question window | frontend/src/battlefield/CardTrays.tsx: DivideTray | divideAsYouChoose from its first share | actor | Yes | Done | Tray | Tray. Title 'Split N {what}'. From = card name, else 'Your spell'. Steppers; 'needs N ✓'. | Phase 9 W-11 |
| W-020 | Dice window | question window | frontend/src/battlefield/DiceWindows.tsx: DiceWindow, diceWords | chooseDiceToReroll, chooseRollToModify, chooseRollToSwap, chooseRollSwapValue, chooseRollToIgnore with a dice layout | actor | Yes | Reroll / Keep them; Change it; Exchange it / Don't swap; click a die | Bubble | Bubble with drawn dice. Titles 'Reroll which dice?', 'Change a roll by one?', 'Ignore which roll?'... | Phase 9 W-17 (Amendment 19) |
| W-021 | Sector window | question window | frontend/src/battlefield/DiceWindows.tsx: SectorWindow, PlaceChoices | chooseSector | actor | Yes | Click a sector | Bubble | Bubble. From = card name, else 'Space sculptor'. Title 'Put X in a sector' / 'Choose a sector'. | Phase 9 W-17 |
| W-022 | Sprocket window | question window | frontend/src/battlefield/DiceWindows.tsx: SprocketWindow | chooseSprocket | actor | Yes | Click a sprocket | Bubble | Bubble. From = card name, else 'Assemble a Contraption'. Title 'Put X on a sprocket'. | Phase 9 W-17 |
| W-023 | Crank window | question window | frontend/src/battlefield/DiceWindows.tsx: CrankWindow | chooseContraptionsToCrank | actor | Yes | Crank / Don't crank | Bubble | Bubble. From = 'Sprocket N cranks'. Title 'Crank X?' / 'Crank which Contraptions?'. | Phase 9 W-17 |
| W-024 | Dungeon window | question window | frontend/src/battlefield/DiceWindows.tsx: DungeonWindow, dungeonWords | chooseSingleCardFace with dungeons | actor | Yes | Click a dungeon | Bubble | Bubble. Title 'Venture into which dungeon?'. Each dungeon with its rooms. | Phase 9 Amendment 20 |
| W-025 | Modes window (several modes) | question window | frontend/src/battlefield/DiceWindows.tsx: ModesWindow, modesTitle | chooseModeForAbility with more than one mode to pick, or a budget (paw prints) | actor | Yes | Done / 'Pick one more' | Bubble | Bubble. Title 'Choose two' / 'Choose up to three' / 'Choose modes: N of M paw prints used'. Tick rows (gs-mode), 'Chosen: a · b'. | Phase 9 Amendment 21 |
| W-026 | Opening hand window (play or draw, keep or mulligan, put back, start in play) | question window | frontend/src/battlefield/OpeningHand.tsx: OpeningHand; frontend/src/battlefield/opening.ts | chooseStartingPlayer, mulliganKeepHand, tuckCardsViaMulligan, chooseSaToActivateFromOpeningHand | actor (each player their own) | Yes | Its own buttons ('Keep these seven', 'Draw seven again and put one back', 'Play first'...) | Top of the play area, full width of the table | Own frame (gs-opening, role=dialog). Own button class (gs-opening-button, gs-opening-quiet). Hand-copied Peek hint. Not a Bubble or Tray. | Phase 9 W-15; spec 0089 |
| W-027 | 'Sacrificed before you' lead-in | question window | frontend/src/battlefield/QuestionWindows.tsx: EarlierLines, earlierWords | An 'each player sacrifices' question after another player already chose | actor | No | With the window | Top of the question bubble | Report style inside a question: medallion, 'WHO · CARD', sentence, pictures. | Spec 0112 |
| W-028 | Old question bar | question window | frontend/src/battlefield/GameScreen.tsx: QuestionBar | Naming a card without a name layout; cards being looked at with no tray; your move with a prompt or refusal; (hidden words for a screen reader on a plain move) | actor | Yes | A listed choice; Pass | Centre of the play area (left 42%, top 50%) | Own frame (gs-question): title, prompt, refusal, hint, list (gs-options), own Pass button (gs-pass). No from line, no picture, no Peek. Shows the raw hint, including 'Cancel (or Esc) backs out'. | Phase 6/7 text panel, kept where Phase 9 did not replace it |
| W-029 | Card name search (old form) | question window | frontend/src/matchText.tsx: NameSearch | chooseCardName shown in the old question bar | actor | Yes | Pick a result | Inside W-028 | Label 'Card name', placeholder 'Start typing a card's name', result count lines. | Phase 6 (P6-AG) |
| W-030 | Act button: your move (pass) | act button | frontend/src/battlefield/GameScreen.tsx: Rail, passEmblem; frontend/src/battlefield/stops.ts: passWords | You have priority with nothing else asked | actor | Yes (the game waits for you) | Click (passes); or play something | Right column, between the two player plates | Round emblem + word + sub-line. Word says what the pass does: 'To blocks', 'To damage', 'To Main 2', 'End turn', 'Over to Bob', 'To attacks'. Extra button 'Let it all resolve' when the stack holds more than one. | Phase 7 (§7.53); spec 0043 |
| W-031 | Act button: response countdown | act button | frontend/src/battlefield/GameScreen.tsx: Rail, resolveWords | Your own spell or trigger is on the stack and you hold priority | actor | No: it passes for you after five seconds unless paused | Click to resolve now; the small circle pauses; 'Paused / Resolve when you're ready' | Right column; a ring also runs round the stack's top card | Emblem with a draining ring; 'Resolves in N'; sub 'Your X. Click to resolve it now.' | Spec 0005, 0028, 0035 (5 s); Amendment 13 item 1 (pause) |
| W-032 | Act button: combat (attackers and blockers) | act button | frontend/src/battlefield/GameScreen.tsx: Rail, combatWords, markedWords, ATTACK_ALL_WORDS; frontend/src/battlefield/combatPlan.ts | declareAttackers, declareBlockers | actor | Yes | 'Attack with two' / 'No attacks' / 'Block with one' / 'No blocks'; 'Attack with everything' | Right column; a red refusal line sits left of it (gs-combat-notice) | Sword or shield emblem; word + sub ('Select creatures, then click what they attack'); the question's heading is screen-reader only. | Owner 2026-10-22; Amendment 12; spec 0042 |
| W-033 | Act button: cancel | act button | frontend/src/battlefield/GameScreen.tsx: Rail; frontend/src/matchText.tsx: cancelWords | A question whose 'no' backs out (targets, payment, which ability, cost picks) | actor | No | Click or Esc | Right column | 'Cancel Lightning Bolt' + 'It goes back to your hand. Nothing is spent. (Esc)'. | Owner 2026-10-22 ('cancel all, by name'); spec 0113 |
| W-034 | Act button: discard to hand size | act button | frontend/src/battlefield/GameScreen.tsx: DiscardAct; frontend/src/battlefield/discard.ts: discardWords | chooseCardsToDiscardToMaximumHandSize | actor | Yes | Pick cards in the hand, then the button ('Discard two cards') | Right column + the hand | Word + sub ('Click two cards to pick them', 'One picked. Click one more.'). | Spec 0061 item 3 |
| W-035 | Waiting state ('Bob's move') | waiting | frontend/src/battlefield/GameScreen.tsx: Rail; frontend/src/battlefield/stops.ts: waitingLine, movesLine, doingLine, stepLine, whatTheyDo, RESTING_WORDS; server/src/main/kotlin/net/barnflix/proxic/match/AskingWords.kt: doingWord | Another player is being asked, or the game is resolving | opponent of the actor; spectators | No | Ends when the game moves on | Right column (same place as the act button) | Hourglass emblem + name line ('Bob's move') + what they are doing ('Choosing blockers', 'May respond to your Shock', 'Making a choice for their Fact or Fiction', 'Choosing what to sacrifice · you choose next', 'Resolving. Nobody can respond.'). | Phase 9 W-25; Amendment 21; specs 0104, 0112 |
| W-036 | Passing state ('Passing. Nothing to play') | waiting | frontend/src/battlefield/GameScreen.tsx: Rail; forge-worker/src/main/java/net/barnflix/proxic/worker/game/PriorityStops.java: nothingToPlay | The page passes for you because nothing can be played | actor | No | Automatic | Right column | 'Passing' + 'Nothing to play: two lands; no land in hand'. | Spec 0061 item 2; spec 0097 item 2 |
| W-037 | 'Your answer' state | waiting | frontend/src/battlefield/GameScreen.tsx: Rail | A question window is open | actor | No | Ends with the answer | Right column | 'Your answer' + 'Your choice is above the board'. | Phase 9 |
| W-038 | 'One moment' state | waiting | frontend/src/battlefield/GameScreen.tsx: useSteadyAct; frontend/src/battlefield/stops.ts: waitingLine | The game is putting triggers on the stack, or between questions | both | No | Automatic | Right column | 'One moment' + 'Putting triggers on the stack'. | Spec 0058 item 5 |
| W-039 | Catching up button | waiting | frontend/src/battlefield/GameScreen.tsx: CatchUpAct; frontend/src/battlefield/catchUp.ts | The page replays moves missed while away or behind | the player catching up | No | Click to skip | Right column | 'Catching up…' + 'Tap to skip', progress bar. | Phase 11 D6 (spec 0119) |
| W-040 | Pause states on the act button | connection | frontend/src/battlefield/pause.tsx: PauseAct | A player's connection dropped (hard pause), or they are back | both | Yes while paused (the game is held) | Automatic when everyone is back | Right column | 'Reconnecting…', 'The game is paused', 'Bob is back / The game goes on', 'Catching up · paused', 'Connection dropped'. | Spec 0120 |
| W-041 | Game over on the act button | game over | frontend/src/battlefield/GameScreen.tsx: Rail | The game ended and the result window was put aside | both | No | Leave button | Right column | Leave button ('Back to the room') with the result as sub-line; 'Show the result'. | Phase 9 W-24 |
| W-042 | Turn header (step ladder) | turn header | frontend/src/battlefield/GameScreen.tsx: StepLadderView; frontend/src/battlefield/turnStart.tsx: Rolling | Always | both | No | n/a | Right column, between the plates | 'Turn N', 'Your turn' / 'Bob's turn', the steps of the turn, 'N watching: names', a 'The game was restarted' mark, 'Before the game'. | Phase 7; spec 0067 (watching); spec 0097/0102 (restart) |
| W-043 | Player plate | player state | frontend/src/battlefield/GameScreen.tsx: SeatBlockView, plateFacts, libraryWords; frontend/src/battlefield/pause.tsx: droppedWord | Always | both | No | n/a | Right column, top (opponent) and bottom (you) | Picture, name, life, pile counts (hand, library, graveyard, exile), 'Target' tag when chosen, 'Away · N min' pill when dropped, library warning words. | Phase 7; spec 0120 (pill) |
| W-044 | Control chain (another player controls this one) | player state | frontend/src/battlefield/GameScreen.tsx: ControlChain | Mindslaver-style control | both | No | Ends with the control | Round the controlled player's plate | Gold chain and the card that did it; no words on screen. | Spec 0102 item 2 |
| W-045 | Curse tabs on the plate | player state | frontend/src/battlefield/GameScreen.tsx: CurseTabs, CurseTab | A curse or aura attached to a player | both | No | n/a | On the player plate | Small card tabs; the card's name as tooltip. | Spec not named in code |
| W-046 | Status tray and status list | player state | frontend/src/battlefield/StatusTray.tsx: StatusTrayView, StatusList, CommandThing; frontend/src/battlefield/playerMarks.tsx: CountBadge, EmblemTile, DungeonMap, FaceMarks | A player has counters, floating mana, emblems, a dungeon, the monarch, the initiative, the city's blessing, the Ring | both | No | 'Close' on the list; click away | Beside each player plate; the list opens as a dialog | Chips with rising +N / -N; list dialog with sections 'Mana', 'Counters', 'Held', 'Command zone', Close (gs-win-btn-quiet) in a PeekFoot. | Specs 0076, 0086 |
| W-047 | 'This turn' counts | tooltip | frontend/src/battlefield/thisTurn.tsx: ThisTurnCounts | Pointing at the counts on a plate | both | No | Pointer leaves | Tooltip by the plate | Rows 'Spells cast', 'Life gained', 'A permanent of yours left the table'. | Spec not named in code |
| W-048 | Player marks: poison, prevention, day and night | player state | frontend/src/battlefield/PoisonBadge.tsx; frontend/src/battlefield/PreventBadge.tsx; frontend/src/battlefield/DayMedallion.tsx | The matching state exists | both | No | n/a | On or by the plate | Badges with tooltips ('Prevent the next 3 damage to Bob this turn'). | Specs 0077, 0101 |
| W-049 | Turn sweep | event | frontend/src/battlefield/turnStart.tsx: TurnSweep | The turn becomes yours | the player whose turn begins | No | Automatic | A band sweeping down the play area | No words (aria-hidden). | Phase 10 |
| W-050 | Report window ('who did what') | report | frontend/src/battlefield/RevealTray.tsx: RevealTray, ReportBody, ReportRow, reportWho, GameMedallion, wentWords; frontend/src/battlefield/reports.ts; forge-worker/src/main/java/net/barnflix/proxic/worker/game/ActionReports.java; forge-worker/src/main/java/net/barnflix/proxic/worker/game/ReportBook.java; forge-worker/src/main/java/net/barnflix/proxic/worker/game/Causes.java | A reveal, or one of 28 report kinds (search, dig, scry, mill, counter, bounce, fizzle, extra turn, skip, hand exile...) | the other player or players; almost never the one who did it (a fizzle goes to both) | No (the game goes on), but it stays until closed | Close; older reports fold into at most three rows | Bottom of the play area above the hand (same place as a tray); at the top while a question tray holds the bottom | Own frame (gs-reveal, role=region). Player medallion (replay button on the newest), line 'Bob, with Mind Rot' (or 'Game · card' for the game's own), one sentence as the title, optional why line, cards as pictures each with where it went ('→ hand'), coin and colour pictures; footer PeekFoot + '. Press R to replay' + Close (pa-button pa-button-quiet). | Spec 0045; Amendment 12; specs 0074, 0075, 0079, 0088, 0103, 0109 item 13, 0124 |
| W-051 | 'While you were away' window | report | frontend/src/battlefield/MissedWindow.tsx: MissedWindow, missedWords | You come back after missing moves | the returning player | No | Close | Bottom of the play area (report place) | Report frame (gs-reveal gs-missed) with a clock medallion; 'You missed N moves. Your table is up to date.'; numbered play-log lines; Close (pa-button). | Phase 11 (spec 0119) |
| W-052 | Away window (end the game?) | connection | frontend/src/battlefield/AwayWindow.tsx: AwayWindow; frontend/src/match.ts: awayEndText | The other player has been gone for the set minutes | the waiting player | No | Keep waiting / End the game. You win. | Top right, pointing at the absent player's plate | Hand-built from Bubble classes (gs-win gs-bubble gs-away-win, role=alertdialog): face, 'Bob · away', title, prompt, own refusal line, hand-copied Peek hint. | Spec 0127/0128 |
| W-053 | Pause window (connection dropped) | connection | frontend/src/battlefield/pause.tsx: PauseWindow | Another player's connection dropped and the game is paused | the waiting player | No (the pause itself blocks) | OK | Top right, pointing at the plate | Hand-built from Bubble classes: face, 'Bob · connection', 'Bob's connection dropped', one line, button 'OK'. | Spec 0120 |
| W-054 | Result window (game over) | game over | frontend/src/battlefield/GameScreen.tsx: ResultBanner; frontend/src/battlefield/stops.ts: gameOverWords; frontend/src/matchText.tsx: resultText, winWords; frontend/src/battlefield/gameEnd.ts | The game ends | both | Yes (the game is over) | 'Back to the room' / 'Back to the lobby'; 'Look at the board' puts it aside | Over the whole play area | Own frame (gs-over, role=dialog): big word ('You won'), why · turn, buttons pa-button-brass and pa-button-quiet. | Phase 9 W-24; specs 0045, 0056, 0067 |
| W-055 | Spectator result window | game over | frontend/src/battlefield/GameScreen.tsx: SpectatorOver | A watched game ends | spectator | Yes | Back to the lobby / Spectate another game | Over the play area | Own frame, pa-button classes. | Spec 0067 |
| W-056 | Table notices (top of the table) | notice | frontend/src/NoticeStack.tsx: NoticeStack, NoticeCard; frontend/src/battlefield/GameScreen.tsx: tableNotices; frontend/src/notices.ts | Connection trouble ('Reconnecting to the game…', 'You're no longer connected to the game') and page notices (room and lobby news) | the player | No | Close on each card; some time out | Top of the table | Site notice card (pa-note): title, line, close. Not a game window frame. No card-action notices are sent here any more. | Phase 6; spec 0124 removed the last grey 'GAME' notice |
| W-057 | Loading ring | waiting | frontend/src/battlefield/LoadingRing.tsx: LoadingRing | The game is being set up | both | Yes (nothing to do yet) | Automatic | Centre of the screen | 'Setting up the table…', 'Shuffling up and dealing…', 'Finding the game…' (spectator). | Phase 11 |
| W-058 | Ability menu (card action popup) | card action | frontend/src/battlefield/GameScreen.tsx: ActionPopup; frontend/src/battlefield/abilities.ts: abilityParts; forge-worker/src/main/java/net/barnflix/proxic/worker/game/MatchController.java: usesFor, missingPlays; forge-worker/src/main/java/net/barnflix/proxic/worker/game/WhyNot.java | Click a card that has more than one thing to do, or one that cannot be used now | actor | No | Pick a row; Close; click away | Beside the clicked card | Own frame (gs-popup, role=dialog): small picture, name, type line, 'Not now.' + reason, action rows (title, cost, line), greyed rows with 'Not enough mana right now', footer links 'Look closer' and 'Close' (gs-link). | Phase 7; spec 0057 |
| W-059 | 'Nothing to do' note | notice | frontend/src/battlefield/GameScreen.tsx: NothingNote | Click a card with nothing to do | actor | No | Fades by itself | Above the clicked card | A small word note: 'Nothing to do with this card right now'. | Phase 7 |
| W-060 | Card close-up | close-up | frontend/src/battlefield/GameScreen.tsx: Inspect, InspectFacts, InspectChips; frontend/src/closeUp.tsx: SharpCard | Right-click or 'Look closer' on a card | whoever opens it | No | Close; Esc; click away | Centre of the screen | Own frame (gs-inspect, role=dialog): big card, facts ('Paired with', 'Exiled by', 'You may play it from exile'), chips ('New this turn: can't attack yet', 'Sector 2'), mutate list, PeekFoot + Close (pa-button). | Phase 7; spec 0076 |
| W-061 | Stack close-up | close-up | frontend/src/battlefield/GameScreen.tsx: StackInspect | Open a spell or ability on the stack | whoever opens it | No | Close | Centre of the screen | Own frame: rows 'Does', 'Modes', 'Not chosen:', 'Cast', 'Why', 'Whose', 'Order' ('Resolves next'), 'Copies'; Close (pa-button). | Phase 9 |
| W-062 | Zone viewer (graveyard, exile, hand piles) | zone | frontend/src/battlefield/GameScreen.tsx: ZoneViewer; frontend/src/battlefield/zoneTray.ts: zoneNotes | Click a pile | whoever opens it | No | Click away; Esc | Tray-like panel (gs-ztray) | Own frame: 'Seven cards, newest first', notes under cards ('You may play it', 'Exiled by X'), 'Nothing here.', PeekFoot. | Phase 7; spec 0087 |
| W-063 | Card state word tags (Target, Blocking, Attacking, Tapped) | card state | frontend/src/battlefield/Board.tsx: tableCard (bf-state) | A grouped card is targeted, blocking, attacking or tapped | both | No | Ends with the state | Centre of the card | A small capital-letter word tag on the card. | Spec 0037 (blocking); spec 0113 item 10 (capitals) |
| W-064 | Attachment and held-card name tabs | card state | frontend/src/battlefield/Board.tsx: SlotView (bf-tag, bf-tag-held), HeldPicture | An aura or equipment is attached; a card holds another in exile | both | No | n/a | Tabs above the card | The attached card's name on a tab; 'Holding X in exile' as its label. | Phase 7; spec 0087 |
| W-065 | Stack caption and stack tags | stack | frontend/src/battlefield/Board.tsx: stackCaption, SpellMark, CopyMark; frontend/src/battlefield/SpellMarks.tsx: XMedallion, ModeLines; frontend/src/battlefield/triggers.ts: stackWords | Something is on the stack | both | No | n/a | Under and beside the stack's cards (right of the play area) | Caption 'Next: your Shock. Three on the stack.'; order number, caster's face, ×N; 'X is 3'; mode lines; 'split second', 'can't be countered' marks; 'Paused' under a resting spell. | Owner 2026-10-22; Amendment 13 item 12 |
| W-066 | 'Still to pay' pill | cost | frontend/src/battlefield/Board.tsx: OwePill; frontend/src/battlefield/manaBalls.tsx: pipWords | A spell or ability is being paid for | actor (and opponent for a visible cast) | No | Paid or cancelled | On the stack card or the card being cast | Mana symbols lighting as paid; label 'Still to pay: ...'. | Spec 0057, 0062 |
| W-067 | 'Change split' button on the board | card action | frontend/src/battlefield/Board.tsx: Board | Your blocked attacker could split its damage | actor | No | Click opens W-018 | By the attacker | A small button 'Change split'. | Spec 0107 |
| W-068 | Card being cast | event | frontend/src/battlefield/CastingCard.tsx: CastingCard, CastingFlight | A spell is cast | both (a face-down back for a hidden cast) | No | Lands on the stack | Right of the play area, beside the stack | The card itself, large, with its cost pips; words only as labels for a screen reader. | Spec 0042; spec 0097 item 8 (caption removed) |
| W-069 | Dice toss overlay | event | frontend/src/battlefield/DiceWindows.tsx: RollsOverlay; frontend/src/battlefield/Die3D.tsx | A card rolls dice | both | No | Automatic | Over the stack's spot | Drawn dice; words for a screen reader only. | Phase 9 W-17 |
| W-070 | Fight marks and rising numbers | event | frontend/src/battlefield/Board.tsx: FightMarkDrawn, StrikeView, FizzleView, ReturnMarkView; frontend/src/battlefield/fights.ts: captionOf; frontend/src/battlefield/effects.ts | Damage, life change, counters, fizzles, destroy-prevention | both | No | Automatic | On the cards and plates | Numbers (+3, −2), icons and shields; the fight caption is screen-reader only since spec 0107. | Phase 10; spec 0107 |
| W-071 | Card badges and marks | card state | frontend/src/battlefield/CardBadges.tsx: CardBadgesView; frontend/src/battlefield/marks.tsx: cardMarks, MarkIcon; frontend/src/battlefield/SizeFigure.tsx; forge-worker/src/main/java/net/barnflix/proxic/worker/game/Marks.java | A card has counters, keywords, shields, a changed size | both | No | n/a | On the card | Icons with tooltips ('Phased out: treated as though it doesn't exist until its controller's next turn', 'Lost all its abilities', 'Can't be blocked'). | Spec 0076 |
| W-072 | Playable-from-zone fans, library top, known top cards | zone | frontend/src/battlefield/FanCards.tsx; frontend/src/battlefield/LibraryTop.tsx; frontend/src/battlefield/knownTop.tsx | A card may be played from a pile; the top of a library is revealed or known | the player who may see it | No | n/a | By the piles | Cards with labels ('you may play it from there', 'your next draw'). | Spec 0087 |
| W-073 | Pay and pick corner signs | card state | frontend/src/battlefield/PaySign.tsx: PaySign; frontend/src/battlefield/payPicks.ts: payWords; forge-worker/src/main/java/net/barnflix/proxic/worker/game/CostPicks.java | A card is picked to pay a cost or for an effect | actor | No | Click again to take it back | Corner of the picked card | Ribbon word: TAP, UNTAP, SACRIFICE, EXILE, TO HAND, TO LIBRARY, TO GRAVEYARD, REVEAL, BEHOLD, DISCARD, UNATTACH, GIVE, PAY. | Specs 0070, 0071 |
| W-074 | Hand card notes | card state | frontend/src/battlefield/Board.tsx: handCard, theirHandCard; frontend/src/battlefield/Sight.tsx | A card in a hand has been seen or revealed | both | No | n/a | On the hand card | An eye mark; labels 'Bob has seen it', 'revealed to you'. | Spec 0070 |
| W-075 | Arrows and aim pointer | event | frontend/src/battlefield/Arrows.tsx; frontend/src/battlefield/AimPointer.tsx | Targets, attacks, blocks; aiming selected attackers | both | No | n/a | Over the board | No words. | Spec 0069 |
| W-076 | Game chat | chat | frontend/src/battlefield/GameChat.tsx: GameChat, ChatWindow | Always available | both | No | Close; dock; float; own window | Docked on the edge, floating, or in its own browser window | Tabs 'Chat' and 'Play log'; pop-out blocked alert. | Phase 7; spec 0158 |
| W-077 | Play log | log | frontend/src/battlefield/GameChat.tsx: PlayLogView; forge-worker/src/main/java/net/barnflix/proxic/worker/game/PlayLog.java | Every public event | both (a line may be marked '(only you were told)') | No | n/a | Inside the chat window | Turn groups ('Turn 3, Bob (your turn)'), step labels, lines; filter 'Everything' / 'Spells and combat'; 'Jump to latest'; 'Nothing has happened yet.' Line kinds: turn, step, land, spell, ability, trigger, combat, damage, death, move, life, token, reveal, other. | Phase 9 |
| W-078 | Game menu | menu | frontend/src/battlefield/GameScreen.tsx: GameMenu; frontend/src/match.ts: concessionText | Click the gear | the player | No | Click away | Bottom-left corner dock | Menu (role=menu): 'Bigger text', 'Join voice', 'Concede' (confirm 'Yes, concede' / 'Keep playing'), 'Abandon match' (confirm), 'List choices (N)', failure lines, bug report button. | Phase 7; specs 0155, 0156 |
| W-079 | Spectating chip and switch sides | spectating | frontend/src/battlefield/GameScreen.tsx: SpectatingChip, SwitchSides | Watching a game | spectator | No | Stop | Top of the screen | 'Spectating', 'Stop'; 'From this side', 'Switch sides'. | Spec 0067 |
| W-080 | Replay of a report | event | frontend/src/battlefield/replay.tsx: ReplayLayer | Press R or the medallion on the newest report | the reader | No | Automatic | Over the board | No words; replays the move. | Spec 0103 item 3 |

## 2. Question kinds

The list of kinds is RUN: read from the Phase 8 record (`forge-questions.tsv`, kept honest by `ForgeQuestionRecordTest`). What draws each kind is SOURCE: `GameScreen.tsx` `questionWindow`, `cardPlans.ts` `trayOf`, `triggers.ts` `yesNo`.

The order the page tries: name window, list tray, discard (act button), opening hand, dice, sector, sprocket, modes, dungeon, crank, the card trays, the number dial, yes/no, trigger copy target, trigger order, the old bar, then the general Table or Choice window.

A kind the page has never heard of gets the title 'Your move' and the hint 'Choose one of these.' in the general Choice window. No kind in the record falls to that today (the test `everyQuestion.test.ts` enforces it).

| Kind | Engine entries | Title | Drawn by | Answered by | General window only | Notes |
|---|---|---|---|---|---|---|
| CostBehold | 2 | Choose what to behold | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| CostBlight | 1 | Blight | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| CostCollectEvidence | 1 | Collect evidence | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| CostDiscard | 1 | Choose what to discard | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| CostEnlist | 1 | Choose what to enlist | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| CostExile | 1 | Choose what to exile | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| CostExileFromStack | 1 | Choose a spell to exile | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| CostExiledMoveToGrave | 1 | Choose from exile | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| CostForage | 1 | Forage | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| CostGainLife | 1 | Choose an opponent | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| CostPutCardToLib | 1 | Choose what to put on top | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| CostPutCounter | 1 | Choose where the counter goes | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| CostRemoveAnyCounter | 1 | Choose where to remove a counter | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| CostRemoveCounter | 1 | Choose where to take a counter from | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| CostReturn | 1 | Choose what to return to hand | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| CostReveal | 1 | Choose what to reveal | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| CostSacrifice | 1 | Choose what to sacrifice | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| CostTapType | 1 | Choose what to tap | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| CostUntapType | 1 | Choose what to untap | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| announceRequirements | 1 | Choose how much | W-008 with a number layout; else W-006 (general window) | window | no |  |
| applyManaToCost | 1 | Pay the mana | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| arrangeForScry | 1 | Scry | W-014 (rows) or W-013 (order to the top) | window | no |  |
| arrangeForSurveil | 1 | Surveil | W-014 or W-013 | window | no |  |
| assignCombatDamage | 1 | Assign combat damage | W-018 with a damage layout; else W-005 or W-006 (general window) one point at a time | window | no |  |
| chooseBinary | 1 | Call it | W-006 (general window) | window | yes | No window of its own. |
| chooseBlockTarget | 1 | Choose what to block | Answered by the page from the click on what to block; otherwise W-005 or W-006 (general window) | board | yes | No window of its own. |
| chooseCardName | 2 | Name a card | W-009 with a name layout; else W-028 old bar + W-029 | window | yes | Without a name layout it falls to the old question bar. |
| chooseCardsForConvokeOrImprovise | 1 | Tap to help pay | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| chooseCardsForCost | 2 | Choose what to pay with | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| chooseCardsForSplice | 1 | Splice a card onto it? | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| chooseCardsPile | 1 | Choose a pile | W-017 with piles; else W-006 (general window) | window | no |  |
| chooseCardsToDiscardToMaximumHandSize | 1 | Discard a card | W-034 act button + the hand | board (hand) + act button | no |  |
| chooseCardsToDiscardUnlessType | 1 | Choose a card to discard | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| chooseCardsToRevealFromHand | 1 | Reveal from your hand | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| chooseColor | 2 | Choose a color | W-006 (general window) | window | yes | No window of its own. |
| chooseColors | 1 | Choose a color | W-006 (general window) | window | yes | No window of its own. |
| chooseContraptionsToCrank | 1 | Crank Contraptions | W-023 | window | no |  |
| chooseCounterType | 1 | Choose a kind of counter | W-006 (general window) | window | yes | No window of its own. |
| chooseDefender | 1 | Choose what to attack | Answered by the page from the click on what to attack; otherwise W-005 or W-006 (general window) | board | yes | No window of its own. |
| chooseDiceToReroll | 1 | Reroll dice | W-020 with a dice layout; else W-006 (general window) | window | no |  |
| chooseEntitiesForEffect | 6 | Choose from these | W-015 for a hidden zone; W-016 for a split; W-028 old bar when cards are only shown with no tray; else W-005 or W-006 (general window) | window or board | yes | The widest kind: six Forge entries route here. |
| chooseFlipResult | 1 | Choose how the coin lands | W-006 (general window) | window | yes | No window of its own. |
| chooseKeywordForPump | 1 | Choose what it gains | W-006 (general window) | window | yes | No window of its own. |
| chooseManaAbility | 1 | Choose which mana to make | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| chooseModeForAbility | 1 | Choose a mode | W-025 when several modes or a budget; one mode: W-006 (general window) | window | no | 'Choose one' is the general window. |
| chooseNumber | 3 | Choose a number | W-008; else W-006 (general window) | window | no |  |
| chooseNumberForKeywordCost | 1 | Pay it extra times? | W-008; a yes/no when the most is one | window | no |  |
| chooseOptionalCosts | 1 | Pay an optional cost? | W-006 (general window) | window | yes | No window of its own. |
| choosePermanentsToDestroy | 1 | Choose what to destroy | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| choosePermanentsToSacrifice | 1 | Choose what to sacrifice | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| chooseProtectionType | 1 | Choose protection | W-006 (general window) | window | yes | No window of its own. |
| chooseRollSwapValue | 1 | Power or toughness | W-020; else W-006 (general window) | window | no |  |
| chooseRollToIgnore | 1 | Ignore a roll | W-020; else W-006 (general window) | window | no |  |
| chooseRollToModify | 1 | Change a roll | W-020; else W-006 (general window) | window | no |  |
| chooseRollToSwap | 1 | Exchange a roll | W-020; else W-006 (general window) | window | no |  |
| chooseSaToActivateFromOpeningHand | 1 | Begin with it on the battlefield | W-026 | window | no |  |
| chooseSector | 1 | Choose a sector | W-021 | window | no |  |
| chooseSingleCardFace | 1 | Choose one | W-024 for dungeons; else W-006 (general window) | window | yes | Only the dungeon case has its own window. |
| chooseSingleCardState | 1 | Choose a door | W-006 (general window) | window | yes | No window of its own. |
| chooseSingleEntityForEffect | 5 | Choose one | W-015 for a hidden zone; else W-005 or W-006 (general window) | window or board | yes | Also asks votes and the assist player. |
| chooseSingleReplacementEffect | 1 | Choose which effect applies | W-006 (general window) | window | yes | No window of its own. |
| chooseSingleSpellForEffect | 1 | Choose one | W-006 (general window) | window | yes | No window of its own. |
| chooseSomeType | 2 | Choose a type | W-006 (general window) | window | yes | No window of its own. |
| chooseSpellAbilitiesForEffect | 1 | Choose what it does | W-006 (general window) | window | yes | No window of its own. |
| chooseSpellAbilityToPlay | 1 | Your move | W-030 act button, the board, W-058 ability menu; W-007 on request | board + act button | no | Your move. Not a window. |
| chooseSprocket | 1 | Choose a sprocket | W-022 | window | no |  |
| chooseStartingPlayer | 1 | Play or draw | W-026 opening hand window | window | no |  |
| chooseTarget | 1 | Choose a new target | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| chooseTargetsFor | 2 | Choose a target | W-005 (board); W-011 for trigger copies; W-006 when targets are not on the board (a spell on the stack) | board (window says what to click) | no |  |
| confirmAction | 1 | Confirm | W-010 when the options are a yes and a no; else W-006 (general window) | window | no | Forge's own message is the prompt. |
| confirmBidAction | 1 | Bid life | W-010 | window | no |  |
| confirmPayment | 11 | Confirm | W-010 (Pay / Skip, or the cost's action / Cancel) | window | no | Also asked for 11 cost kinds. |
| confirmReplacementEffect | 1 | Confirm | W-010 | window | no |  |
| confirmStaticApplication | 1 | Confirm | W-010 | window | no |  |
| confirmTrigger | 1 | Confirm | W-010 | window | no | Batch answers 'Yes to all N'. |
| declareAttackers | 1 | Declare attackers | W-032 act button + board | board + act button | no | The worker's prompt is shown only in W-007. |
| declareBlockers | 1 | Declare blockers | W-032 act button + board | board + act button | no |  |
| divideAsYouChoose | 1 | Split it | W-019 from the first share; a share asked again part way: W-005 or W-006 (general window) | window | no |  |
| divideShield | 1 | Divide the shield | W-006 (general window) | window | yes | No window of its own. |
| enlistAttackers | 1 | Enlist attackers | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| exertAttackers | 1 | Exert attackers | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| getAbilityToPlay | 1 | Choose which ability | W-005 or W-006 (general window), with corner signs on picked cards (W-073) | board when the choices are cards on the table or in hand; listed buttons otherwise | yes | No window of its own. |
| mulliganKeepHand | 1 | Keep or mulligan | W-026 | window | no |  |
| orderMoveToZoneList | 1 | Put them in order | W-013 when the cards are shown; else W-006 (general window) | window | no |  |
| orderSimultaneousAbilities | 1 | Choose what resolves first | W-012 | window | no |  |
| specifyManaCombo | 1 | Choose the mana's colors | W-006 (general window) | window | yes | No window of its own. |
| tuckCardsViaMulligan | 1 | Put a card back | W-026 | window (click cards in it) | no |  |
| willPutCardOnTop | 1 | Top or bottom | W-014 with the card shown; else W-006 (general window) (Top / Bottom) | window | no |  |

Titles in the page's list that no question uses any more: CostExert, CostUnattach (RUN: compared `headingFor` with the record).

The engine also has 19 entries the worker answers itself (ENGINE), 18 it can never reach (UNREACHABLE, including the sticker questions Phase 12 will add), 5 that route to another entry and 4 that only tell (reveals and told values, shown in the report window W-050). RUN, from the same record.

## 3. Text inventory

Rows from the page are whole strings or templates; `${...}` is a value filled in at run time. Rows from the worker are **fragments**: the Java joins them with names and counts, so one sentence is several rows. The whole worker sentences are in the 2026-11-19 wording list, Part 2.

Card rules text and card names are not listed: they are the card's words.

### Text rows by group

| Group | Rows |
|---|---|
| event report | 126 |
| cost payment | 100 |
| question title | 76 |
| log | 73 |
| player status | 52 |
| ordering | 49 |
| waiting | 47 |
| game over | 41 |
| error (why not) | 41 |
| generic choice | 40 |
| dice | 38 |
| distribution | 36 |
| error | 36 |
| opening hand | 35 |
| pass button | 34 |
| reveal | 34 |
| label | 33 |
| board label (mostly for a screen reader) | 32 |
| ability menu | 32 |
| question hint | 31 |
| close-up | 30 |
| chat | 28 |
| target choice | 28 |
| optional yes/no | 27 |
| connection | 26 |
| combat | 26 |
| sector, sprocket and crank | 22 |
| card mark tooltip | 21 |
| engine text rewrite | 20 |
| name a card | 19 |
| zone | 18 |
| number choice | 18 |
| pile choice | 16 |
| turn header | 14 |
| player plate | 14 |
| menu | 14 |
| mode choice | 12 |
| discard | 10 |
| combat caption (screen reader only) | 10 |
| two-way choice | 9 |
| search | 8 |
| cancel | 8 |
| board label | 6 |
| stack | 5 |
| card state tag | 4 |
| spectating | 4 |
| dungeon choice | 3 |
| peek | 3 |
| decline button | 2 |
| acting for another player | 1 |
| notice | 1 |

### `frontend/src/CardZoom.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0825 | `Previous card` | CardZoom | close-up | W-060 |
| T-0826 | `Next card` | CardZoom | close-up | W-060 |
| T-0827 | `Turn over` | CardZoom | close-up | W-060 |

### `frontend/src/GamePage.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0828 | `Your match` | GamePage | waiting | W-057 |
| T-0829 | `Starting the game.` | GamePage | waiting | W-057 |

### `frontend/src/NoticeStack.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0823 | `Close: ${notice.title}` | NoticeCard | notice | W-056 |

### `frontend/src/WatchPage.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0830 | `Spectating a game` | WatchPage | waiting | W-057 |

### `frontend/src/battlefield/AwayWindow.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0001 | `${name} has been gone ${countWords(minutes, "minute")}` | AwayWindow | connection | W-052 |
| T-0002 | `Ending the game counts as ${name} conceding: you win.` | AwayWindow | connection | W-052 |
| T-0003 | `The game hasn't started, so ending it now means nobody wins.` | AwayWindow | connection | W-052 |
| T-0004 | `End the game. You win.` | AwayWindow | connection | W-052 |
| T-0005 | `End the game` | AwayWindow | connection | W-052 |
| T-0006 | `or hold Space` | AwayWindow | connection | W-052 |
| T-0007 | `Keep waiting` | AwayWindow | connection | W-052 |
| T-0861 | `{name} · away` | AwayWindow | connection | W-052 |

### `frontend/src/battlefield/Board.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0008 | `Next: ${whose} ${what}` | stackCaption | stack | W-065 |
| T-0009 | `Next: ${what}` | stackCaption | stack | W-065 |
| T-0010 | `, ${numberWord(stack.length - shown)} not shown` | stackCaption | stack | W-065 |
| T-0011 | `${next}. ${capitalNumber(total)} on the stack${hidden}.` | stackCaption | stack | W-065 |
| T-0012 | `${orList(makes.map((m) => symbolWords(pictureSymbol(m))))} mana` | makesWords | board label (mostly for a screen reader) | board |
| T-0013 | `Makes ${makesWords(lead.makes)}` | tableCard | board label (mostly for a screen reader) | board |
| T-0014 | `your opponent's` | tableCard | board label (mostly for a screen reader) | board |
| T-0015 | `Holding ${held.name} in exile` | tableCard | board label (mostly for a screen reader) | board |
| T-0016 | `Holding a face-down card in exile` | tableCard | board label (mostly for a screen reader) | board |
| T-0017 | `${k.opponentName} has seen it` | handCard | board label (mostly for a screen reader) | board |
| T-0018 | `${shown.name}, in ${opponentName}'s hand, ${shown.seen ? "revealed to you" : "shown to you"}` | theirHandCard | board label (mostly for a screen reader) | board |
| T-0019 | `Card ${numberWord(k.nth + 1)} of ${numberWord(k.of)} in ${opponentName}'s hand` | theirHandCard | board label (mostly for a screen reader) | board |
| T-0020 | `Still to pay: ${owingWords(pips) \|\| "nothing"}` | OwePill | cost payment | W-066 |
| T-0021 | `your opponent` | Board | board label (mostly for a screen reader) | board |
| T-0022 | `picked to discard` | Board | board label (mostly for a screen reader) | board |
| T-0023 | `can be chosen` | Board | board label (mostly for a screen reader) | board |
| T-0024 | `not enough mana right now` | Board | board label (mostly for a screen reader) | board |
| T-0025 | `chosen as a target` | Board | board label (mostly for a screen reader) | board |
| T-0026 | `pointed at` | Board | board label (mostly for a screen reader) | board |
| T-0027 | `a permanent` | Board | board label (mostly for a screen reader) | board |
| T-0028 | `Face-down card` | Board | board label (mostly for a screen reader) | board |
| T-0029 | `${numberWord(count)} of them` | Board | board label (mostly for a screen reader) | board |
| T-0030 | `attacking ${aimWords(aim)}` | Board | board label (mostly for a screen reader) | board |
| T-0031 | `blocking ${byId.get(slot.faces ?? lead.blocks ?? "")?.name ?? "an attacker"}` | Board | board label (mostly for a screen reader) | board |
| T-0032 | `paired with ${lead.pairedName ?? "another creature"}` | Board | board label (mostly for a screen reader) | board |
| T-0033 | `makes ${makesWords(lead.makes)}` | Board | board label (mostly for a screen reader) | board |
| T-0034 | `with ${attached.map((card) => card.name).join(" and ")}` | Board | board label (mostly for a screen reader) | board |
| T-0035 | `your opponent's` | Board | board label (mostly for a screen reader) | board |
| T-0036 | `first strike` | Board | board label (mostly for a screen reader) | board |
| T-0037 | `double strike` | Board | board label (mostly for a screen reader) | board |
| T-0038 | `Game status` | Board | board label (mostly for a screen reader) | board |
| T-0039 | `Change split: how this attacker's damage is shared out` | Board | distribution | W-067 |
| T-0040 | `split second` | Board | board label (mostly for a screen reader) | board |
| T-0041 | `can't be countered` | Board | board label (mostly for a screen reader) | board |
| T-0042 | `${ordinalWord(i + 1)} to resolve` | Board | stack | W-065 |
| T-0043 | `Still to pay: ${manaWords(stackOwing.map((m) =>` | Board | cost payment | W-066 |
| T-0044 | `).join("")) \|\| "nothing"}` | Board | board label (mostly for a screen reader) | board |
| T-0045 | `Face down` | CardFaceView | board label (mostly for a screen reader) | board |
| T-0046 | `Target` | tableCard | card state tag | W-063 |
| T-0047 | `Blocking` | tableCard | card state tag | W-063 |
| T-0048 | `Attacking` | tableCard | card state tag | W-063 |
| T-0049 | `Tapped` | tableCard | card state tag | W-063 |
| T-0050 | `Still to pay` | OwePill | cost payment | W-066 |
| T-0051 | `0 ? 1 : 0, up` | Board | board label (mostly for a screen reader) | board |
| T-0052 | `Change split` | Board | distribution | W-067 |
| T-0053 | `Paused` | Board | board label (mostly for a screen reader) | board |
| T-0054 | `Still to pay` | Board | cost payment | W-066 |

### `frontend/src/battlefield/CardBadges.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0055 | `Prepared: ${card.prepared.name}` | CardBadgesView | card mark tooltip | W-071 |
| T-0056 | `A copy` | CardBadgesView | card mark tooltip | W-071 |
| T-0057 | `Phased out: treated as though it doesn't exist until its controller's next turn` | CardBadgesView | card mark tooltip | W-071 |
| T-0058 | `${(card.shields ?? 0) > 1 ? capital(someWords(card.shields ?? 0, "regeneration shield")) : "Regeneration shield"}: the next time it would be destroyed, it taps instead` | CardBadgesView | card mark tooltip | W-071 |
| T-0059 | `Prevent the next ${card.preventNext} damage to it this turn` | CardBadgesView | card mark tooltip | W-071 |

### `frontend/src/battlefield/CardTrays.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0060 | `Put them back in order` | OrderCardsTray | ordering | W-013 |
| T-0061 | `Put them on the bottom` | OrderCardsTray | ordering | W-013 |
| T-0062 | `Choose the order they go to your graveyard` | OrderCardsTray | ordering | W-013 |
| T-0063 | `Put them in order` | OrderCardsTray | ordering | W-013 |
| T-0064 | `Click them in the order you'll draw them: 1 is the top card. Click a numbered card to take it back.` | OrderCardsTray | ordering | W-013 |
| T-0065 | `Click them in order: 1 goes to the very bottom. Or click Any order. Click a numbered card to take it back.` | OrderCardsTray | ordering | W-013 |
| T-0066 | `Click them in order: 1 ends up nearest the top. Or click Any order. Click a numbered card to take it back.` | OrderCardsTray | ordering | W-013 |
| T-0067 | `Click them in the order they go: 1 goes first. Click a numbered card to take it back.` | OrderCardsTray | ordering | W-013 |
| T-0068 | `Only you can see these` | OrderCardsTray | ordering | W-013 |
| T-0069 | `${card.name}${at >= 0 ?` | OrderCardsTray | ordering | W-013 |
| T-0070 | `Bottom of library` | RowsTray | ordering | W-014 |
| T-0071 | `${surveil ? "Surveil" : "Scry"} ${count}` | RowsTray | ordering | W-014 |
| T-0072 | `Only you can see these` | RowsTray | ordering | W-014 |
| T-0073 | `Click a card to move it to the other row.${top.length > 1 ? " In the top row, card 1 is drawn first. Click Sooner to move a card up." : ""}` | RowsTray | ordering | W-014 |
| T-0074 | `Top of library` | RowsTray | ordering | W-014 |
| T-0075 | `${byId(id).name}, on top${top.length > 1 ?` | RowsTray | ordering | W-014 |
| T-0076 | `${byId(id).name}, ${surveil ? "to the graveyard" : "to the bottom"}` | RowsTray | ordering | W-014 |
| T-0077 | `${name}${copies > 1 ?` | tileLabel | label | W-013 to W-019 |
| T-0078 | `Look at ${ownerName}’s hand` | HiddenZoneTray | search | W-015 |
| T-0079 | `Choose a card from their hand` | HiddenZoneTray | search | W-015 |
| T-0080 | `Choose from these` | HiddenZoneTray | search | W-015 |
| T-0081 | `Search your library` | HiddenZoneTray | search | W-015 |
| T-0082 | `Find nothing` | HiddenZoneTray | search | W-015 |
| T-0083 | `Only you can see these` | HiddenZoneTray | search | W-015 |
| T-0084 | `Search ${offered.length} cards…` (gone: spec 0251) | HiddenZoneTray | search | W-015 |
| T-0085 | `Search the cards` (gone: spec 0251) | HiddenZoneTray | search | W-015 |
| T-0086 | `The spell` | SplitTray | pile choice | W-016 |
| T-0087 | `${byId(id).name}, in ${label.toLowerCase()}` | SplitTray | pile choice | W-016 |
| T-0088 | `Split these into two piles` | SplitTray | pile choice | W-016 |
| T-0089 | `${name}, ${caster}'s spell` | SplitTray | pile choice | W-016 |
| T-0090 | `Click a card to move it to the other pile. ${caster ?? "The caster"} takes one pile; the other goes to their graveyard.` | SplitTray | pile choice | W-016 |
| T-0091 | `Pile 1` | SplitTray | pile choice | W-016 |
| T-0092 | `Pile 2` | SplitTray | pile choice | W-016 |
| T-0093 | `Choose a pile` | PilesTray | pile choice | W-017 |
| T-0094 | `You put that pile into your hand; the other goes to your graveyard.` | PilesTray | pile choice | W-017 |
| T-0095 | `Pile ${i + 1}` | PilesTray | pile choice | W-017 |
| T-0096 | `, ${numberWord(hidden)} face down` | PilesTray | pile choice | W-017 |
| T-0097 | `One less` | DamageTray | distribution | W-018 |
| T-0098 | `One more` | DamageTray | distribution | W-018 |
| T-0099 | `Your attacker` | DamageTray | distribution | W-018 |
| T-0100 | `Assign combat damage` | DamageTray | distribution | W-018 |
| T-0101 | `Already filled in: the planeswalker's loyalty, the rest to the player (trample). Use + and − to change it.` | DamageTray | distribution | W-018 |
| T-0102 | `Already filled in: enough to destroy each blocker, then the planeswalker's loyalty, the rest to the player (trample). Use + and − to change it.` | DamageTray | distribution | W-018 |
| T-0103 | `Already filled in: enough to destroy each blocker, the rest to the player (trample). Use + and − to change it.` | DamageTray | distribution | W-018 |
| T-0104 | `Already filled in: enough to destroy each blocker in order, the rest to the last one. Use + and − to change it.` | DamageTray | distribution | W-018 |
| T-0105 | `Defending player` | DamageTray | distribution | W-018 |
| T-0106 | `any of it` | DamageTray | distribution | W-018 |
| T-0107 | `after each blocker has enough to die` | DamageTray | distribution | W-018 |
| T-0108 | `Your spell` | DivideTray | distribution | W-019 |
| T-0109 | `Split ${split.total}${what ?` | DivideTray | distribution | W-019 |
| T-0110 | `Each target gets at least one. Use + and − to change it.` | DivideTray | distribution | W-019 |
| T-0111 | `A target` | DivideTray | distribution | W-019 |
| T-0112 | `needs ${t.lethal}${dies ? " ✓" : ""}` | DivideTray | distribution | W-019 |
| T-0113 | `One less` | DivideTray | distribution | W-019 |
| T-0114 | `One more` | DivideTray | distribution | W-019 |
| T-0115 | `Shuffle instead` | OrderCardsTray | ordering | W-013 |
| T-0116 | `Any order` | OrderCardsTray | ordering | W-013 |
| T-0117 | `Done` | OrderCardsTray | ordering | W-013 |
| T-0118 | `Done` | RowsTray | ordering | W-014 |
| T-0119 | `Done` | SplitTray | pile choice | W-016 |
| T-0120 | `Take this pile` | PilesTray | pile choice | W-017 |
| T-0121 | `Done` | DamageTray | distribution | W-018 |
| T-0122 | `Done` | DivideTray | distribution | W-019 |

### `frontend/src/battlefield/CastingCard.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0123 | `Face-down spell` | Face | label | W-068 |
| T-0124 | `${hiddenBy} is casting a spell` | CastingCard | label | W-068 |
| T-0125 | `Being cast: ${card.name}` | CastingCard | label | W-068 |
| T-0126 | `Paying its cost` | CastingCard | label | W-068 |
| T-0127 | `Its cost` | CastingCard | label | W-068 |

### `frontend/src/battlefield/DiceWindows.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0128 | `Call it` | BINARY_TITLES | two-way choice | W-006 |
| T-0129 | `Tap or untap` | BINARY_TITLES | two-way choice | W-006 |
| T-0130 | `Play or draw` | BINARY_TITLES | two-way choice | W-006 |
| T-0131 | `Odd or even` | BINARY_TITLES | two-way choice | W-006 |
| T-0132 | `Untap it?` | BINARY_TITLES | two-way choice | W-006 |
| T-0133 | `Left or right` | BINARY_TITLES | two-way choice | W-006 |
| T-0134 | `Add or remove` | BINARY_TITLES | two-way choice | W-006 |
| T-0135 | `Raise or lower the roll` | BINARY_TITLES | two-way choice | W-006 |
| T-0136 | `Choose one` | binaryTitle | two-way choice | W-006 |
| T-0137 | `${rolls.slice(0, -1).join(", ")} and ${rolls[rolls.length - 1]}` | rollWords | dice | W-020 |
| T-0138 | `Reroll the ${r}${price ?` | diceWords | dice | W-020 |
| T-0139 | `Reroll which dice?` | diceWords | dice | W-020 |
| T-0140 | `${by} lets you reroll${price ?` | diceWords | dice | W-020 |
| T-0141 | `Keep the ${r}` | diceWords | dice | W-020 |
| T-0142 | `Keep them` | diceWords | dice | W-020 |
| T-0143 | `Reroll${price ?` | diceWords | dice | W-020 |
| T-0144 | `Change the ${r} by one?` | diceWords | dice | W-020 |
| T-0145 | `Change a roll by one?` | diceWords | dice | W-020 |
| T-0146 | `Change it` | diceWords | dice | W-020 |
| T-0147 | `Exchange a roll with a creature's power or toughness?` | diceWords | dice | W-020 |
| T-0148 | `Don't swap` | diceWords | dice | W-020 |
| T-0149 | `Exchange it` | diceWords | dice | W-020 |
| T-0150 | `Exchange the ${r} with power or toughness?` | diceWords | dice | W-020 |
| T-0151 | `Ignore which roll?` | diceWords | dice | W-020 |
| T-0152 | `Click the die to ignore. The other one counts.` | diceWords | dice | W-020 |
| T-0153 | `Choose a roll` | diceWords | dice | W-020 |
| T-0154 | `${rolled} rolled ${rollWords(dice.rolls)}` | DiceWindow | dice | W-020 |
| T-0155 | `You rolled ${rollWords(dice.rolls)}` | DiceWindow | dice | W-020 |
| T-0156 | `Power${dice.power != null ?` | DiceWindow | dice | W-020 |
| T-0157 | `Toughness${dice.toughness != null ?` | DiceWindow | dice | W-020 |
| T-0158 | `This choice` | DiceWindow | dice | W-020 |
| T-0159 | `${words.dieWord ?` | DiceWindow | dice | W-020 |
| T-0160 | `${words.dieWord} ${value}` | DiceWindow | dice | W-020 |
| T-0161 | `Put ${assign[1]} in a sector` | SectorWindow | sector, sprocket and crank | W-021 to W-023 |
| T-0162 | `Choose a sector` | SectorWindow | sector, sprocket and crank | W-021 to W-023 |
| T-0163 | `Space sculptor` | SectorWindow | sector, sprocket and crank | W-021 to W-023 |
| T-0164 | `Sprocket ${n \|\| "?"}` | SprocketWindow | sector, sprocket and crank | W-021 to W-023 |
| T-0165 | `cranks next turn` | SprocketWindow | sector, sprocket and crank | W-021 to W-023 |
| T-0166 | `cranks in ${numberWord(turns)} turns` | SprocketWindow | sector, sprocket and crank | W-021 to W-023 |
| T-0167 | `Put ${what} on a sprocket` | SprocketWindow | sector, sprocket and crank | W-021 to W-023 |
| T-0168 | `Assemble a Contraption` | SprocketWindow | sector, sprocket and crank | W-021 to W-023 |
| T-0169 | `Crank ${one.card.name}?` | CrankWindow | sector, sprocket and crank | W-021 to W-023 |
| T-0170 | `Crank which Contraptions?` | CrankWindow | sector, sprocket and crank | W-021 to W-023 |
| T-0171 | `Crank ${card.name}` | CrankWindow | sector, sprocket and crank | W-021 to W-023 |
| T-0172 | `Sprocket ${sprocket} cranks` | CrankWindow | sector, sprocket and crank | W-021 to W-023 |
| T-0173 | `Your sprocket cranks` | CrankWindow | sector, sprocket and crank | W-021 to W-023 |
| T-0174 | `Don't crank` | CrankWindow | sector, sprocket and crank | W-021 to W-023 |
| T-0175 | `When cranked, it does what it says right away.` | CrankWindow | sector, sprocket and crank | W-021 to W-023 |
| T-0176 | `Click each one you want to crank, then click Don't crank for the rest.` | CrankWindow | sector, sprocket and crank | W-021 to W-023 |
| T-0177 | `${roll.name ?? "A card"} rolled ${rollWords(roll.results)}` | RollsOverlay | event report | W-069 |
| T-0178 | `${first.slice(0, 67).trimEnd()}…` | effectWords | dungeon choice | W-024 |
| T-0179 | `${capitalNumber(dungeon.rooms.length)} rooms, ${numberWord(dungeonDepth(dungeon))} deep: ${first.name} (${effectWords(first.says)}) to ${last.name} (${effectWords(last.says)})` | dungeonWords | dungeon choice | W-024 |
| T-0180 | `Venture into which dungeon?` | DungeonWindow | dungeon choice | W-024 |
| T-0181 | `Choose modes: ${used} of ${modes.budget} paw prints used` | modesTitle | mode choice | W-025 |
| T-0182 | `Choose ${numberWord(modes.num)}${so}` | modesTitle | mode choice | W-025 |
| T-0183 | `up to` | modesTitle | mode choice | W-025 |
| T-0184 | `${numberWord(modes.min)} to` | modesTitle | mode choice | W-025 |
| T-0185 | `Choose ${from} ${numberWord(modes.num)}${so}` | modesTitle | mode choice | W-025 |
| T-0186 | `Pick ${numberWord(Math.max(1, modes.min - count))} more` | ModesWindow | mode choice | W-025 |
| T-0187 | `One less: ${label}` | ModesWindow | mode choice | W-025 |
| T-0188 | `One more: ${label}` | ModesWindow | mode choice | W-025 |
| T-0189 | `A creature without a sector gets one as it enters.` | SectorWindow | sector, sprocket and crank | W-021 to W-023 |
| T-0190 | `Crank` | CrankWindow | sector, sprocket and crank | W-021 to W-023 |
| T-0868 | `Chosen: {a · b}` | ModesWindow | mode choice | W-025 |
| T-0869 | `Done` | ModesWindow | mode choice | W-025 |

### `frontend/src/battlefield/FanCards.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0191 | `${capitalNumber(more.count)} more cards ${who} may play: open the pile` | FanMoreView | zone | W-062/W-072 |
| T-0192 | `A face-down card` | fanWords | zone | W-062/W-072 |
| T-0193 | `suspended, with ${countWords(card.time ?? 0, "time counter")}` | fanWords | zone | W-062/W-072 |
| T-0194 | `you may use its ability from there` | fanWords | zone | W-062/W-072 |
| T-0195 | `its ability may be used from there` | fanWords | zone | W-062/W-072 |
| T-0196 | `you may play it from there` | fanWords | zone | W-062/W-072 |
| T-0197 | `may be played from there` | fanWords | zone | W-062/W-072 |

### `frontend/src/battlefield/GameChat.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0198 | `Your browser blocked the chat's own window. Allow pop-ups for this site, then try again.` | POPUP_BLOCKED | chat | W-076 |
| T-0199 | `Game chat, Proxic Arena` | openPopOut | chat | W-076 |
| T-0200 | `A player` | GameChat | chat | W-076 |
| T-0201 | `Game chat` | GameChat | chat | W-076 |
| T-0202 | `Message the game` | GameChat | chat | W-076 |
| T-0203 | `Play log` | GameChat | chat | W-076 |
| T-0204 | `The play log is in its own window: bring it back` | GameChat | chat | W-076 |
| T-0205 | `Close the play log` | GameChat | chat | W-076 |
| T-0206 | `Open the play log` | GameChat | chat | W-076 |
| T-0207 | `The game chat is in its own window: bring it back` | GameChat | chat | W-076 |
| T-0208 | `Close the game chat` | GameChat | chat | W-076 |
| T-0209 | `Open the game chat, new messages` | GameChat | chat | W-076 |
| T-0210 | `Open the game chat` | GameChat | chat | W-076 |
| T-0211 | `Play log (read only)` | ChatWindow | chat | W-076 |
| T-0212 | `Game chat` | ChatWindow | chat | W-076 |
| T-0213 | `Float it on the table` | ChatWindow | chat | W-076 |
| T-0214 | `Float the chat on the table` | ChatWindow | chat | W-076 |
| T-0215 | `Put it back on the edge` | ChatWindow | chat | W-076 |
| T-0216 | `Dock the chat on the edge` | ChatWindow | chat | W-076 |
| T-0217 | `Open it in its own window` | ChatWindow | chat | W-076 |
| T-0218 | `Open the chat in its own window` | ChatWindow | chat | W-076 |
| T-0219 | `Put it back in the game` | ChatWindow | chat | W-076 |
| T-0220 | `Put the chat back in the game` | ChatWindow | chat | W-076 |
| T-0221 | `Close the game chat` | ChatWindow | chat | W-076 |
| T-0222 | `Chat, ${chatUnread} new` | ChatWindow | chat | W-076 |
| T-0223 | `Play log, ${logUnread} new` | ChatWindow | chat | W-076 |
| T-0224 | `Play log` | ChatWindow | chat | W-076 |
| T-0225 | `Play log` | PlayLogView | log | W-077 |
| T-0226 | `Before the game` | PlayLogView | log | W-077 |
| T-0227 | `Main 1` | PlayLogView | log | W-077 |
| T-0228 | `Chat` | ChatWindow | chat | W-076 |
| T-0229 | `Everything` | PlayLogView | log | W-077 |
| T-0230 | `Spells and combat` | PlayLogView | log | W-077 |
| T-0231 | `Nothing has happened yet.` | PlayLogView | log | W-077 |
| T-0232 | `Jump to latest` | PlayLogView | log | W-077 |

### `frontend/src/battlefield/GameScreen.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0233 | `Reconnecting to the game…` | GameScreen | connection | W-056 |
| T-0234 | `The game carries on. You'll be back in a moment.` | GameScreen | connection | W-056 |
| T-0235 | `The game is paused until you're back.` | GameScreen | connection | W-056 |
| T-0236 | `You're no longer connected to the game` | GameScreen | connection | W-056 |
| T-0237 | `The game is still running and nothing has been answered for you.` | GameScreen | connection | W-056 |
| T-0238 | `your opponent` | GameScreen | label | several |
| T-0239 | `Game over` | GameScreen | game over | W-054 |
| T-0240 | `Back to the lobby` | GameScreen | game over | W-054 |
| T-0241 | `Back to the room` | GameScreen | game over | W-054 |
| T-0242 | `The other player` | GameScreen | label | several |
| T-0243 | `Catching up` | GameScreen | waiting | W-057 |
| T-0244 | `Your opponent` | GameScreen | label | several |
| T-0245 | `${nameOf(board, move.left[0]!)} can't go there. Still selected.` | GameScreen | error | W-032/W-009 |
| T-0246 | `${nameOf(board, move.left[0]!)} can't go there. The rest are still selected.` | GameScreen | error | W-032/W-009 |
| T-0247 | `This card` | GameScreen | label | several |
| T-0248 | `a land` | GameScreen | label | several |
| T-0249 | `that card` | GameScreen | label | several |
| T-0250 | `${asker} can't name ${what}.` | GameScreen | error | W-032/W-009 |
| T-0251 | `A player` | GameScreen | label | several |
| T-0252 | `The match` | GameScreen | label | several |
| T-0253 | `Your match` | GameScreen | label | several |
| T-0254 | `Seat ${seat}` | GameScreen | label | several |
| T-0255 | `The game is over.` | GameScreen | game over | W-054 |
| T-0256 | `Setting up the table…` | GameScreen | waiting | W-057 |
| T-0257 | `Shuffling up and dealing…` | GameScreen | waiting | W-057 |
| T-0258 | `Game over.` | GameScreen | game over | W-054 |
| T-0259 | `Setting up the game. It needs an answer from you.` | GameScreen | waiting | W-057 |
| T-0260 | `Starting the game.` | GameScreen | waiting | W-057 |
| T-0261 | `The game is running.` | GameScreen | waiting | W-057 |
| T-0262 | `the other player` | nameOf | label | several |
| T-0263 | `That card` | nameOf | label | several |
| T-0264 | `Face-down card` | nameOf | label | several |
| T-0265 | `${board.activeName}’s turn` | StepLadderView | turn header | W-042 |
| T-0266 | `Their turn` | StepLadderView | turn header | W-042 |
| T-0267 | `Your turn` | StepLadderView | turn header | W-042 |
| T-0268 | `Your opponent’s turn` | StepLadderView | turn header | W-042 |
| T-0269 | `Turn ${board.turn}` | StepLadderView | turn header | W-042 |
| T-0270 | `The game was restarted` | StepLadderView | turn header | W-042 |
| T-0271 | `${capitalNumber(watching)} watching: ${andList(watchers)}` | StepLadderView | turn header | W-042 |
| T-0272 | `${capitalNumber(watching)} watching` | StepLadderView | turn header | W-042 |
| T-0273 | `Steps of the turn` | StepLadderView | turn header | W-042 |
| T-0274 | `Game over` | endingWords | game over | W-054 |
| T-0275 | `It's your turn` | plateWords | turn header | W-042 |
| T-0276 | `It's their turn` | plateWords | turn header | W-042 |
| T-0277 | `It's ${name}'s turn` | plateWords | turn header | W-042 |
| T-0278 | `Empty: you lose if you have to draw` | libraryWords | player plate | W-043 |
| T-0279 | `Empty: ${whose} loses if they have to draw` | libraryWords | player plate | W-043 |
| T-0280 | `${capital(countWords(count, "card"))} left. Drawing from an empty library loses the game.` | libraryWords | player plate | W-043 |
| T-0281 | `another player` | plateFacts | player plate | W-043 |
| T-0282 | `, ${countWords(shown.poison, "poison counter")}` | SeatBlockView | player plate | W-043 |
| T-0283 | `, the next ${player.preventNext} damage prevented` | SeatBlockView | player plate | W-043 |
| T-0284 | `${player.name}, ${life} life${chosenTarget ? ", chosen as a target" : ""}${choosable ? ", can be chosen" : ""}` | SeatBlockView | player plate | W-043 |
| T-0285 | `${player.name}'s hand, ${pileWords(player.handCount)}${facts.visibleHand ?` | SeatBlockView | player plate | W-043 |
| T-0286 | `${player.name}'s library, ${pileWords(player.libraryCount)}${libraryWarning(player.libraryCount) ?` | SeatBlockView | player plate | W-043 |
| T-0287 | `${player.name}'s graveyard, ${pileWords(player.graveyardCount)}${glows.graveyard ? ", with cards that may be played from it" : ""}` | SeatBlockView | player plate | W-043 |
| T-0288 | `${player.name}'s exile, ${pileWords(exiled)}${glows.exile ? ", with cards that may be played from it" : ""}` | SeatBlockView | player plate | W-043 |
| T-0289 | `End turn` | passEmblem | pass button | W-030 |
| T-0290 | `To blocks` | passEmblem | pass button | W-030 |
| T-0291 | `To damage` | passEmblem | pass button | W-030 |
| T-0292 | `Catching up. Tap to skip` | CatchUpAct | waiting | W-039 |
| T-0293 | `${Math.round(progress * 100)}%` | CatchUpAct | waiting | W-039 |
| T-0294 | `Pass: ${combat.word}. ${combat.sub}` | Rail | pass button | W-030/W-031/W-041 |
| T-0295 | `Pause the countdown` | Rail | waiting | W-036/W-037 |
| T-0296 | `Pass: Resolve ${top?.name ?? "it"}. Paused.` | Rail | pass button | W-030/W-031/W-041 |
| T-0297 | `Pass: ${words.word}. ${words.sub}` | Rail | pass button | W-030/W-031/W-041 |
| T-0298 | `Playing for ${name ?? "the other player"}` | playingFor | acting for another player | W-003 |
| T-0299 | `This choice` | QuestionBar | generic choice | W-028 |
| T-0300 | `The cards you are looking at` | QuestionBar | generic choice | W-028 |
| T-0301 | `${card.name}${pick ? ", can be chosen" : chosen ? ", chosen" : ""}` | QuestionBar | generic choice | W-028 |
| T-0302 | `Click a card to see what it can do.` | QuestionBar | generic choice | W-028 |
| T-0303 | `Click a highlighted card or player to choose it.` | QuestionBar | generic choice | W-028 |
| T-0304 | `Attack with everything` | ATTACK_ALL_WORDS | combat | W-032 |
| T-0305 | `${capitalNumber(marked)} selected` | markedWords | combat | W-032 |
| T-0306 | `Click what they ${verb}, or press Esc to unselect them` | markedWords | combat | W-032 |
| T-0307 | `${word}. Click what they ${verb}, or press Escape to unselect them.` | markedWords | combat | W-032 |
| T-0308 | `Resolves in ${countdown}` | resolveWords | pass button | W-031 |
| T-0309 | `${name ? owned("Your ", name) : "Yours"}. Click to resolve it now.` | resolveWords | pass button | W-031 |
| T-0310 | `Pass: Resolve ${name ?? "it"} now, or in ${countWords(countdown, "second")}.` | resolveWords | pass button | W-031 |
| T-0311 | `${capital(ordinalWord(place))} in the order` | handNumberWords | ordering | W-026 |
| T-0312 | `Attack with ${numberWord(attacking.length)}` | combatWords | combat | W-032 |
| T-0313 | `${totalPower(attacking)} power. Select more, or click one to take it back.` | combatWords | combat | W-032 |
| T-0314 | `No attacks` | combatWords | combat | W-032 |
| T-0315 | `Select creatures, then click what they attack` | combatWords | combat | W-032 |
| T-0316 | `Block with ${numberWord(n)}` | combatWords | combat | W-032 |
| T-0317 | `Select more, or click a blocker to take it back` | combatWords | combat | W-032 |
| T-0318 | `No blocks` | combatWords | combat | W-032 |
| T-0319 | `Select creatures, then click what they block` | combatWords | combat | W-032 |
| T-0320 | `${use.title}${price ?` | ActionPopup | ability menu | W-058 |
| T-0321 | `${o.label ? manaTextWords(o.label) : "This choice"}${o.payable ? "" : ", not enough mana right now"}` | ActionPopup | ability menu | W-058 |
| T-0322 | `Face down` | Inspect | close-up | W-060 |
| T-0323 | `No picture` | Inspect | close-up | W-060 |
| T-0324 | `As printed` | Inspect | close-up | W-060 |
| T-0325 | `Paired with` | InspectFacts | close-up | W-060 |
| T-0326 | `Exiled by` | InspectFacts | close-up | W-060 |
| T-0327 | `You may` | InspectFacts | close-up | W-060 |
| T-0328 | `play it from exile` | InspectFacts | close-up | W-060 |
| T-0329 | `New this turn: can't attack yet` | InspectChips | close-up | W-060 |
| T-0330 | `Sector ${card.sector}` | InspectChips | close-up | W-060 |
| T-0331 | `On sprocket ${card.sprocket}` | InspectChips | close-up | W-060 |
| T-0332 | `a player` | StackInspect | close-up | W-061 |
| T-0333 | `Triggered ability` | StackInspect | close-up | W-061 |
| T-0334 | `Resolves next` | StackInspect | close-up | W-061 |
| T-0335 | `Resolves ${ordinalWord(at + 1)}` | StackInspect | close-up | W-061 |
| T-0336 | `${capital(countWords(count, "card"))}, newest first` | ZoneViewer | zone | W-062 |
| T-0337 | `${card.name}${copies > 1 ?` | ZoneViewer | zone | W-062 |
| T-0338 | `you may play it now` | ZoneViewer | zone | W-062 |
| T-0339 | `Face down` | ZoneViewer | zone | W-062 |
| T-0340 | `Game menu` | GameMenu | menu | W-078 |
| T-0341 | `In voice` | GameMenu | menu | W-078 |
| T-0342 | `Join voice` | GameMenu | menu | W-078 |
| T-0343 | `You're in your table's voice.` | GameMenu | menu | W-078 |
| T-0344 | `Couldn't move you. Click again to open Discord.` | GameMenu | menu | W-078 |
| T-0345 | `Talk with your table in Discord.` | GameMenu | menu | W-078 |
| T-0346 | `Bigger text, ${voiceUrl ? "Join voice, " : ""}Concede, Abandon match` | GameMenu | menu | W-078 |
| T-0347 | `Finding the game…` | SPECTATE_LOADING_WORDS | waiting | W-057 |
| T-0348 | `Stop spectating` | SpectatingChip | spectating | W-079 |
| T-0349 | `From this side` | SwitchSides | spectating | W-079 |
| T-0350 | `Before the game` | StepLadderView | turn header | W-042 |
| T-0351 | `Watching` | StepLadderView | turn header | W-042 |
| T-0352 | `Target` | SeatBlockView | player plate | W-043 |
| T-0353 | `Graveyard` | SeatBlockView | player plate | W-043 |
| T-0354 | `Exile` | SeatBlockView | player plate | W-043 |
| T-0355 | `Catching up…` | CatchUpAct | waiting | W-039 |
| T-0356 | `Tap to skip` | CatchUpAct | waiting | W-039 |
| T-0357 | `One moment` | useSteadyAct | waiting | W-038 |
| T-0358 | `Putting triggers on the stack` | useSteadyAct | waiting | W-038 |
| T-0359 | `Show the result` | Rail | pass button | W-030/W-031/W-041 |
| T-0360 | `Let it all resolve` | Rail | pass button | W-030/W-031/W-041 |
| T-0361 | `Paused` | Rail | waiting | W-036/W-037 |
| T-0362 | `Resolve when you're ready` | Rail | pass button | W-030/W-031/W-041 |
| T-0363 | `Passing` | Rail | pass button | W-030/W-031/W-041 |
| T-0364 | `Your answer` | Rail | waiting | W-036/W-037 |
| T-0365 | `Your choice is above the board` | Rail | waiting | W-036/W-037 |
| T-0366 | `Chosen` | QuestionBar | generic choice | W-028 |
| T-0367 | `Done` | QuestionBar | generic choice | W-028 |
| T-0368 | `Pass` | QuestionBar | generic choice | W-028 |
| T-0369 | `Look at the board` | ResultBanner | game over | W-054 |
| T-0370 | `Not now.` | ActionPopup | ability menu | W-058 |
| T-0371 | `Not enough mana right now` | ActionPopup | ability menu | W-058 |
| T-0372 | `Look closer` | ActionPopup | ability menu | W-058 |
| T-0373 | `Close` | ActionPopup | ability menu | W-058 |
| T-0374 | `Nothing to do with this card right now` | NothingNote | error | W-059 |
| T-0375 | `Cards in this creature:` | Inspect | close-up | W-060 |
| T-0376 | `A mutated creature has every ability of its cards.` | Inspect | close-up | W-060 |
| T-0377 | `Close` | Inspect | close-up | W-060 |
| T-0378 | `Does` | StackInspect | close-up | W-061 |
| T-0379 | `Modes` | StackInspect | close-up | W-061 |
| T-0380 | `Not chosen:` | StackInspect | close-up | W-061 |
| T-0381 | `Cast` | StackInspect | close-up | W-061 |
| T-0382 | `Why` | StackInspect | close-up | W-061 |
| T-0383 | `Whose` | StackInspect | close-up | W-061 |
| T-0384 | `Order` | StackInspect | close-up | W-061 |
| T-0385 | `Copies` | StackInspect | close-up | W-061 |
| T-0386 | `Close` | StackInspect | close-up | W-061 |
| T-0387 | `Nothing here.` | ZoneViewer | zone | W-062 |
| T-0388 | `Bigger text` | GameMenu | menu | W-078 |
| T-0389 | `Concede` | GameMenu | menu | W-078 |
| T-0390 | `Abandon match` | GameMenu | menu | W-078 |
| T-0391 | `Yes, concede` | GameMenu | menu | W-078 |
| T-0392 | `Keep playing` | GameMenu | menu | W-078 |
| T-0393 | `Yes, abandon the match` | GameMenu | menu | W-078 |
| T-0394 | `Stop` | SpectatingChip | spectating | W-079 |
| T-0395 | `Switch sides` | SwitchSides | spectating | W-079 |
| T-0396 | `Back to the lobby` | SpectatorOver | game over | W-055 |
| T-0397 | `Spectate another game` | SpectatorOver | game over | W-055 |
| T-0870 | `Pass` | passWordFor | decline button | W-005/W-006/W-007 |
| T-0871 | `No` | passWordFor | decline button | W-006 (optional cost) |
| T-0872 | `Nothing to play: {why}` | Rail | waiting | W-036 |
| T-0873 | `{cancel sub-line} (Esc)` | Rail | cancel | W-033 |
| T-0874 | `List choices ({N})` | GameMenu | menu | W-078/W-007 |

### `frontend/src/battlefield/GameWindow.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0398 | `Peek: hold to see the table (or hold Space)` | PeekButton | peek | W-004 |
| T-0399 | `Hold to see the table (or hold Space)` | PeekButton | peek | W-004 |
| T-0400 | `Peek` | PeekButton | peek | W-004 |

### `frontend/src/battlefield/LibraryTop.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0401 | `${card.name}, on top of ${owner} library${playable ? ", may be played from there" : ""}${choosable ? ", can be chosen" : ""}` | LibraryTopView | zone | W-062/W-072 |

### `frontend/src/battlefield/ManaCost.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0402 | `Costs ${manaWords(cost) \|\| cost}${words}` | ManaCostView | card mark tooltip | W-071 |

### `frontend/src/battlefield/MissedWindow.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0403 | `Turn ${line.turn}, ${nameOf(line.active)}${line.active === mySeat ? " (your turn)" : ""}` | missedWords | event report | W-051 |
| T-0404 | `While you were away` | MissedWindow | event report | W-051 |
| T-0405 | `in order` | MissedWindow | event report | W-051 |
| T-0406 | `The play log has them too.` | MissedWindow | event report | W-051 |
| T-0407 | `Close` | MissedWindow | event report | W-051 |
| T-0863 | `You missed {n} move(s). Your table is up to date.` | MissedWindow | event report | W-051 |

### `frontend/src/battlefield/OpeningHand.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0408 | `Play or draw` | OpeningHand | opening hand | W-026 |
| T-0409 | `Play first, or draw first?` | OpeningHand | opening hand | W-026 |
| T-0410 | `You're a turn ahead` | OpeningHand | opening hand | W-026 |
| T-0411 | `You're a card ahead` | OpeningHand | opening hand | W-026 |
| T-0412 | `Your opening hand` | OpeningHand | opening hand | W-026 |
| T-0413 | `Keep these ${numberWord(hand.length)}` | OpeningHand | opening hand | W-026 |
| T-0414 | `Draw seven again and put ${numberWord(mulligans + 1)} back` | OpeningHand | opening hand | W-026 |
| T-0415 | `Put ${countWords(most, "card")} back` | OpeningHand | opening hand | W-026 |
| T-0416 | `Click the cards that go to the bottom of your library. ${capitalNumber(left)} more to go.` | OpeningHand | opening hand | W-026 |
| T-0417 | `${most === 1 ? "This one goes" : "These go"} to the bottom of your library.` | OpeningHand | opening hand | W-026 |
| T-0418 | `Goes back` | OpeningHand | opening hand | W-026 |
| T-0419 | `Keep these ${numberWord(hand.length - most)}` | OpeningHand | opening hand | W-026 |
| T-0420 | `${most === 1 ? "The one" :` | OpeningHand | opening hand | W-026 |
| T-0421 | `} you picked go${most === 1 ? "es" : ""} to the bottom` | OpeningHand | opening hand | W-026 |
| T-0422 | `Tick the cards to begin the game with in play. They aren't cast, and nothing is paid.` | OpeningHand | opening hand | W-026 |
| T-0423 | `✓ Starts in play` | OpeningHand | opening hand | W-026 |
| T-0424 | `Begin with ${numberWord(picked.length)} in play` | OpeningHand | opening hand | W-026 |
| T-0425 | `Begin with none in play` | OpeningHand | opening hand | W-026 |
| T-0426 | `${card.name}${on ?` | OpeningHand | opening hand | W-026 |
| T-0427 | `Start in play?` | OpeningHand | opening hand | W-026 |
| T-0428 | `or hold Space` | OpeningHand | opening hand | W-026 |

### `frontend/src/battlefield/PoisonBadge.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0429 | `poison counter` | PoisonBadgeView | player status | W-046 to W-048 |

### `frontend/src/battlefield/PreventBadge.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0430 | `Prevent the next ${n} damage to ${who} this turn` | preventWords | player status | W-046 to W-048 |

### `frontend/src/battlefield/QuestionWindows.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0431 | `This choice` | NO_LABEL | generic choice | W-006 |
| T-0432 | `Face-down card` | BigCard | generic choice | W-006 |
| T-0433 | `Pay ${decision.owing} ${pay}` | payTitle | cost payment | W-005/W-006 |
| T-0434 | `Pay ${pay}` | payTitle | cost payment | W-005/W-006 |
| T-0435 | `Choose up to ${numberWord(t.more)} more target${t.more === 1 ? "" : "s"}` | targetsTitle | target choice | W-005 |
| T-0436 | `the other player` | targetName | target choice | W-005 |
| T-0437 | `a card` | targetName | target choice | W-005 |
| T-0438 | `Chosen so far: ${andList(chosen.map((id) => targetName(board, id)))}` | chosenWords | target choice | W-005 |
| T-0439 | `Done with no target` | DoneButton | target choice | W-005 |
| T-0440 | `Done with ${n === 1 ? "one target" : countWords(n, "target")}` | DoneButton | target choice | W-005 |
| T-0441 | `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` | andList | generic choice | W-006 |
| T-0442 | `${player} sacrificed ${andList(row.cards.map((c) => c.name))}.` | earlierWords | event report | W-027 |
| T-0443 | `Sacrificed before you` | EarlierLines | event report | W-027 |
| T-0444 | `A player` | EarlierLines | event report | W-027 |
| T-0445 | `Your answer` | TableQuestionWindow | target choice | W-005 |
| T-0446 | `${label}, ${payWords(mark)}` | PickedTile | cost payment | W-005/W-006 |
| T-0447 | `Or click a highlighted card or player on the table.` | ChoiceWindow | generic choice | W-006 |
| T-0448 | `Search ${choices.length} choices…` | ChoiceWindow | generic choice | W-006 |
| T-0449 | `Search the choices` | ChoiceWindow | generic choice | W-006 |
| T-0450 | `Everything you can do` | ListTray | generic choice | W-007 |
| T-0451 | `Every choice` | ListTray | generic choice | W-007 |
| T-0452 | `You can make ${numberWord(layout.canMake)} mana.` | dialWords | number choice | W-008 |
| T-0453 | `Choose X` | dialWords | number choice | W-008 |
| T-0454 | `Cast ${card} with X = ${n}` | dialWords | number choice | W-008 |
| T-0455 | `Each time costs ${layout.each} more.` | dialWords | number choice | W-008 |
| T-0456 | `Kick it how many times?` | dialWords | number choice | W-008 |
| T-0457 | `Copy it how many times?` | dialWords | number choice | W-008 |
| T-0458 | `Pay it how many times?` | dialWords | number choice | W-008 |
| T-0459 | `Cast it unkicked` | dialWords | number choice | W-008 |
| T-0460 | `${kicks ? "Kick it" : "Pay it"} ${timesWord(n)}` | dialWords | number choice | W-008 |
| T-0461 | `Pay how much energy?` | dialWords | number choice | W-008 |
| T-0462 | `Choose a number` | dialWords | number choice | W-008 |
| T-0463 | `Pay ${numberWord(n)} energy` | dialWords | number choice | W-008 |
| T-0464 | `Choose ${n}` | dialWords | number choice | W-008 |
| T-0465 | `Your spell` | NumberWindow | number choice | W-008 |
| T-0466 | `One less` | NumberWindow | number choice | W-008 |
| T-0467 | `One more` | NumberWindow | number choice | W-008 |
| T-0468 | `Least: ${values[0]}` | NumberWindow | number choice | W-008 |
| T-0469 | `More than you can pay now` | NumberWindow | number choice | W-008 |
| T-0470 | `Your spell` | NameWindow | name a card | W-009 |
| T-0471 | `Card name` | NameWindow | name a card | W-009 |
| T-0472 | `Type any card's name` | NameWindow | name a card | W-009 |
| T-0473 | `Matching names` | NameWindow | name a card | W-009 |
| T-0474 | `This name` | NameWindow | name a card | W-009 |
| T-0475 | `Hide the list` | ListTray | generic choice | W-007 |
| T-0476 | `Dimmed ones can't be paid for right now.` | ListTray | generic choice | W-007 |
| T-0477 | `Click a card on the table, or search for any other name.` | NameWindow | name a card | W-009 |
| T-0478 | `Searching…` | NameWindow | name a card | W-009 |
| T-0479 | `No card has that name.` | NameWindow | name a card | W-009 |

### `frontend/src/battlefield/RevealTray.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0480 | `→ hand` | wentWords | event report | W-050 |
| T-0481 | `→ bottom of library` | wentWords | event report | W-050 |
| T-0482 | `→ top of library` | wentWords | event report | W-050 |
| T-0483 | `→ library` | wentWords | event report | W-050 |
| T-0484 | `→ shuffled into library` | wentWords | event report | W-050 |
| T-0485 | `→ graveyard` | wentWords | event report | W-050 |
| T-0486 | `→ battlefield` | wentWords | event report | W-050 |
| T-0487 | `→ exile` | wentWords | event report | W-050 |
| T-0488 | `→ stack` | wentWords | event report | W-050 |
| T-0489 | `→ out of the game` | wentWords | event report | W-050 |
| T-0490 | `A coin flip, won` | ReportMarkPicture | event report | W-050 |
| T-0491 | `A coin flip, lost` | ReportMarkPicture | event report | W-050 |
| T-0492 | `${report.byWords} · ${report.source ?? ""}` | reportWho | event report | W-050 |
| T-0493 | `${who?.name ?? "A player"}, with ${report.source ?? ""}` | reportWho | event report | W-050 |
| T-0494 | `Coin flip` | markWords | event report | W-050 |
| T-0495 | `Open: ${by.line}. ${report.said ?? ""}` | ReportRow | event report | W-050 |
| T-0496 | `Earlier reports` | RevealTray | event report | W-050 |
| T-0497 | `Face-down card` | ReportBody | event report | W-050 |
| T-0498 | `. Press` | ReportBody | event report | W-050 |
| T-0499 | `Close` | ReportBody | event report | W-050 |

### `frontend/src/battlefield/SpellMarks.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0500 | `X is ${x}` | XMedallion | card mark tooltip | W-071 |
| T-0501 | `Kicked ${timesWord(kicks)}` | extraWords | card mark tooltip | W-071 |

### `frontend/src/battlefield/StatusTray.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0502 | `${name.replaceAll("_", " ").toLowerCase()} counter` | countWords | player status | W-046 to W-048 |
| T-0503 | `${numberWord(count)} ${count === 1 ? look.one : look.many}` | countWords | player status | W-046 to W-048 |
| T-0504 | `You draw a card at the end of your turn. Combat damage to you takes it.` | HELD_WORDS | player status | W-046 to W-048 |
| T-0505 | `Venture into the Undercity each upkeep. Combat damage to you takes it.` | HELD_WORDS | player status | W-046 to W-048 |
| T-0506 | `city's blessing` | HELD_WORDS | player status | W-046 to W-048 |
| T-0507 | `Yours for the rest of the game: cards with ascend count it.` | HELD_WORDS | player status | W-046 to W-048 |
| T-0508 | `Your Ring-bearer is legendary and can't be blocked by creatures with greater power.` | RING_WORDS | player status | W-046 to W-048 |
| T-0509 | `Whenever your Ring-bearer attacks, draw a card, then discard a card.` | RING_WORDS | player status | W-046 to W-048 |
| T-0510 | `Whenever your Ring-bearer becomes blocked by a creature, that creature's controller sacrifices it at end of combat.` | RING_WORDS | player status | W-046 to W-048 |
| T-0511 | `Whenever your Ring-bearer deals combat damage to a player, each opponent loses 3 life.` | RING_WORDS | player status | W-046 to W-048 |
| T-0512 | `${emblem[1]!.split(",")[0]!.trim()} emblem` | shortName | player status | W-046 to W-048 |
| T-0513 | `${room[1]} · ${room[2]}` | shortName | player status | W-046 to W-048 |
| T-0514 | `${emblem[1]!.trim()}'s emblem` | fullName | player status | W-046 to W-048 |
| T-0515 | `${numberWord(n)} ${symbolWords(colour)}` | poolWords | player status | W-046 to W-048 |
| T-0516 | `city's blessing` | StatusTrayView | player status | W-046 to W-048 |
| T-0517 | `${player.name}: ${countWords(c.name, c.count)}` | StatusTrayView | player status | W-046 to W-048 |
| T-0518 | `${player.name} has the city's blessing` | StatusTrayView | player status | W-046 to W-048 |
| T-0519 | `The Ring has tempted ${player.name} ${timesWord(player.ringTempted)}` | StatusTrayView | player status | W-046 to W-048 |
| T-0520 | `The Ring` | StatusTrayView | player status | W-046 to W-048 |
| T-0521 | `the ${d.toLowerCase()}` | StatusTrayView | player status | W-046 to W-048 |
| T-0522 | `Floating mana: ${poolWords(player.manaPool)}` | StatusTrayView | player status | W-046 to W-048 |
| T-0523 | `Command zone: ${player.command.join(", ")}${player.ringTempted > 0 ?` | StatusTrayView | player status | W-046 to W-048 |
| T-0524 | `${capitalNumber(items.length - shown.length)} more. Show everything` | StatusTrayView | player status | W-046 to W-048 |
| T-0525 | `${player.name}: in play for ${yours ? "you" : "them"}` | StatusList | player status | W-046 to W-048 |
| T-0526 | `The Ring` | CommandThing | player status | W-046 to W-048 |
| T-0527 | `: tempted ${timesWord(tempted)}` | CommandThing | player status | W-046 to W-048 |
| T-0528 | `Not yet:` | CommandThing | player status | W-046 to W-048 |
| T-0529 | `The last room: the next venture completes it.` | CommandThing | player status | W-046 to W-048 |
| T-0530 | `Mana` | StatusList | player status | W-046 to W-048 |
| T-0531 | `empties at the end of the step` | StatusList | player status | W-046 to W-048 |
| T-0532 | `Counters` | StatusList | player status | W-046 to W-048 |
| T-0533 | `Held` | StatusList | player status | W-046 to W-048 |
| T-0534 | `Command zone` | StatusList | player status | W-046 to W-048 |
| T-0535 | `Close` | StatusList | player status | W-046 to W-048 |

### `frontend/src/battlefield/TriggerWindows.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0536 | `the other player` | targetName | target choice | W-011 |
| T-0537 | `a card` | targetName | target choice | W-011 |
| T-0538 | `${name}: ${countWords(copies, "copy")} on the stack` | ConfirmWindow | optional yes/no | W-010 |
| T-0539 | `${about.name}: ${words?.title ?` | CopyTargetWindow | target choice | W-011 |
| T-0540 | `${about.name}: trigger ${numberWord(about.copy ?? 1)} of ${numberWord(about.copies ?? 1)}` | CopyTargetWindow | target choice | W-011 |
| T-0541 | `Choose a target` | CopyTargetWindow | target choice | W-011 |
| T-0542 | `This choice` | CopyTargetWindow | target choice | W-011 |
| T-0543 | `Choose the order your triggers resolve in` | OrderTray | ordering | W-012 |
| T-0544 | `${capitalNumber(options.length)} triggers at once` | OrderTray | ordering | W-012 |
| T-0545 | `Which resolves first?` | OrderTray | ordering | W-012 |
| T-0546 | `They are numbered in a sensible order: damage first, payments last. Click Done, or click them in your own order. The first one you click resolves first.` | OrderTray | ordering | W-012 |
| T-0547 | `Click them in the order they should resolve: the first one you click resolves first.` | OrderTray | ordering | W-012 |
| T-0548 | `${name}${many}${at >= 0 ?` | OrderTray | ordering | W-012 |
| T-0549 | `Cancel` | ConfirmWindow | optional yes/no | W-010 |
| T-0550 | `Skip` | ConfirmWindow | optional yes/no | W-010 |
| T-0551 | `Pay` | ConfirmWindow | optional yes/no | W-010 |
| T-0552 | `No` | ConfirmWindow | optional yes/no | W-010 |
| T-0553 | `Just this one` | ConfirmWindow | optional yes/no | W-010 |
| T-0554 | `Yes` | ConfirmWindow | optional yes/no | W-010 |
| T-0555 | `Start over` | OrderTray | ordering | W-012 |
| T-0556 | `Done` | OrderTray | ordering | W-012 |
| T-0864 | `Skip all {N}` | ConfirmWindow | optional yes/no | W-010 |
| T-0865 | `Yes to all {N}` | ConfirmWindow | optional yes/no | W-010 |
| T-0866 | `At {targets}` | ConfirmWindow | optional yes/no | W-010 |
| T-0867 | `Same target for all {N}` | CopyTargetWindow | target choice | W-011 |

### `frontend/src/battlefield/abilities.ts`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0557 | `this card` | abilityParts | ability menu | W-058 |
| T-0558 | `to ${lowerFirst(effect)}` | abilityParts | ability menu | W-058 |
| T-0559 | `${keyword[1]!.trim()}: ${lowerFirst(action)}${does}` | abilityParts | ability menu | W-058 |
| T-0560 | `Play this land` | plainLand | ability menu | W-058 |

### `frontend/src/battlefield/cardPlans.ts`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0561 | `can't be chosen` | notOffered | error | W-015 |
| T-0562 | `Top card` | placeWords | ordering | W-013 |
| T-0563 | `Very bottom` | placeWords | ordering | W-013 |
| T-0564 | `Nearest the top` | placeWords | ordering | W-013 |

### `frontend/src/battlefield/discard.ts`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0565 | `Discard ${pickedNames[0]}` | discardWords | discard | W-034 |
| T-0566 | `Discard ${countWords(count, "card")}` | discardWords | discard | W-034 |
| T-0567 | `Or click another card` | discardWords | discard | W-034 |
| T-0568 | `Discard ${numberWord(count)}` | discardWords | discard | W-034 |
| T-0569 | `Click a card to pick it` | discardWords | discard | W-034 |
| T-0570 | `Click ${countWords(count, "card")} to pick them` | discardWords | discard | W-034 |
| T-0571 | `${capitalNumber(k)} picked. Click ${numberWord(count - k)} more.` | discardWords | discard | W-034 |

### `frontend/src/battlefield/fights.ts`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0572 | `${numberWord(n)} ${name.slice(0, token.index)} tokens` | manyOf | combat caption (screen reader only) | W-070 |
| T-0573 | `${numberWord(n)} copies of ${name}` | manyOf | combat caption (screen reader only) | W-070 |
| T-0574 | `First strike:` | captionOf | combat caption (screen reader only) | W-070 |
| T-0575 | `${nameOf(attacker.seat)}'s ${them}` | captionOf | combat caption (screen reader only) | W-070 |
| T-0576 | `${lead} ${who} against ${nameOf(blockers[0]!.seat)}'s ${listOf(blockers)}` | captionOf | combat caption (screen reader only) | W-070 |
| T-0577 | `${lead} ${who} hit ${nameOf(defender.player)}` | captionOf | combat caption (screen reader only) | W-070 |
| T-0578 | `${lead} ${mine ? "your" : "the"} ${them} against ${whose} ${listOf(blockers)}` | captionOf | combat caption (screen reader only) | W-070 |
| T-0579 | `${opponentName}'s ${them}` | captionOf | combat caption (screen reader only) | W-070 |
| T-0580 | `${lead} ${who} hit ${defender.player === viewerSeat ? "you" : opponentName}` | captionOf | combat caption (screen reader only) | W-070 |
| T-0581 | `brightness(${p.bright * (1 + (RED.bright - 1) * p.red)}) sepia(${RED.sepia * p.red}) hue-rotate(${RED.hue * p.red}deg) saturate(${1 + (RED.saturate - 1) * p.red})` | filterOf | combat caption (screen reader only) | W-070 |

### `frontend/src/battlefield/knownTop.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0582 | `The cards you know on top of your library` | KnownTop | zone | W-062/W-072 |
| T-0583 | `${i + 1}: ${card.name}${i === 0 ? ", your next draw" : ""}` | KnownTop | zone | W-062/W-072 |

### `frontend/src/battlefield/manaBalls.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0584 | `one generic` | pipWords | card mark tooltip | W-071 |
| T-0585 | `${what}${mana \|\| pip.generic ? " mana" : ""}${pip.paid ? ", paid" : ""}` | pipWords | card mark tooltip | W-071 |

### `frontend/src/battlefield/marks.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0586 | `first strike` | GAINED | card mark tooltip | W-071 |
| T-0587 | `First strike` | GAINED | card mark tooltip | W-071 |
| T-0588 | `double strike` | GAINED | card mark tooltip | W-071 |
| T-0589 | `Double strike` | GAINED | card mark tooltip | W-071 |
| T-0590 | `first strike` | COMBAT | card mark tooltip | W-071 |
| T-0591 | `double strike` | COMBAT | card mark tooltip | W-071 |
| T-0592 | `hexproof from` | cardMarks | card mark tooltip | W-071 |
| T-0593 | `protection from` | cardMarks | card mark tooltip | W-071 |
| T-0594 | `Lost all its abilities` | cardMarks | card mark tooltip | W-071 |
| T-0595 | `Paired with ${card.pairedName ?? "another creature"}` | cardMarks | card mark tooltip | W-071 |
| T-0596 | `Can't be blocked` | cardMarks | card mark tooltip | W-071 |

### `frontend/src/battlefield/pause.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0597 | `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` | pauseClock | connection | W-040/W-053 |
| T-0598 | `Away · ${Math.floor(ms / 60_000)} min` | droppedWord | connection | W-040/W-053 |
| T-0599 | `${name}'s connection dropped` | PauseWindow | connection | W-040/W-053 |
| T-0600 | `Reconnecting…` | PauseAct | connection | W-040/W-053 |
| T-0601 | `The game is paused` | PauseAct | connection | W-040/W-053 |
| T-0602 | `The game goes on` | PauseAct | connection | W-040/W-053 |
| T-0603 | `Catching up · paused` | PauseAct | connection | W-040/W-053 |
| T-0604 | `Connection dropped` | PauseAct | connection | W-040/W-053 |
| T-0605 | `or hold Space` | PauseWindow | connection | W-040/W-053 |
| T-0858 | `OK` | PauseWindow | connection | W-053 |
| T-0859 | `The game is paused until {name} is back. You can look at cards, chat or concede.` | PauseWindow | connection | W-053 |
| T-0860 | `{name} · connection` | PauseWindow | connection | W-053 |
| T-0862 | `{name} is back` | PauseAct | connection | W-040 |

### `frontend/src/battlefield/payPicks.ts`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0606 | `picked to ${mark.word.toLowerCase()}. Click again to take it back.` | payWords | cost payment | W-073 |

### `frontend/src/battlefield/playerMarks.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0607 | `experience counter` | COUNT_LOOK | player status | W-046 to W-048 |
| T-0608 | `experience counters` | COUNT_LOOK | player status | W-046 to W-048 |
| T-0609 | `rad counter` | COUNT_LOOK | player status | W-046 to W-048 |
| T-0610 | `rad counters` | COUNT_LOOK | player status | W-046 to W-048 |
| T-0611 | `time the Ring has tempted` | COUNT_LOOK | player status | W-046 to W-048 |
| T-0612 | `times the Ring has tempted` | COUNT_LOOK | player status | W-046 to W-048 |
| T-0613 | `the city's blessing` | COUNT_LOOK | player status | W-046 to W-048 |
| T-0614 | `${name}${at ?` | DungeonMap | player status | W-046 to W-048 |
| T-0615 | `${name}${says ?` | EmblemTile | player status | W-046 to W-048 |
| T-0616 | `The monarch draws a card at the end of their turn. Dealing combat damage to them takes it.` | HOLDER_WORDS | player status | W-046 to W-048 |
| T-0617 | `The player with the initiative ventures into the Undercity each upkeep. Dealing combat damage to them takes it.` | HOLDER_WORDS | player status | W-046 to W-048 |

### `frontend/src/battlefield/stops.ts`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0618 | `a player` | stackLine | waiting | W-035 |
| T-0619 | `a card` | stackLine | waiting | W-035 |
| T-0620 | `${owned(whose, top.name)} at ${at}${targets.length > 1 ?` | stackLine | waiting | W-035 |
| T-0621 | `their upkeep` | NEXT_STEP | pass button | W-030 |
| T-0622 | `their draw` | NEXT_STEP | pass button | W-030 |
| T-0623 | `their main phase` | NEXT_STEP | pass button | W-030 |
| T-0624 | `combat damage` | NEXT_STEP | pass button | W-030 |
| T-0625 | `Main 2` | NEXT_STEP | pass button | W-030 |
| T-0626 | `their end step` | NEXT_STEP | pass button | W-030 |
| T-0627 | `your opponent` | passWords | pass button | W-030 |
| T-0628 | `To blocks` | passWords | pass button | W-030 |
| T-0629 | `${capitalNumber(attacking.length)} ${attacking.length === 1 ? "attacker" : "attackers"} with ${totalPower(attacking)} power coming` | passWords | pass button | W-030 |
| T-0630 | `To damage` | passWords | pass button | W-030 |
| T-0631 | `Combat damage is dealt next` | passWords | pass button | W-030 |
| T-0632 | `Main 2` | passWords | pass button | W-030 |
| T-0633 | `Your turn next` | passWords | pass button | W-030 |
| T-0634 | `To your main phase` | passWords | pass button | W-030 |
| T-0635 | `To attacks` | passWords | pass button | W-030 |
| T-0636 | `Nothing can attack. On to Main 2.` | passWords | pass button | W-030 |
| T-0637 | `To Main 2` | passWords | pass button | W-030 |
| T-0638 | `End turn` | passWords | pass button | W-030 |
| T-0639 | `Over to ${other}` | passWords | pass button | W-030 |
| T-0640 | `Resolving. Nobody can respond.` | RESTING_WORDS | waiting | W-035 |
| T-0641 | `Main 1` | STEPS | pass button | W-030 |
| T-0642 | `Main 2` | STEPS | pass button | W-030 |
| T-0643 | `One moment` | waitingLine | waiting | W-035 |
| T-0644 | `Mulliganed ${timesWord(mulligans)}` | movesLine | waiting | W-035 |
| T-0645 | `Choosing their opening hand` | movesLine | waiting | W-035 |
| T-0646 | `${name}’s move` | movesLine | waiting | W-035 |
| T-0647 | `The other player’s move` | movesLine | waiting | W-035 |
| T-0648 | `Making a choice` | doingLine | waiting | W-035 |
| T-0649 | `Making a choice for ${owned("your ", top.name)}` | doingLine | waiting | W-035 |
| T-0650 | `: "their ", top.name)}` | doingLine | waiting | W-035 |
| T-0651 | `: "their"} turn` | stepLine | waiting | W-035 |
| T-0652 | `May respond to ${owned("your ", top.name)}` | whatTheyDo | waiting | W-035 |
| T-0653 | `Choosing attackers` | whatTheyDo | waiting | W-035 |
| T-0654 | `Choosing blockers` | whatTheyDo | waiting | W-035 |
| T-0655 | `${w.you ? "You" : w.name} had to draw from an empty library` | LOSS_WORDS | game over | W-054 |
| T-0656 | `${w.you ? "Your" :` | LOSS_WORDS | game over | W-054 |
| T-0657 | `${w.you ? "You" : w.name} got ten poison counters` | LOSS_WORDS | game over | W-054 |
| T-0658 | `${w.you ? "You" : w.name} took 21 damage from one commander` | LOSS_WORDS | game over | W-054 |
| T-0659 | `${w.you ? "You" : w.name} lost because of a card` | LOSS_WORDS | game over | W-054 |
| T-0660 | `${w.you ? "You" : w.name} lost because a card made ${w.you ? "your" : "their"} opponent win` | LOSS_WORDS | game over | W-054 |
| T-0661 | `Turn ${outcome.endedOnTurn}` | gameOverWords | game over | W-054 |
| T-0662 | `Game over` | gameOverWords | game over | W-054 |
| T-0663 | `The game stopped before it finished. Nobody won it.` | gameOverWords | game over | W-054 |
| T-0664 | `A draw` | gameOverWords | game over | W-054 |
| T-0665 | `Nobody won it` | gameOverWords | game over | W-054 |
| T-0666 | `Your opponent` | gameOverWords | game over | W-054 |
| T-0667 | `${nameOf(loser.seat)}life fell to ${loser.life}` | gameOverWords | game over | W-054 |
| T-0668 | `You conceded` | gameOverWords | game over | W-054 |
| T-0669 | `${board.players.find((p) => p.seat === outcome.concededSeat)?.name ?? "Your opponent"} conceded` | gameOverWords | game over | W-054 |
| T-0670 | `You won` | gameOverWords | game over | W-054 |

### `frontend/src/battlefield/thisTurn.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0671 | `Spells cast` | thisTurnRows | player status | W-046 to W-048 |
| T-0672 | `Life gained` | thisTurnRows | player status | W-046 to W-048 |
| T-0673 | `A permanent of ${mine ? "yours" : "theirs"} left the table` | thisTurnRows | player status | W-046 to W-048 |
| T-0674 | `a permanent of ${mine ? "yours" : "theirs"} left the battlefield` | thisTurnWords | player status | W-046 to W-048 |
| T-0675 | `${name} this turn: ${countWords(counts.spells, "spell")} cast, ${counts.lifeGained} life gained, and ${left}.` | thisTurnWords | player status | W-046 to W-048 |

### `frontend/src/battlefield/triggers.ts`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0676 | `Use ${trigger[1]}?` | confirmTitle | optional yes/no | W-010 |

### `frontend/src/battlefield/zoneTray.ts`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0677 | `You may play it` | zoneNotes | zone | W-062/W-072 |
| T-0678 | `Exiled by ${card.exiledBy}` | zoneNotes | zone | W-062/W-072 |
| T-0679 | `${counterName(c.name)} counter` | zoneNotes | zone | W-062/W-072 |

### `frontend/src/closeUp.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0824 | `no picture` | load | close-up | W-060 |

### `frontend/src/match.ts`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0831 | `You conceded. Ending the game…` | concessionText | error | W-078/W-052 |
| T-0832 | `You can concede once the game has begun. Before that, Abandon ends it with no winner.` | concessionText | error | W-078/W-052 |
| T-0833 | `The game is already over.` | concessionText | error | W-078/W-052 |
| T-0834 | `Only a player in this game can concede.` | concessionText | error | W-078/W-052 |
| T-0835 | `The game did not receive that. It may have stopped.` | concessionText | error | W-078/W-052 |
| T-0836 | `That concession was not accepted.` | concessionText | error | W-078/W-052 |
| T-0837 | `Ending the game: ${name} concedes.` | awayEndText | error | W-078/W-052 |
| T-0838 | `Ending the game.` | awayEndText | error | W-078/W-052 |
| T-0839 | `${name} is back, or hasn't been gone ${countWords(awayMinutes, "minute")} yet.` | awayEndText | error | W-078/W-052 |
| T-0840 | `The game did not receive that. It may have stopped.` | awayEndText | error | W-078/W-052 |
| T-0841 | `The game could not be ended that way.` | awayEndText | error | W-078/W-052 |
| T-0842 | `You can leave it from the game menu: Abandon match ends it with no winner.` | LEAVE_FROM_MENU | error | W-078/W-052 |
| T-0843 | `End the game` | awayEndReport | error | W-078/W-052 |
| T-0844 | `The game` | awayEndReport | error | W-078/W-052 |
| T-0845 | `The game is already over.` | awayEndReport | error | W-078/W-052 |
| T-0846 | `The game couldn't be ended.` | awayEndReport | error | W-078/W-052 |
| T-0847 | `The game moved on before that arrived. Have another look.` | refusalText | error | W-003 |
| T-0848 | `That was already answered.` | refusalText | error | W-003 |
| T-0849 | `There was nothing waiting for an answer.` | refusalText | error | W-003 |
| T-0850 | `That decision is not yours to make.` | refusalText | error | W-003 |
| T-0851 | `You can't skip this. The rules require a choice.` | refusalText | error | W-003 |
| T-0852 | `The game did not receive that. It may have stopped.` | refusalText | error | W-003 |
| T-0853 | `That question is answered from the list, not by searching.` | refusalText | error | W-003 |
| T-0854 | `The game is paused until everyone is back.` | refusalText | error | W-003 |
| T-0855 | `That answer was not accepted.` | refusalText | error | W-003 |
| T-0856 | `Seat ${seat}` | asPlayers | label | several |
| T-0857 | `Name a card` | asNameLayout | name a card | W-009 |

### `frontend/src/matchText.tsx`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0680 | `Start typing a card's name` | NameSearch | name a card | W-029 |
| T-0681 | `Matching names` | NameSearch | name a card | W-029 |
| T-0682 | `This name` | NameSearch | name a card | W-029 |
| T-0683 | `Showing ${results.options.length} of ${results.total.toLocaleString()} matches. Type more to narrow it down.` | NameSearch | name a card | W-029 |
| T-0684 | `Any of ${decision.optionCount.toLocaleString()} card names can go here. Type to search them.` | NameSearch | name a card | W-029 |
| T-0685 | `The server is being updated` | SERVER_UPDATE_TITLE | game over | W-054 |
| T-0686 | `This game couldn't be finished before the update. It isn't counted as a win or a loss. Your room is still here.` | SERVER_UPDATE_LINE | game over | W-054 |
| T-0687 | `${SERVER_UPDATE_TITLE}. ${SERVER_UPDATE_LINE}` | SERVER_UPDATE_WORDS | game over | W-054 |
| T-0688 | `The game stopped before it finished. Nobody won it.` | resultText | game over | W-054 |
| T-0689 | `The game is over.` | resultText | game over | W-054 |
| T-0690 | `on turn ${outcome.endedOnTurn}` | resultText | game over | W-054 |
| T-0691 | `The game was a draw${turn}.` | resultText | game over | W-054 |
| T-0692 | `The game ended without a result${turn}.` | resultText | game over | W-054 |
| T-0693 | `A player` | resultText | game over | W-054 |
| T-0694 | `${named(outcome.concededSeat) ?? "A player"} conceded${turn}. ${winner} won.` | resultText | game over | W-054 |
| T-0695 | `${winWords(winner, outcome.reason, turn)}.` | resultText | game over | W-054 |
| T-0696 | `You conceded${turn}. Your opponent won.` | resultText | game over | W-054 |
| T-0697 | `Your opponent conceded${turn}. You won.` | resultText | game over | W-054 |
| T-0698 | `${winWords(who, outcome.reason, turn)}.` | resultText | game over | W-054 |
| T-0699 | `Your opponent` | resultText | game over | W-054 |
| T-0700 | `Another player` | resultText | game over | W-054 |
| T-0701 | `Choose a target` | headingFor | question title | W-005/W-006 and others |
| T-0702 | `Choose a new target` | headingFor | question title | W-005/W-006 and others |
| T-0703 | `Choose which ability` | headingFor | question title | W-005/W-006 and others |
| T-0704 | `Choose which mana to make` | headingFor | question title | W-005/W-006 and others |
| T-0705 | `Pay the mana` | headingFor | question title | W-005/W-006 and others |
| T-0706 | `Discard a card` | headingFor | question title | W-005/W-006 and others |
| T-0707 | `Declare attackers` | headingFor | question title | W-005/W-006 and others |
| T-0708 | `Declare blockers` | headingFor | question title | W-005/W-006 and others |
| T-0709 | `Choose what to attack` | headingFor | question title | W-005/W-006 and others |
| T-0710 | `Choose what to block` | headingFor | question title | W-005/W-006 and others |
| T-0711 | `Assign combat damage` | headingFor | question title | W-005/W-006 and others |
| T-0712 | `Exert attackers` | headingFor | question title | W-005/W-006 and others |
| T-0713 | `Enlist attackers` | headingFor | question title | W-005/W-006 and others |
| T-0714 | `Reveal from your hand` | headingFor | question title | W-005/W-006 and others |
| T-0715 | `Choose a pile` | headingFor | question title | W-005/W-006 and others |
| T-0716 | `Choose what it gains` | headingFor | question title | W-005/W-006 and others |
| T-0717 | `Splice a card onto it?` | headingFor | question title | W-005/W-006 and others |
| T-0718 | `Choose a door` | headingFor | question title | W-005/W-006 and others |
| T-0719 | `Choose a card to discard` | headingFor | question title | W-005/W-006 and others |
| T-0720 | `Choose what resolves first` | headingFor | question title | W-005/W-006 and others |
| T-0721 | `Choose which effect applies` | headingFor | question title | W-005/W-006 and others |
| T-0722 | `Choose a kind of counter` | headingFor | question title | W-005/W-006 and others |
| T-0723 | `Choose a mode` | headingFor | question title | W-005/W-006 and others |
| T-0724 | `Choose how much` | headingFor | question title | W-005/W-006 and others |
| T-0725 | `Choose one` | headingFor | question title | W-005/W-006 and others |
| T-0726 | `Choose from these` | headingFor | question title | W-005/W-006 and others |
| T-0727 | `Choose what to sacrifice` | headingFor | question title | W-005/W-006 and others |
| T-0728 | `Choose what to destroy` | headingFor | question title | W-005/W-006 and others |
| T-0729 | `Put them in order` | headingFor | question title | W-005/W-006 and others |
| T-0730 | `Keep or mulligan` | headingFor | question title | W-005/W-006 and others |
| T-0731 | `Put a card back` | headingFor | question title | W-005/W-006 and others |
| T-0732 | `Play or draw` | headingFor | question title | W-005/W-006 and others |
| T-0733 | `Begin with it on the battlefield` | headingFor | question title | W-005/W-006 and others |
| T-0734 | `Choose a type` | headingFor | question title | W-005/W-006 and others |
| T-0735 | `Choose a color` | headingFor | question title | W-005/W-006 and others |
| T-0736 | `Choose the mana's colors` | headingFor | question title | W-005/W-006 and others |
| T-0737 | `Choose protection` | headingFor | question title | W-005/W-006 and others |
| T-0738 | `Name a card` | headingFor | question title | W-005/W-006 and others |
| T-0739 | `Call it` | headingFor | question title | W-005/W-006 and others |
| T-0740 | `Tap to help pay` | headingFor | question title | W-005/W-006 and others |
| T-0741 | `Choose a number` | headingFor | question title | W-005/W-006 and others |
| T-0742 | `Split it` | headingFor | question title | W-005/W-006 and others |
| T-0743 | `Choose what it does` | headingFor | question title | W-005/W-006 and others |
| T-0744 | `Top or bottom` | headingFor | question title | W-005/W-006 and others |
| T-0745 | `Choose where the counter goes` | headingFor | question title | W-005/W-006 and others |
| T-0746 | `Choose where to take a counter from` | headingFor | question title | W-005/W-006 and others |
| T-0747 | `Choose what to tap` | headingFor | question title | W-005/W-006 and others |
| T-0748 | `Choose what to pay with` | headingFor | question title | W-005/W-006 and others |
| T-0749 | `Pay it extra times?` | headingFor | question title | W-005/W-006 and others |
| T-0750 | `Choose what to discard` | headingFor | question title | W-005/W-006 and others |
| T-0751 | `Choose what to exile` | headingFor | question title | W-005/W-006 and others |
| T-0752 | `Choose what to return to hand` | headingFor | question title | W-005/W-006 and others |
| T-0753 | `Choose what to reveal` | headingFor | question title | W-005/W-006 and others |
| T-0754 | `Choose what to exert` | headingFor | question title | W-005/W-006 and others |
| T-0755 | `Choose what to behold` | headingFor | question title | W-005/W-006 and others |
| T-0756 | `Collect evidence` | headingFor | question title | W-005/W-006 and others |
| T-0757 | `Choose what to enlist` | headingFor | question title | W-005/W-006 and others |
| T-0758 | `Choose an opponent` | headingFor | question title | W-005/W-006 and others |
| T-0759 | `Choose what to put on top` | headingFor | question title | W-005/W-006 and others |
| T-0760 | `Choose what to untap` | headingFor | question title | W-005/W-006 and others |
| T-0761 | `Choose where to remove a counter` | headingFor | question title | W-005/W-006 and others |
| T-0762 | `Choose from exile` | headingFor | question title | W-005/W-006 and others |
| T-0763 | `Choose what to unattach` | headingFor | question title | W-005/W-006 and others |
| T-0764 | `Choose a spell to exile` | headingFor | question title | W-005/W-006 and others |
| T-0765 | `Choose how the coin lands` | headingFor | question title | W-005/W-006 and others |
| T-0766 | `Reroll dice` | headingFor | question title | W-005/W-006 and others |
| T-0767 | `Change a roll` | headingFor | question title | W-005/W-006 and others |
| T-0768 | `Ignore a roll` | headingFor | question title | W-005/W-006 and others |
| T-0769 | `Exchange a roll` | headingFor | question title | W-005/W-006 and others |
| T-0770 | `Power or toughness` | headingFor | question title | W-005/W-006 and others |
| T-0771 | `Choose a sector` | headingFor | question title | W-005/W-006 and others |
| T-0772 | `Choose a sprocket` | headingFor | question title | W-005/W-006 and others |
| T-0773 | `Crank Contraptions` | headingFor | question title | W-005/W-006 and others |
| T-0774 | `Divide the shield` | headingFor | question title | W-005/W-006 and others |
| T-0775 | `Pay an optional cost?` | headingFor | question title | W-005/W-006 and others |
| T-0776 | `Your move` | headingFor | question title | W-005/W-006 and others |
| T-0777 | `There is nothing you can do right now. Pass to go on.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0778 | `These are the legal targets. Cancel (or Esc) backs out.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0779 | `That card can do more than one thing. Cancel (or Esc) backs out.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0780 | `Tap a land or another mana source, or use mana you already made. Cancel (or Esc) takes back the whole spell.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0781 | `You are over your maximum hand size. This cannot be skipped.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0782 | `Choose attackers one at a time. Pass when you are done attacking.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0783 | `Choose blockers one at a time. Pass to take the damage.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0784 | `Assign the damage one point at a time. The game assigns none of it for you.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0785 | `Click each attacker to exert, one at a time. Pass when you are done.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0786 | `Click each attacker to enlist, one at a time. Pass when you are done.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0787 | `Each kind of counter does something different. You have to choose one.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0788 | `The card does the mode you pick. If you can pass, passing means no more modes.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0789 | `Only these can be chosen. The line above says why.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0790 | `A mulligan draws a new hand of seven. Each time, you put one more card back.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0791 | `These go to the bottom of your library. This cannot be skipped.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0792 | `On the play you are a turn ahead; on the draw you are a card ahead.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0793 | `These start the game on the battlefield. They aren't cast and cost nothing. Choose them one at a time in the order they happen, then pass when you have the ones you want.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0794 | `Choose one of these. None of them is a card on the board.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0795 | `You call it. The game flips it, and the result is announced.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0796 | `Pick them one by one, in order. You have to put them all in order.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0797 | `Pick them one at a time. The line above says how many more.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0798 | `It is your choice: click one of yours on the board.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0799 | `You pay for the number you choose. Bigger numbers appear when you have the mana for them.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0800 | `This is part of paying for what you are doing. Cancel (or Esc) backs out.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0801 | `Only you can see these cards. The line above says what to do with them.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0802 | `Each target gets at least one. What is left goes to the targets after this one.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0803 | `Choose one of these numbers. You have to choose.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0804 | `Each extra time costs more and does more. You can also choose None.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0805 | `Pick the cards to pay with. The line above says what happens if you do not pay.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0806 | `Pay it as you cast the spell, or choose No to cast it without.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0807 | `Choose one of these.` | hintFor | question hint | W-005/W-006/W-007/W-028 |
| T-0808 | `Pay optional costs?` | optionalCostTitle | optional yes/no | W-006 |
| T-0809 | `Back out. Nothing is spent.` | cancelWords | cancel | W-033 |
| T-0810 | `Cancel ${about.name}` | cancelWords | cancel | W-033 |
| T-0811 | `It goes back to your ${about.from ?? "hand"}. Nothing is spent.` | cancelWords | cancel | W-033 |
| T-0812 | `The ability is not used. Nothing is spent.` | cancelWords | cancel | W-033 |
| T-0813 | `The trigger does nothing.` | cancelWords | cancel | W-033 |
| T-0814 | `Nothing is done with ${about.name}.` | cancelWords | cancel | W-033 |
| T-0815 | `Click any creature, player or planeswalker.` | targetWords | target choice | W-005 |
| T-0816 | `Click a highlighted card.` | targetWords | target choice | W-005 |
| T-0817 | `Click ${count ? countWord(count) : article(noun)} ${noun}.` | targetWords | target choice | W-005 |
| T-0818 | `Click a highlighted card or player.` | targetWords | target choice | W-005 |
| T-0819 | `Don't ${title.charAt(0).toLowerCase()}${title.slice(1)}` | targetWords | target choice | W-005 |
| T-0820 | `Card name` | NameSearch | name a card | W-029 |
| T-0821 | `Searching…` | NameSearch | name a card | W-029 |
| T-0822 | `No card has that name.` | NameSearch | name a card | W-029 |

### `forge-worker/src/main/java/net/barnflix/proxic/worker/game/ActionReports.java`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0875 | `'s ability with` | abilityCounteredWords | event report | W-050 |
| T-0876 | `changed your` | retargetWords | event report | W-050 |
| T-0877 | `'s target to` | retargetWords | event report | W-050 |
| T-0878 | `You are` | controlWords | event report | W-050 |
| T-0879 | `playing your turn.` | controlWords | event report | W-050 |
| T-0880 | `next turn` | skipWords | event report | W-050 |
| T-0881 | `'s face-down card` | skipWords | event report | W-050 |
| T-0882 | `you skip your` | skipWords | event report | W-050 |
| T-0883 | `skips their` | skipWords | event report | W-050 |
| T-0884 | `ended the turn` | endTurnWords | event report | W-050 |
| T-0885 | `Your deck` | render | event report | W-050 |
| T-0886 | `library and found nothing` | sentence | event report | W-050 |
| T-0887 | `looked at` | sentence | event report | W-050 |
| T-0888 | `hand on top of` | sentence | event report | W-050 |
| T-0889 | `It has no cards.` | sentence | event report | W-050 |
| T-0890 | `hand. It has no cards.` | sentence | event report | W-050 |
| T-0891 | `hand and chose nothing.` | sentence | event report | W-050 |
| T-0892 | `hand and chose` | sentence | event report | W-050 |
| T-0893 | `to discard.` | sentence | event report | W-050 |
| T-0894 | `and drew` | sentence | event report | W-050 |
| T-0895 | `. It has no cards.` | sentence | event report | W-050 |
| T-0896 | `next turn.` | phasedWords | event report | W-050 |
| T-0897 | `phased out` | phasedWords | event report | W-050 |
| T-0898 | `couldn't pay` | unpaidSentence | event report | W-050 |
| T-0899 | `restarted the game. This is game` | restartWords | event report | W-050 |
| T-0900 | `Extra turn: this is` | extraTurnWords | event report | W-050 |
| T-0901 | `turn again.` | extraTurnWords | event report | W-050 |
| T-0902 | `Extra combat:` | extraCombatWords | event report | W-050 |
| T-0903 | `you attack` | extraCombatWords | event report | W-050 |
| T-0904 | `a new target` | targetWords | event report | W-050 |
| T-0905 | `onto the battlefield.` | handExileWords | event report | W-050 |
| T-0906 | `life can't change.` | lifeWords | event report | W-050 |
| T-0907 | `copy of` | fizzleSentence | event report | W-050 |
| T-0908 | `its targets were gone` | fizzleWhy | event report | W-050 |
| T-0909 | `its target was gone` | fizzleWhy | event report | W-050 |
| T-0910 | `its targets could no longer be chosen` | fizzleWhy | event report | W-050 |
| T-0911 | `its target could no longer be chosen` | fizzleWhy | event report | W-050 |
| T-0912 | `to the battlefield` | returned | event report | W-050 |
| T-0913 | `on top of` | returned | event report | W-050 |
| T-0914 | `on the bottom of` | returned | event report | W-050 |
| T-0915 | `on top of` | bounced | event report | W-050 |
| T-0916 | `on the bottom of` | bounced | event report | W-050 |
| T-0917 | `face down` | putting | event report | W-050 |
| T-0918 | `the rest` | putting | event report | W-050 |
| T-0919 | `the other card` | putting | event report | W-050 |
| T-0920 | `the other` | putting | event report | W-050 |
| T-0921 | `on the bottom` | putting | event report | W-050 |
| T-0922 | `the top card` | topCards | event report | W-050 |
| T-0923 | `the top` | topCards | event report | W-050 |
| T-0924 | `looked at` | reorderWords | event report | W-050 |
| T-0925 | `library and put` | reorderWords | event report | W-050 |
| T-0926 | `it back` | reorderWords | event report | W-050 |
| T-0927 | `them back in the order` | reorderWords | event report | W-050 |
| T-0928 | `them all` | allOf | event report | W-050 |
| T-0929 | `and kept` | scryWords | event report | W-050 |
| T-0930 | `on top.` | scryWords | event report | W-050 |
| T-0931 | `and put` | scryWords | event report | W-050 |
| T-0932 | `on the bottom.` | scryWords | event report | W-050 |
| T-0933 | `on top and putting` | scryWords | event report | W-050 |
| T-0934 | `and kept` | surveilWords | event report | W-050 |
| T-0935 | `on top.` | surveilWords | event report | W-050 |
| T-0936 | `and put` | surveilWords | event report | W-050 |
| T-0937 | `graveyard and keeping` | surveilWords | event report | W-050 |
| T-0938 | `countered a spell of` | counteredWords | event report | W-050 |
| T-0939 | `command zone` | zoneWords | event report | W-050 |
| T-0940 | `onto the battlefield` | placeWords | event report | W-050 |
| T-0941 | `into exile` | placeWords | event report | W-050 |
| T-0942 | `on top of` | placeWords | event report | W-050 |
| T-0943 | `on the bottom of` | placeWords | event report | W-050 |
| T-0944 | `copies of` | pluralName | event report | W-050 |
| T-0945 | `the other card` | hiddenWords | event report | W-050 |
| T-0946 | `the other` | hiddenWords | event report | W-050 |
| T-0947 | `another card` | hiddenWords | event report | W-050 |
| T-0948 | `other cards` | hiddenWords | event report | W-050 |
| T-1403 | `somewhere (used when the destination is unknown)` | placeWords | event report | W-050 |

### `forge-worker/src/main/java/net/barnflix/proxic/worker/game/Causes.java`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0949 | `'s trigger` | noteCounter | reveal | W-050 and counter tooltips |
| T-0950 | `'s ability` | noteCounter | reveal | W-050 and counter tooltips |
| T-0951 | `entered the battlefield` | noteCounter | reveal | W-050 and counter tooltips |
| T-0952 | `was cast` | noteCounter | reveal | W-050 and counter tooltips |
| T-0953 | `drew a card` | noteCounter | reveal | W-050 and counter tooltips |
| T-0954 | `Revealed by` | revealedBy | reveal | W-050 and counter tooltips |
| T-0955 | `Damage Source` | whyWords | reveal | W-050 and counter tooltips |
| T-0956 | `combat damage` | whyWords | reveal | W-050 and counter tooltips |
| T-0957 | `Removed from` | whyWords | reveal | W-050 and counter tooltips |
| T-0958 | `A counter was removed from` | whyWords | reveal | W-050 and counter tooltips |
| T-0959 | `counters were removed from` | whyWords | reveal | W-050 and counter tooltips |
| T-0960 | `unlocked a door of` | whyWords | reveal | W-050 and counter tooltips |
| T-0961 | `took the initiative` | whyWords | reveal | W-050 and counter tooltips |
| T-0962 | `became the monarch` | whyWords | reveal | W-050 and counter tooltips |
| T-0963 | `It is` | whyWords | reveal | W-050 and counter tooltips |
| T-0964 | `A player` | whyWords | reveal | W-050 and counter tooltips |
| T-0965 | `Zone Changer` | whyWords | reveal | W-050 and counter tooltips |

### `forge-worker/src/main/java/net/barnflix/proxic/worker/game/CombatChoices.java`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0966 | `Stop attacking with` | (top) | combat | W-032/W-007 |
| T-0967 | `All attack` | (top) | combat | W-032/W-007 |
| T-0968 | `Choose a creature to attack with, or pass to stop attacking.` | (top) | combat | W-032/W-007 |
| T-0969 | `That attack breaks a rule: a creature must attack, or one can't attack alone. Change your attackers.` | attacksAccepted | error | W-032 |
| T-0970 | `Not allowed:` | blockRefused | error | W-032 |
| T-0971 | `can't be blocked by` | blockRefused | error | W-032 |
| T-0972 | `just one creature` | blockRefused | error | W-032 |
| T-0973 | `What does` | chooseDefender | combat | W-032/W-007 |
| T-0974 | `Stop blocking with` | chooseDefender | combat | W-032/W-007 |
| T-0975 | `Choose a creature to block with, or pass to take the damage.` | chooseDefender | combat | W-032/W-007 |
| T-0976 | `What does` | chooseWhatToBlock | combat | W-032/W-007 |
| T-0977 | `You may assign CARDNAME's combat damage divided as you choose among` | chooseWhatToBlock | combat | W-032/W-007 |
| T-0978 | `damage so far` | assignByPoint | combat | W-032/W-007 |
| T-0979 | `Assign damage` | assignByPoint | combat | W-032/W-007 |
| T-1401 | `Not allowed: {attacker} can't be blocked by just one creature \| Not allowed: {the engine's own reason}` | blockRefused | error | W-032 red line |
| T-1402 | `That attack breaks a rule: a creature must attack, or one can't attack alone. Change your attackers.` | attacksAccepted | error | W-032 red line |

### `forge-worker/src/main/java/net/barnflix/proxic/worker/game/CostPicks.java`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0980 | `TO HAND` | (top) | cost payment | W-005/W-006/W-010/W-073 |
| T-0981 | `TO LIBRARY` | (top) | cost payment | W-005/W-006/W-010/W-073 |
| T-0982 | `TO GRAVEYARD` | (top) | cost payment | W-005/W-006/W-010/W-073 |

### `forge-worker/src/main/java/net/barnflix/proxic/worker/game/GameHost.java`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0983 | `'s trigger` | whereNow | label | stack |
| T-0984 | `'s ability` | whereNow | label | stack |

### `forge-worker/src/main/java/net/barnflix/proxic/worker/game/ManaPayment.java`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0985 | `Use {` | (top) | cost payment | W-005/W-006/W-010/W-073 |
| T-0986 | `Pay 2 life instead (you have` | (top) | cost payment | W-005/W-006/W-010/W-073 |

### `forge-worker/src/main/java/net/barnflix/proxic/worker/game/Marks.java`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0987 | `Protection from from` | (top) | board label | W-071 |
| T-0988 | `Protection from` | title | board label | W-071 |

### `forge-worker/src/main/java/net/barnflix/proxic/worker/game/MatchController.java`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-0989 | `Keep this hand` | mulliganKeepHand | opening hand | W-026 |
| T-0990 | `Begin the game with any of these on the battlefield? Choose them in the order they happen.` | chooseSaToActivateFromOpeningHand | opening hand | W-026 |
| T-0991 | `Any more?` | chooseSaToActivateFromOpeningHand | opening hand | W-026 |
| T-0992 | `chosen so far.` | chooseSaToActivateFromOpeningHand | opening hand | W-026 |
| T-0993 | `You won the die roll.` | chooseStartingPlayer | opening hand | W-026 |
| T-0994 | `You lost the last game.` | chooseStartingPlayer | opening hand | W-026 |
| T-0995 | `Play first` | chooseStartingPlayer | opening hand | W-026 |
| T-0996 | `Draw first` | chooseStartingPlayer | opening hand | W-026 |
| T-0997 | `Play first, or draw first?` | chooseStartingPlayer | opening hand | W-026 |
| T-0998 | `Who starts this game?` | chooseStartingPlayer | opening hand | W-026 |
| T-0999 | `Costs {` | currentCost | ability menu | W-058 |
| T-1000 | `Costs less` | currentCost | ability menu | W-058 |
| T-1001 | `Costs more` | currentCost | ability menu | W-058 |
| T-1002 | `Costs something different` | currentCost | ability menu | W-058 |
| T-1003 | `Change split` | chooseSpellAbilityToPlay | generic choice | W-006 |
| T-1004 | `this trigger` | payForTrigger | cost payment | W-005/W-006/W-010 |
| T-1005 | `Next, you'll pay its cost:` | targetPrompt | target choice | W-005/W-011 |
| T-1006 | `damage to deal to` | divide | distribution | W-019/W-006 |
| T-1007 | `damage to prevent to` | divide | distribution | W-019/W-006 |
| T-1008 | `counters to put on` | divide | distribution | W-019/W-006 |
| T-1009 | `to distribute to` | divide | distribution | W-019/W-006 |
| T-1010 | `Choose a mode for` | chooseModeForAbility | mode choice | W-025 |
| T-1011 | `Choose another mode for` | chooseModeForAbility | mode choice | W-025 |
| T-1012 | `Name a card` | nameLayout | name a card | W-009 |
| T-1013 | `Face-down card` | revealed | reveal | W-050 |
| T-1014 | `You are looking at` | revealedWords | reveal | W-050 |
| T-1015 | `or pass` | chooseEntities | generic choice | W-006 |
| T-1016 | `or pass` | pickSeveral | generic choice | W-006 |
| T-1017 | `up to` | choosePermanents | generic choice | W-006 |
| T-1018 | `Choose cards to pay with` | chooseCardsForCost | cost payment | W-005/W-006/W-010 |
| T-1019 | `Or pass and don't pay.` | chooseCardsForCost | cost payment | W-005/W-006/W-010 |
| T-1020 | `no cost` | chooseNumberForKeywordCost | cost payment | W-005/W-006/W-010 |
| T-1021 | `: how many times?` | chooseNumberForKeywordCost | cost payment | W-005/W-006/W-010 |
| T-1022 | `the spell` | specifyManaCombo | cost payment | W-005/W-006/W-010 |
| T-1023 | `Which target will you change?` | specifyManaCombo | cost payment | W-005/W-006/W-010 |
| T-1024 | `: which target will you change?` | specifyManaCombo | cost payment | W-005/W-006/W-010 |
| T-1025 | `Which applies first?` | chooseSingleStaticAbility | generic choice | W-006 |
| T-1026 | `Echo for` | payCostToPreventEffect | cost payment | W-005/W-006/W-010 |
| T-1027 | `is sacrificed.` | payCostToPreventEffect | cost payment | W-005/W-006/W-010 |
| T-1028 | `Cumulative upkeep for` | payCostToPreventEffect | cost payment | W-005/W-006/W-010 |
| T-1029 | `blocks: pay its cost, or pass and it doesn't block.` | payCombatCost | cost payment | W-005/W-006/W-010 |
| T-1030 | `attacks: pay its cost, or pass and it doesn't attack.` | payCombatCost | cost payment | W-005/W-006/W-010 |
| T-1031 | `Enlist with which attackers?` | enlistAttackers | combat | W-006 |
| T-1032 | `Each taps a creature you control that isn't attacking and adds its power until end of turn.` | enlistAttackers | combat | W-006 |
| T-1033 | `Exert which attackers?` | exertAttackers | combat | W-006 |
| T-1034 | `An exerted creature doesn't untap during your next untap step.` | exertAttackers | combat | W-006 |
| T-1035 | `Reveal a card from your hand.` | chooseCardsToRevealFromHand | generic choice | W-006 |
| T-1036 | `Reveal cards from your hand.` | chooseCardsToRevealFromHand | generic choice | W-006 |
| T-1037 | `Pile 1` | chooseCardsPile | pile choice | W-016/W-017 |
| T-1038 | `Pile 2` | chooseCardsPile | pile choice | W-016/W-017 |
| T-1039 | `choose a pile.` | chooseCardsPile | pile choice | W-016/W-017 |
| T-1040 | `choose what` | chooseKeywordForPump | generic choice | W-006 |
| T-1041 | `the spell` | chooseCardsForSplice | generic choice | W-006 |
| T-1042 | `Splice onto` | chooseCardsForSplice | generic choice | W-006 |
| T-1043 | `You pay each card's splice cost, and its effect is added; the card stays in your hand.` | chooseCardsForSplice | generic choice | W-006 |
| T-1044 | `choose one.` | chooseSingleCardState | generic choice | W-006 |
| T-1045 | `Choose Room to` | chooseSingleCardState | generic choice | W-006 |
| T-1046 | `choose a door to` | chooseSingleCardState | generic choice | W-006 |
| T-1047 | `up to one` | chooseCardsForEffectMultiple | generic choice | W-006 |
| T-1048 | `This spell` | choosePlayerToAssistPayment | cost payment | W-005/W-006/W-010 |
| T-1049 | `a spell` | helpPayForAssistSpell | cost payment | W-005/W-006/W-010 |
| T-1050 | `Your opponent` | helpPayForAssistSpell | cost payment | W-005/W-006/W-010 |
| T-1051 | `is casting` | helpPayForAssistSpell | cost payment | W-005/W-006/W-010 |
| T-1052 | `will you pay? (0 is none)` | helpPayForAssistSpell | cost payment | W-005/W-006/W-010 |
| T-1053 | `Assist: pay {` | helpPayForAssistSpell | cost payment | W-005/W-006/W-010 |
| T-1054 | `Top the bid?` | confirmBidAction | optional yes/no | W-010/W-006 |
| T-1055 | `bid is` | confirmBidAction | optional yes/no | W-010/W-006 |
| T-1056 | `Win the flip` | chooseFlipResult | dice | W-020 |
| T-1057 | `Lose the flip` | chooseFlipResult | dice | W-020 |
| T-1058 | `Coin flip` | chooseFlipResult | dice | W-020 |
| T-1059 | `You rolled` | chooseDiceToReroll | dice | W-020 |
| T-1060 | `. Choose dice to reroll` | chooseDiceToReroll | dice | W-020 |
| T-1061 | `You rolled` | chooseRollToModify | dice | W-020 |
| T-1062 | `. Choose a roll to change by one, or pass.` | chooseRollToModify | dice | W-020 |
| T-1063 | `You rolled` | chooseRollToIgnore | dice | W-020 |
| T-1064 | `. Choose a roll to ignore.` | chooseRollToIgnore | dice | W-020 |
| T-1065 | `Choose a roll to exchange with a creature's power or toughness, or pass.` | chooseRollToSwap | dice | W-020 |
| T-1066 | `Exchange the roll of` | chooseRollSwapValue | dice | W-020 |
| T-1067 | `)? Pass for neither.` | chooseRollSwapValue | dice | W-020 |
| T-1068 | `Choose a sector.` | chooseSector | sector, sprocket and crank | W-021 to W-023 |
| T-1069 | `to a sector.` | chooseSector | sector, sprocket and crank | W-021 to W-023 |
| T-1070 | `onto a sprocket.` | chooseSprocket | sector, sprocket and crank | W-021 to W-023 |
| T-1071 | `Crank which Contraptions on sprocket` | chooseContraptionsToCrank | sector, sprocket and crank | W-021 to W-023 |
| T-1072 | `The shield` | divideShield | distribution | W-019/W-006 |
| T-1073 | `damage. How much goes to` | divideShield | distribution | W-019/W-006 |
| T-1074 | `Once each turn, you may pay {1} to reroll one or more dice you rolled.` | divideShield | distribution | W-019/W-006 |
| T-1075 | `After you roll a die, you may remove a +1/+1 counter from Xenosquirrels. If you` | divideShield | distribution | W-019/W-006 |
| T-1076 | `After you roll a die, you may pay 1 life. If you do, increase or` | divideShield | distribution | W-019/W-006 |
| T-1077 | `decrease the result by 1. Do this only once each turn.` | divideShield | distribution | W-019/W-006 |
| T-1078 | `on the top or the bottom of your library?` | willPutCardOnTop | ordering | W-013/W-014 |
| T-1079 | `Keep it on top` | knownOnTop | ordering | W-013/W-014 |
| T-1080 | `Put it into your graveyard` | knownOnTop | ordering | W-013/W-014 |
| T-1081 | `Surveil 1: keep` | knownOnTop | ordering | W-013/W-014 |
| T-1082 | `on top of your library, or put it into your graveyard?` | knownOnTop | ordering | W-013/W-014 |
| T-1083 | `then Done` | knownOnTop | ordering | W-013/W-014 |
| T-1084 | `Which goes on top of your library` | knownOnTop | ordering | W-013/W-014 |
| T-1085 | `your hand` | chooseCardsToDiscardFrom | discard | W-006/W-015 |
| T-1086 | `'s hand` | chooseCardsToDiscardFrom | discard | W-006/W-015 |
| T-1087 | `Discard up to` | chooseCardsToDiscardFrom | discard | W-006/W-015 |
| T-1088 | `Pay any optional costs for` | chooseOptionalCosts | optional yes/no | W-010/W-006 |
| T-1089 | `Delve: exile cards from your graveyard, each paying {1}.` | chooseCardsToDelve | cost payment | W-005/W-006/W-010 |
| T-1090 | `an artifact or creature` | chooseCardsForConvokeOrImprovise | cost payment | W-005/W-006/W-010 |
| T-1091 | `a creature` | chooseCardsForConvokeOrImprovise | cost payment | W-005/W-006/W-010 |
| T-1092 | `an artifact` | chooseCardsForConvokeOrImprovise | cost payment | W-005/W-006/W-010 |
| T-1093 | `to tap for` | chooseCardsForConvokeOrImprovise | cost payment | W-005/W-006/W-010 |
| T-1094 | `. Still owed:` | chooseCardsForConvokeOrImprovise | cost payment | W-005/W-006/W-010 |
| T-1095 | `Which color does` | chooseCardsForConvokeOrImprovise | cost payment | W-005/W-006/W-010 |
| T-1096 | `pay for` | chooseCardsForConvokeOrImprovise | cost payment | W-005/W-006/W-010 |
| T-1097 | `at the very bottom` | orderMoveToZoneList | ordering | W-013/W-014 |
| T-1098 | `Which card do you want to draw` | orderPrompt | ordering | W-013/W-014 |
| T-1099 | `at the very bottom` | orderPrompt | ordering | W-013/W-014 |
| T-1100 | `Which goes at the very bottom of` | orderPrompt | ordering | W-013/W-014 |
| T-1101 | `Which goes next, above it?` | orderPrompt | ordering | W-013/W-014 |
| T-1102 | `Which goes` | orderPrompt | ordering | W-013/W-014 |
| T-1103 | `closest to the top` | endDescription | ordering | W-013/W-014 |
| T-1104 | `closest to the bottom` | endDescription | ordering | W-013/W-014 |
| T-1105 | `Choose a` | chooseSomeType | generic choice | W-006 |
| T-1106 | `choose the new` | chooseSomeType | generic choice | W-006 |
| T-1107 | `type to put in its place.` | chooseSomeType | generic choice | W-006 |
| T-1108 | `choose the` | chooseSomeType | generic choice | W-006 |
| T-1109 | `type to replace.` | chooseSomeType | generic choice | W-006 |
| T-1110 | `Protection from what?` | chooseProtectionType | generic choice | W-006 |
| T-1111 | `can't be named here. Try another card.` | nameRefused | name a card | W-009 |
| T-1112 | `Call the coin.` | labelOf | optional yes/no | W-010/W-006 |
| T-1113 | `Tap or untap?` | labelOf | optional yes/no | W-010/W-006 |
| T-1114 | `Play or draw?` | labelOf | optional yes/no | W-010/W-006 |
| T-1115 | `Odds or evens?` | labelOf | optional yes/no | W-010/W-006 |
| T-1116 | `Untap, or leave it tapped?` | labelOf | optional yes/no | W-010/W-006 |
| T-1117 | `Left or right?` | labelOf | optional yes/no | W-010/W-006 |
| T-1118 | `Add or remove?` | labelOf | optional yes/no | W-010/W-006 |
| T-1119 | `Increase or decrease?` | labelOf | optional yes/no | W-010/W-006 |
| T-1120 | `Leave it tapped` | secondOf | optional yes/no | W-010/W-006 |
| T-1121 | `'s triggered ability?` | confirmTrigger | optional yes/no | W-010/W-006 |
| T-1122 | `Play it as your land` | usesFor | ability menu | W-058 |
| T-1123 | `It comes in tapped.` | usesFor | ability menu | W-058 |
| T-1124 | `Cast it` | usesFor | ability menu | W-058 |
| T-1125 | `Play it as your land` | missingPlays | ability menu | W-058 |
| T-1126 | `Cast it` | missingPlays | ability menu | W-058 |
| T-1127 | `CARDNAME enters tapped.` | entersTapped | ability menu | W-058 |
| T-1128 | `from the top of your library` | actionWords | ability menu | W-058 |
| T-1129 | `from exile` | actionWords | ability menu | W-058 |
| T-1130 | `from your graveyard` | actionWords | ability menu | W-058 |
| T-1131 | `Play this land` | actionWords | ability menu | W-058 |
| T-1132 | `Cast it` | actionWords | ability menu | W-058 |
| T-1133 | `Keep this hand of` | keepWords | opening hand | W-026 |
| T-1134 | `, or mulligan?` | keepWords | opening hand | W-026 |
| T-1135 | `Choose a card to put on the bottom (` | tuckWords | opening hand | W-026 |
| T-1136 | `New target for` | newTargetWords | target choice | W-005/W-011 |
| T-1137 | `the copy of` | newTargetWords | target choice | W-005/W-011 |
| T-1138 | `Or pass to keep its targets.` | newTargetWords | target choice | W-005/W-011 |
| T-1139 | `A spell on the stack` | onStackWords | target choice | W-005/W-011 |
| T-1140 | `An ability on the stack` | onStackWords | target choice | W-005/W-011 |
| T-1141 | `on the stack` | onStackWords | target choice | W-005/W-011 |
| T-1142 | `'s ability` | onStackWords | target choice | W-005/W-011 |
| T-1143 | `How much damage goes to` | divideWords | distribution | W-019/W-006 |
| T-1144 | `How much damage do you prevent for` | divideWords | distribution | W-019/W-006 |
| T-1145 | `How many counters go on` | divideWords | distribution | W-019/W-006 |
| T-1146 | `How much goes to` | divideWords | distribution | W-019/W-006 |
| T-1147 | `Which color` | manaComboWords | cost payment | W-005/W-006/W-010 |
| T-1148 | `of mana` | manaComboWords | cost payment | W-005/W-006/W-010 |
| T-1149 | `: which color?` | manaComboWords | cost payment | W-005/W-006/W-010 |
| T-1150 | `Ante isn't played, so every copy of` | anteWords | reveal | W-050 |
| T-1151 | `was taken out of your deck.` | anteWords | reveal | W-050 |
| T-1152 | `a player's` | tellRevealed | reveal | W-050 |
| T-1153 | `opening hand` | tellRevealed | reveal | W-050 |
| T-1154 | `A player` | toldValue | event report | W-050 |
| T-1155 | `flipped a coin and` | toldValue | event report | W-050 |
| T-1156 | `effect's value for` | toldValue | event report | W-050 |
| T-1157 | `won the flip.` | valueWords | event report | W-050 |
| T-1158 | `lost the flip.` | valueWords | event report | W-050 |
| T-1159 | `the first pile` | valueWords | event report | W-050 |
| T-1160 | `the second pile` | valueWords | event report | W-050 |
| T-1161 | `raised the bid to` | valueWords | event report | W-050 |
| T-1162 | `voted for` | valueWords | event report | W-050 |
| T-1163 | `Votes so far:` | valueWords | event report | W-050 |
| T-1164 | `revealed the opponent` | valueWords | event report | W-050 |
| T-1388 | `Mulligan` | labels (mulliganKeepHand) | opening hand | W-026 |
| T-1389 | `Cancel` | labels | cancel | W-005 listed target cancel |
| T-1390 | `Yes, {question in lower case} \| Yes: {question}` | askYesNo / yesLabel | optional yes/no | W-010 (read by confirmTitle) |
| T-1391 | `No` | labels | optional yes/no | W-010 |
| T-1392 | `Heads \| Tails \| Win the flip \| Lose the flip` | chooseFlipResult | dice | W-006 |
| T-1393 | `Top \| Bottom` | willPutCardOnTop | ordering | W-006 |
| T-1396 | `{title} ({n} more needed) \| {title} (up to {n} more, or pass) \| ... then Done` | pickSeveral | generic choice | W-006/W-015 |
| T-1397 | `New target for [the copy of ]{card}... Or pass to keep its targets.` | newTargetWords | target choice | W-005 |
| T-1398 | `Echo for {card}: pay it, or pass and {card} is sacrificed. \| Cumulative upkeep for {card}: pay all of it, or pass and {card} is sacrificed.` | payCostToPreventEffect | cost payment | W-005 |
| T-1399 | `{name} blocks: pay its cost, or pass and it doesn't block. \| {name} attacks: pay its cost, or pass and it doesn't attack.` | payCombatCost | cost payment | W-005 |
| T-1400 | `You rolled {list}. Choose dice to reroll, or pass. \| ... ({list} chosen), or pass when done.` | chooseDiceToReroll | dice | W-020 (the window writes its own title) |

### `forge-worker/src/main/java/net/barnflix/proxic/worker/game/MatchCostDecision.java`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-1165 | `on which` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1166 | `Remove all` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1167 | `counters from` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1168 | `: from which permanent?` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1169 | `Exile all` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1170 | `from your hand.` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1171 | `you control.` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1172 | `have that player draw` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1173 | `? It doesn't untap during your next untap step.` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1174 | `Behold and exile` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1175 | `Collect evidence` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1176 | `, or choose Done.` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1177 | `on a creature you control.` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1178 | `damage to you?` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1179 | `enlists: tap a creature that isn't attacking, and add its power.` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1180 | `Forage by sacrificing a Food? (Or pass to exile three cards from your` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1181 | `Forage: sacrifice a Food.` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1182 | `Forage: exile three cards from your graveyard.` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1183 | `on top of your library?` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1184 | `from your` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1185 | `on top of your library.` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1186 | `Which kind of counter do you remove from` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1187 | `from exile into` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1188 | `its owner's graveyard.` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1189 | `their owners' graveyards.` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1190 | `Exile a spell from the stack (` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1191 | `more): which one?` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1192 | `Gain control of` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1193 | `to its owner's hand?` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1194 | `to its owner's hand.` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1195 | `to their owners' hands.` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1196 | `creatures with total power` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1197 | `Tap any number of` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1198 | `so far), or choose Done.` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1199 | `energy? You have` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1200 | `life? You have` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1201 | `to pay its cost.` | pickCards | cost payment | W-005/W-006/W-010/W-073 |
| T-1202 | `Which kind of counter do you remove?` | counterTable | cost payment | W-005/W-006/W-010/W-073 |
| T-1203 | `How many` | counterTable | cost payment | W-005/W-006/W-010/W-073 |
| T-1204 | `counters do you remove?` | counterTable | cost payment | W-005/W-006/W-010/W-073 |
| T-1205 | `Discard your hand (` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1206 | `Discard a card with a name not yet discarded (` | visit | cost payment | W-005/W-006/W-010/W-073 |
| T-1207 | `Pay the cost` | confirm | cost payment | W-005/W-006/W-010/W-073 |
| T-1394 | `Done` | pick | cost payment | W-005/W-006 |
| T-1395 | `Pay the cost` | confirm | cost payment | W-010 |

### `forge-worker/src/main/java/net/barnflix/proxic/worker/game/NotChosen.java`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-1208 | `can't be chosen` | (top) | error (why not) | W-058/W-015/W-036 |
| T-1209 | `a land` | reason | error (why not) | W-058/W-015/W-036 |
| T-1210 | `mana value` | reason | error (why not) | W-058/W-015/W-036 |
| T-1211 | `a creature` | reason | error (why not) | W-058/W-015/W-036 |
| T-1212 | `an artifact` | reason | error (why not) | W-058/W-015/W-036 |
| T-1213 | `an enchantment` | reason | error (why not) | W-058/W-015/W-036 |
| T-1214 | `a planeswalker` | reason | error (why not) | W-058/W-015/W-036 |
| T-1215 | `an instant` | reason | error (why not) | W-058/W-015/W-036 |
| T-1216 | `a sorcery` | reason | error (why not) | W-058/W-015/W-036 |
| T-1217 | `a basic land` | reason | error (why not) | W-058/W-015/W-036 |
| T-1218 | `not a creature` | baseWords | error (why not) | W-058/W-015/W-036 |
| T-1219 | `not a land` | baseWords | error (why not) | W-058/W-015/W-036 |
| T-1220 | `not an artifact` | baseWords | error (why not) | W-058/W-015/W-036 |
| T-1221 | `not an enchantment` | baseWords | error (why not) | W-058/W-015/W-036 |
| T-1222 | `not an instant` | baseWords | error (why not) | W-058/W-015/W-036 |
| T-1223 | `not a sorcery` | baseWords | error (why not) | W-058/W-015/W-036 |
| T-1224 | `not a planeswalker` | baseWords | error (why not) | W-058/W-015/W-036 |

### `forge-worker/src/main/java/net/barnflix/proxic/worker/game/PlainWords.java`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-1225 | `you control` | (top) | label | several |
| T-1226 | `you own` | (top) | label | several |
| T-1227 | `an opponent controls` | (top) | label | several |
| T-1228 | `an opponent owns` | (top) | label | several |
| T-1229 | `you don't control` | (top) | label | several |
| T-1230 | `mana value` | say | label | several |
| T-1231 | `or less` | say | label | several |
| T-1232 | `less than` | say | label | several |
| T-1233 | `or greater` | say | label | several |
| T-1234 | `greater than` | say | label | several |
| T-1235 | `Cast it without paying its mana cost` | insteadOf | cost payment | W-005/W-010 |
| T-1236 | `Cast it without paying` | insteadOf | cost payment | W-005/W-010 |
| T-1237 | `instead of paying` | insteadOf | cost payment | W-005/W-010 |
| T-1238 | `instead of paying its mana cost` | insteadOf | cost payment | W-005/W-010 |
| T-1239 | `You won't have it as a land.` | discardLine | ability menu | W-058 |
| T-1240 | `You won't cast it.` | discardLine | ability menu | W-058 |
| T-1241 | `. Then` | discardLine | ability menu | W-058 |
| T-1242 | `Cycle it instead` | discardTitle | ability menu | W-058 |
| T-1243 | `cycle it instead` | discardTitle | ability menu | W-058 |
| T-1244 | `Cycle it for a card instead` | discardTitle | ability menu | W-058 |
| T-1245 | `Use this` | discardTitle | ability menu | W-058 |
| T-1246 | `a card` | revealSaid | reveal | W-050 |
| T-1247 | `from their` | revealSaid | reveal | W-050 |
| T-1248 | `the coin flip.` | forgeWords | engine text rewrite | question prompts |
| T-1249 | `Choose a card to put into your hand.` | forgeWords | engine text rewrite | question prompts |
| T-1250 | `Select Mana to Produce` | forgeWords | engine text rewrite | question prompts |
| T-1251 | `Choose which mana to make` | forgeWords | engine text rewrite | question prompts |
| T-1252 | `Choose card to meld with` | forgeWords | engine text rewrite | question prompts |
| T-1253 | `Choose a card to meld with.` | forgeWords | engine text rewrite | question prompts |
| T-1254 | `Choose which creature to be the top` | forgeWords | engine text rewrite | question prompts |
| T-1255 | `Which creature goes on top?` | forgeWords | engine text rewrite | question prompts |
| T-1256 | `Choose a card` | forgeWords | engine text rewrite | question prompts |
| T-1257 | `Choose a source` | forgeWords | engine text rewrite | question prompts |
| T-1258 | `Choose a creature` | forgeWords | engine text rewrite | question prompts |
| T-1259 | `Choose a player` | forgeWords | engine text rewrite | question prompts |
| T-1260 | `Select counter type` | forgeWords | engine text rewrite | question prompts |
| T-1261 | `Choose a kind of counter to put on` | forgeWords | engine text rewrite | question prompts |
| T-1262 | `Choose a card to change the roll of` | forgeWords | engine text rewrite | question prompts |
| T-1263 | `Choose a creature to swap its power or toughness with the roll of` | forgeWords | engine text rewrite | question prompts |
| T-1264 | `Change the target of` | forgeWords | engine text rewrite | question prompts |
| T-1265 | `Stop searching? You can still choose` | forgeWords | engine text rewrite | question prompts |
| T-1266 | `creature with` | forgeWords | engine text rewrite | question prompts |
| T-1267 | `until end of turn?` | forgeWords | engine text rewrite | question prompts |
| T-1268 | `spell from the stack` | brokenEnglish | label | several |
| T-1269 | `Looking at` | revealTitle | reveal | W-050 |
| T-1270 | `transformed cards` | revealTitle | reveal | W-050 |
| T-1271 | `revealed cards from` | revealTitle | reveal | W-050 |
| T-1272 | `picked cards from` | revealTitle | reveal | W-050 |
| T-1273 | `is suspended` | revealTitle | reveal | W-050 |
| T-1274 | `time counter` | revealTitle | reveal | W-050 |
| T-1275 | `goes to your graveyard` | payFor | cost payment | W-005/W-010 |
| T-1276 | `and you` | payFor | cost payment | W-005/W-010 |
| T-1277 | `to cycle` | payFor | cost payment | W-005/W-010 |
| T-1278 | `to equip a creature with` | payFor | cost payment | W-005/W-010 |
| T-1279 | `to use` | payFor | cost payment | W-005/W-010 |
| T-1280 | `'s ability` | payFor | cost payment | W-005/W-010 |
| T-1281 | `to cast` | revealWhy | reveal | W-050 |
| T-1282 | `instead of` | revealWhy | reveal | W-050 |
| T-1283 | `to pay for` | revealWhy | reveal | W-050 |
| T-1284 | `trampled over.` | trampleKept | event report | W-050 |

### `forge-worker/src/main/java/net/barnflix/proxic/worker/game/PlayLog.java`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-1285 | `Before the game` | stepOf | log | W-077 |
| T-1286 | `Main 1` | stepOf | log | W-077 |
| T-1287 | `Main 2` | stepOf | log | W-077 |
| T-1288 | `on a` | rolledWords | log | W-077 |
| T-1289 | `them all` | lookedWords | log | W-077 |
| T-1290 | `and kept` | lookedWords | log | W-077 |
| T-1291 | `on top` | lookedWords | log | W-077 |
| T-1292 | `and put` | lookedWords | log | W-077 |
| T-1293 | `on top and putting` | lookedWords | log | W-077 |
| T-1294 | `a card` | settleLast | log | W-077 |
| T-1295 | `into their hand from their library` | settleLast | log | W-077 |
| T-1296 | `And one more thing happened` | flush | log | W-077 |
| T-1297 | `more things happened` | flush | log | W-077 |
| T-1298 | `Shown to you` | shown | log | W-077 |
| T-1299 | `a card` | shown | log | W-077 |
| T-1300 | `a card` | rolled | log | W-077 |
| T-1301 | `The game restarted` | handle | log | W-077 |
| T-1302 | `took a mulligan` | handle | log | W-077 |
| T-1303 | `a poison counter` | handle | log | W-077 |
| T-1304 | `poison counters` | handle | log | W-077 |
| T-1305 | `on the bottom` | handle | log | W-077 |
| T-1306 | `into their graveyard` | handle | log | W-077 |
| T-1307 | `a land` | landPlayed | log | W-077 |
| T-1308 | `a spell` | cast | log | W-077 |
| T-1309 | `a card` | cast | log | W-077 |
| T-1310 | `'s ability triggered` | cast | log | W-077 |
| T-1311 | `'s ability` | cast | log | W-077 |
| T-1312 | `'s copy of` | fizzled | log | W-077 |
| T-1313 | `gains control of` | controlGained | log | W-077 |
| T-1314 | `a card` | controlGained | log | W-077 |
| T-1315 | `until the end of the turn` | controlUntil | log | W-077 |
| T-1316 | `a permanent` | attacked | log | W-077 |
| T-1317 | `did not block` | blocked | log | W-077 |
| T-1318 | `damage to` | damage | log | W-077 |
| T-1319 | `was destroyed` | moved | log | W-077 |
| T-1320 | `were destroyed` | moved | log | W-077 |
| T-1321 | `was put into` | moved | log | W-077 |
| T-1322 | `were put into` | moved | log | W-077 |
| T-1323 | `'s graveyard` | moved | log | W-077 |
| T-1324 | `was exiled` | moved | log | W-077 |
| T-1325 | `were exiled` | moved | log | W-077 |
| T-1326 | `returned to` | moved | log | W-077 |
| T-1327 | `'s hand` | moved | log | W-077 |
| T-1328 | `'s library` | moved | log | W-077 |
| T-1329 | `was countered` | moved | log | W-077 |
| T-1330 | `were countered` | moved | log | W-077 |
| T-1331 | `was countered and exiled` | moved | log | W-077 |
| T-1332 | `were countered and exiled` | moved | log | W-077 |
| T-1333 | `went from` | moved | log | W-077 |
| T-1334 | `'s hand to their graveyard` | moved | log | W-077 |
| T-1335 | `onto the battlefield` | moved | log | W-077 |
| T-1336 | `from their hand` | moved | log | W-077 |
| T-1337 | `a card` | moved | log | W-077 |
| T-1338 | `from their hand into their library` | moved | log | W-077 |
| T-1339 | `'s library to their graveyard` | moved | log | W-077 |
| T-1340 | `was put onto the battlefield from` | moved | log | W-077 |
| T-1341 | `were put onto the battlefield from` | moved | log | W-077 |
| T-1342 | `was exiled from` | moved | log | W-077 |
| T-1343 | `were exiled from` | moved | log | W-077 |
| T-1344 | `'s hand from their graveyard` | moved | log | W-077 |
| T-1345 | `returned to the battlefield` | moved | log | W-077 |
| T-1346 | `returned to the battlefield from exile` | moved | log | W-077 |
| T-1347 | `'s hand from exile` | moved | log | W-077 |
| T-1348 | `'s hand` | handExile | log | W-077 |
| T-1349 | `a card` | lead | log | W-077 |
| T-1350 | `a card` | tail | log | W-077 |

### `forge-worker/src/main/java/net/barnflix/proxic/worker/game/PriorityStops.java`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-1351 | `No lands` | nothingToPlay | error (why not) | W-058/W-015/W-036 |
| T-1352 | `no land in hand` | nothingToPlay | error (why not) | W-058/W-015/W-036 |
| T-1353 | `a land already played this turn` | nothingToPlay | error (why not) | W-058/W-015/W-036 |
| T-1354 | `no land you can play` | nothingToPlay | error (why not) | W-058/W-015/W-036 |

### `forge-worker/src/main/java/net/barnflix/proxic/worker/game/Skips.java`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-1355 | `untap step` | stepWords | event report | W-050 |
| T-1356 | `draw step` | stepWords | event report | W-050 |
| T-1357 | `main phase` | stepWords | event report | W-050 |
| T-1358 | `end step` | stepWords | event report | W-050 |
| T-1359 | `cleanup step` | stepWords | event report | W-050 |
| T-1360 | `declare attackers step` | stepWords | event report | W-050 |
| T-1361 | `declare blockers step` | stepWords | event report | W-050 |
| T-1362 | `combat damage step` | stepWords | event report | W-050 |
| T-1363 | `end of combat step` | stepWords | event report | W-050 |

### `forge-worker/src/main/java/net/barnflix/proxic/worker/game/ViewerSnapshot.java`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-1364 | `city's blessing` | of | board label | W-071 |
| T-1365 | `Face-down spell` | of | board label | W-071 |
| T-1366 | `Protection from from` | combatOf | board label | W-071 |
| T-1367 | `Protection from` | describe | board label | W-071 |

### `forge-worker/src/main/java/net/barnflix/proxic/worker/game/WhyNot.java`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-1368 | `It's tapped, so it can't attack.` | attack | error (why not) | W-058/W-015/W-036 |
| T-1369 | `It came in this turn, so it can't attack yet.` | attack | error (why not) | W-058/W-015/W-036 |
| T-1370 | `It has defender, so it can't attack.` | attack | error (why not) | W-058/W-015/W-036 |
| T-1371 | `It can't attack right now.` | attack | error (why not) | W-058/W-015/W-036 |
| T-1372 | `It's tapped, so it can't block.` | block | error (why not) | W-058/W-015/W-036 |
| T-1373 | `It can't block any of the attackers.` | block | error (why not) | W-058/W-015/W-036 |
| T-1374 | `Only once each turn, and you've used it.` | ability | error (why not) | W-058/W-015/W-036 |
| T-1375 | `Only in your main phase, with nothing on the stack.` | ability | error (why not) | W-058/W-015/W-036 |
| T-1376 | `It's tapped.` | ability | error (why not) | W-058/W-015/W-036 |
| T-1377 | `It came in this turn, so it can't tap yet.` | ability | error (why not) | W-058/W-015/W-036 |
| T-1378 | `It can't be used right now.` | ability | error (why not) | W-058/W-015/W-036 |
| T-1379 | `There's nothing it can target right now.` | noTarget | error (why not) | W-058/W-015/W-036 |
| T-1380 | `Select target` | noTargetWords | error (why not) | W-058/W-015/W-036 |
| T-1381 | `There's no` | noTargetWords | error (why not) | W-058/W-015/W-036 |
| T-1382 | `to target.` | noTargetWords | error (why not) | W-058/W-015/W-036 |
| T-1383 | `You've already played a land this turn.` | play | error (why not) | W-058/W-015/W-036 |
| T-1384 | `Lands are played in your main phase, with nothing on the stack.` | play | error (why not) | W-058/W-015/W-036 |
| T-1385 | `It can't be played right now.` | play | error (why not) | W-058/W-015/W-036 |
| T-1386 | `Only in your main phase, with nothing on the stack.` | play | error (why not) | W-058/W-015/W-036 |
| T-1387 | `It can't be cast right now.` | play | error (why not) | W-058/W-015/W-036 |

### `server/src/main/kotlin/net/barnflix/proxic/match/AskingWords.kt`

| Id | Text | Function or component | Group | Shown in |
|---|---|---|---|---|
| T-1404 | `Splitting the cards` | doingWord | waiting | W-035 |
| T-1405 | `Choosing a pile` | doingWord | waiting | W-035 |
| T-1406 | `Choosing attackers` | doingWord | waiting | W-035 |
| T-1407 | `Choosing blockers` | doingWord | waiting | W-035 |
| T-1408 | `Choosing a sector` | doingWord | waiting | W-035 |
| T-1409 | `Choosing a dungeon` | doingWord | waiting | W-035 |
| T-1410 | `Choosing what to sacrifice` | doingWord | waiting | W-035 |
| T-1411 | `Choosing what to sacrifice · you choose next` | doingWord | waiting | W-035 |
| T-1412 | `Choosing from your hand` | doingWord | waiting | W-035 |
| T-1413 | `Choosing` | doingWord | waiting | W-035 |

## 4. Findings

Recorded against the master prompt's sections 5 to 8A. No designs are proposed.

| Id | Finding | What was seen | Evidence (file and name) | Who it affects | Severity | Why | Label |
|---|---|---|---|---|---|---|---|
| F-WIN-01 | Things that ask or tell use at least nine different frames | Question windows share two frames (Bubble, Tray). Everything else has its own: the report window (gs-reveal), the opening hand (gs-opening), the old question bar (gs-question), the result window (gs-over), the ability menu (gs-popup), the close-ups (gs-inspect), the zone viewer (gs-ztray), the status list, and the table notices (site notice cards). The away and pause windows copy the Bubble's class names by hand instead of using it. | GameWindow.tsx Bubble and Tray; RevealTray.tsx RevealTray; OpeningHand.tsx OpeningHand; GameScreen.tsx QuestionBar, ResultBanner, ActionPopup, Inspect, StackInspect, ZoneViewer; StatusTray.tsx StatusList; AwayWindow.tsx AwayWindow; pause.tsx PauseWindow; NoticeStack.tsx NoticeCard | Both players | high | Same purpose, different anatomy: the core of what the standard has to settle. | SOURCE |
| F-WIN-02 | The 'no' button has at least twelve different words | For equivalent ways of declining or finishing: Pass, No, Skip, Cancel, Done, 'Done with no target', 'Don't deal 1 damage', 'Find nothing', 'Keep them', 'Don't swap', 'Don't crank', 'Hide the list', 'Keep waiting', 'Any order'. The worker's prompts often say 'or pass' or 'pass when done' while the button on screen reads Done, No or 'Find nothing'. | GameScreen.tsx passWordFor; QuestionWindows.tsx PassButton, DoneButton, TableQuestionWindow (decline); TriggerWindows.tsx ConfirmWindow; CardTrays.tsx HiddenZoneTray, OrderCardsTray; DiceWindows.tsx diceWords, CrankWindow; MatchController.java pickSeveral, chooseDiceToReroll, newTargetWords, payCostToPreventEffect; MatchCostDecision.java visit (', or choose Done.') | Actor | high | The prompt can name a button that is not on the screen; equivalent choices read differently from card to card. | SOURCE + RUN (search for 'or pass') |
| F-WIN-03 | Engine text still reaches the player in several places | Passed through with only light cleaning: the engine's reason after 'Not allowed:' when a block is refused; the engine's message as the prompt of confirmAction, confirmReplacementEffect and confirmStaticApplication; titles of 'choose' questions that PlainWords.forgeWords does not recognise; mode texts; replacement-effect labels; counter type names; stack descriptions; the 'Type line' on 'Cast it' rows; an unusual win reason shown as '{who} won: {engine text}'; told values that fall to the engine's notification text; trigger causes that fall to the engine's key words. | CombatChoices.java blockRefused; MatchController.java askYesNo, chooseModeForAbility, toldValue, usesFor; PlainWords.java forgeWords, stackText; Causes.java whyWords; matchText.tsx winWords; ViewerSnapshot.java (stack description) | Both players | high | The master prompt asks that raw engine output is mapped, not leaked; these are the known leak points. | SOURCE; the list of passthroughs is reused from the 2026-11-19 wording list section 10 and spot-checked against current code |
| F-WIN-04 | Decisions and titles are made by reading English | The page finds the yes and the no of a question by whether a label starts with 'Yes' or 'No'; builds a window title by cutting the worker's 'Yes, ...' label; builds a target window's title, sentence and hint by regular expressions and a verb table over the card's rules text; splits optional-cost names on dashes; answers planned steps by matching /^yes/ and /^no/. | triggers.ts yesNo, confirmTitle; cardPlans.ts stepAnswer; matchText.tsx targetWords, plainTargets, readNoun, optionalCostTitle; TriggerWindows.tsx ConfirmWindow (title) | Actor | high | Brittle string substitution: a reworded label can change which button is 'yes', and a regular expression can change a card's meaning (the 2026-11-21 'Change a an of a spell' case is recorded in the code). | SOURCE |
| F-WIN-05 | The old question bar is still a live fallback | Naming a card without a name layout, cards 'being looked at' that match no tray, and a move with a prompt or refusal are drawn by the old centre-screen bar with its own classes and its own Pass button. It shows the raw hint, including 'Cancel (or Esc) backs out', which the windows strip. | GameScreen.tsx QuestionBar, barOnly; matchText.tsx NameSearch, hintFor; QuestionWindows.tsx plainHint | Actor | med | A second, older anatomy for the same job; reachable by real questions (chooseEntitiesForEffect with shown cards, chooseCardName). | SOURCE |
| F-WIN-06 | Many question kinds have no window of their own | Of the question kinds the game asks, the ones marked 'general window only' in the question kinds table are drawn by the general Table or Choice window with a title from a fixed list. Titles such as 'Choose one', 'Choose from these' and 'Confirm' say nothing by themselves and lean on the worker's prompt. | GameScreen.tsx questionWindow; matchText.tsx headingFor | Actor | med | Not wrong (the general window is designed, and a test keeps every kind titled), but it is where wording is least controlled. | SOURCE |
| F-WIN-07 | Hints talk about the screen or fill space | 'Only these can be chosen. The line above says why.'; 'Pick them one at a time. The line above says how many more.'; 'Only you can see these cards. The line above says what to do with them.'; 'Choose one of these numbers. You have to choose.'; 'This is part of paying for what you are doing.'; 'Choose one of these. None of them is a card on the board.'; 'The game assigns none of it for you.' | matchText.tsx hintFor | Actor | med | Not action-first; refers to layout ('the line above') that differs between the bubble, the tray and the old bar. | SOURCE |
| F-WIN-08 | Five verbs for the same act | Choose, Pick, Click, Select and Tick are all used for selecting: 'Choose attackers one at a time', 'Pick them one at a time', 'Click each attacker to exert', 'Select creatures, then click what they attack', 'Tick the cards to begin the game with'. 'Tap to skip' appears on a desktop-only screen. | matchText.tsx hintFor; GameScreen.tsx combatWords, markedWords, CatchUpAct; OpeningHand.tsx OpeningHand; discard.ts discardWords; CardTrays.tsx | Actor | med | Equivalent interactions should use one vocabulary. | SOURCE |
| F-WIN-09 | Four words for the place the cards are | 'table' (Peek: 'hold to see the table', 'on the table', 'left the table'), 'board' ('Look at the board', 'click one of yours on the board', 'Your choice is above the board'), 'battlefield' (worker sentences, 'left the battlefield') and 'in play' ('Starts in play', 'in play'). | GameWindow.tsx PeekButton; GameScreen.tsx ResultBanner, Rail; matchText.tsx hintFor; thisTurn.tsx thisTurnRows, thisTurnWords; OpeningHand.tsx; ActionReports.java inWords | Both players | med | Different words for the same thing; 'battlefield' is the Magic term. | SOURCE |
| F-WIN-10 | The other player has six names | 'your opponent', 'Your opponent', 'the other player', 'The other player', 'Another player', 'A player', 'their', and a 'Seat N' fallback in the missed-moves window and the player list. | stops.ts passWords, movesLine; GameScreen.tsx nameOf, plateFacts; matchText.tsx resultText; QuestionWindows.tsx targetName; TriggerWindows.tsx targetName; GameScreen.tsx (MissedWindow nameOf fallback); match.ts asPlayers | Both players | low | Mostly fallbacks for a missing name, but 'Seat N' breaks the project's own rule (spec 0113: never 'Seat 2'). | SOURCE |
| F-WIN-11 | The source line is not one pattern | The master prompt's 'WHO · CARD' line appears as: the card name alone (question windows); fallbacks 'Your answer', 'Choose', 'Confirm', 'Your spell', 'N choices', 'Space sculptor'; 'Name: only you can see these'; 'Name: trigger two of seven'; 'Bob, with Mind Rot' (reports); 'Game · card' (the game's own report); 'Bob · away'; 'Bob · connection'. Question windows never show who is asking; reports always do. | QuestionWindows.tsx TableQuestionWindow, ChoiceWindow, NumberWindow, NameWindow; TriggerWindows.tsx; CardTrays.tsx; DiceWindows.tsx; RevealTray.tsx reportWho; AwayWindow.tsx; pause.tsx | Both players | med | Related components do not feel related; fallback words such as 'Confirm' and 'Your answer' carry no information. | SOURCE |
| F-WIN-12 | Close and main buttons use four button families | Question windows: gs-win-btn (main, quiet, decline) and chip buttons. Report, missed-moves, close-ups: the site's pa-button pa-button-quiet. Result window: pa-button-brass. Opening hand: gs-opening-button. Old bar: gs-pass. Ability menu: text links (gs-link). Menu: gs-menu-button. The status list's Close alone uses gs-win-btn-quiet. | RevealTray.tsx ReportBody; MissedWindow.tsx; GameScreen.tsx ResultBanner, Inspect, StackInspect, ActionPopup, GameMenu, QuestionBar; OpeningHand.tsx; StatusTray.tsx StatusList | Both players | med | The same 'Close' looks different from window to window. | SOURCE |
| F-WIN-13 | Windows that only ask for an acknowledgement | The pause window has one button, 'OK'. The missed-moves window and every report window stay until 'Close' is pressed. A report often repeats what the board already showed by motion (a counter, a mill, a bounce, a discard). | pause.tsx PauseWindow; MissedWindow.tsx; RevealTray.tsx ReportBody; ReportBook.java (kept until closed, three rows) | Opponent of the actor | med | Against 'needless dismissal clicks'. Note: the report window was the owner's own instruction (2026-11-12) and this is open question 2 in the context file; recorded, not judged. | SOURCE |
| F-WIN-14 | The target window repeats the card's rules text | Unless the question is about your own spell shown big beside it, the target bubble prints the card's sentence made plain ('Boggart Shenanigans may deal 1 damage to a player or planeswalker.') above what to click. | QuestionWindows.tsx TableQuestionWindow (words.said, shortTargetWindow); matchText.tsx targetWords | Actor | med | The master prompt's example says not to paraphrase the whole card. This overturns part of spec 0055 (owner 2026-11-06, 'Say what it does'), so it is listed for the owner (Decision 7). | SOURCE |
| F-WIN-15 | Word tags remain on cards | Capital-letter word tags sit in the middle of grouped cards: TARGET, BLOCKING, ATTACKING, TAPPED. Attached cards and held-in-exile cards show name tabs. A resting spell shows the word 'Paused'. Picked cards show ribbon words (TAP, SACRIFICE, TO HAND...). | Board.tsx tableCard (bf-state), SlotView (bf-tag), Board (bf-stack-rest-word); PaySign.tsx; CostPicks.java | Both players | med | These are state words, not card-action explanations, but they are the remaining word pills on the board and belong in the pill audit the owner asked for. | SOURCE |
| F-WIN-16 | Remaining small notices tied to card actions | (a) the red line beside the act button in combat: 'X can't go there. Still selected.', 'That attack breaks a rule...', 'Not allowed: ...'; (b) 'Not now.' plus a reason in the ability menu; (c) the fading 'Nothing to do with this card right now' note; (d) the name-a-card refusal line; (e) the stack caption 'Next: ...'; (f) 'Still to pay'. No top-of-table notice is produced for card actions any more: the table notice stack receives only connection and page notices, and the worker's old per-seat notes are gone. | GameScreen.tsx Rail (gs-combat-notice), ActionPopup (gs-popup-why), NothingNote, tableNotices; QuestionWindows.tsx NameWindow; Board.tsx stackCaption, OwePill; GameHost.java (comment: the per-seat notices are gone) | Actor | low | Answers the owner's November audit request: what is left is listed here; each has a different look and place. | SOURCE |
| F-WIN-17 | Titles mix questions, commands and bare nouns | 'Choose a target' (command), 'Splice a card onto it?', 'Pay it extra times?' (questions), 'Top or bottom', 'Play or draw', 'Call it', 'Split it', 'Scry', 'Blight', 'Forage', 'Confirm' (nouns or labels). 'Choose what to sacrifice' is listed twice (an effect and a cost). Two titles are never used: CostExert and CostUnattach are asked as yes/no questions. | matchText.tsx headingFor; forge-questions.tsv (CostExert and CostUnattach route to confirmPayment) | Actor | low | No single grammatical pattern for window titles. | SOURCE + RUN (compared the title list with the question record) |
| F-WIN-18 | The page passes priority for the player in two cases | With your own spell or trigger on the stack the act button counts down five seconds and then passes ('Resolves in 5'); it can be paused. With nothing to play the page passes at once and says 'Passing. Nothing to play: ...'. | GameScreen.tsx RESPONSE_WINDOW_MS, resolveWords, Rail (passing); PriorityStops.java nothingToPlay; stops.ts passingOf | Actor | med | The master prompt says the screen never automates a choice. Both were approved earlier (specs 0005, 0028, 0035, 0061), so they are listed for the owner rather than called bugs (Decision 7). | SOURCE; conflict with the master prompt is THINK |
| F-WIN-19 | 'Your choice is above the board' is not where the window is | While a question window is open the act button says 'Your answer. Your choice is above the board', but windows sit beside the card asking or along the bottom of the table. | GameScreen.tsx Rail; GameWindow.tsx bubbleSpot, Tray | Actor | low | A direction that does not match the screen. | SOURCE |
| F-WIN-20 | Counts are sometimes digits, sometimes words | Most page text writes small counts as words through shared helpers. Exceptions: 'You missed 3 moves', 'Least: 2', 'Costs 2 less', 'Away · 4 min', 'Card 2: ...', several worker prompts. | MissedWindow.tsx; QuestionWindows.tsx NumberWindow; pause.tsx droppedWord; MatchController.java currentCost | Both players | low | Number formatting is not uniform (spec 0113 set the rule: one to ten as words, game values as digits). | SOURCE |
| F-WIN-21 | The middle dot is used three ways | As a separator of facts on a label ('Bob · away', 'why · Turn 5', 'Catching up · paused'), inside a list ('Chosen: a · b'), and inside a waiting sentence ('Choosing what to sacrifice · you choose next'). Option labels from the worker join name, cost and text with it. | AwayWindow.tsx; pause.tsx; GameScreen.tsx ResultBanner; DiceWindows.tsx ModesWindow; AskingWords.kt doingWord; QuestionWindows.tsx optionWords | Both players | low | Punctuation is not consistent. | SOURCE |
| F-WIN-22 | Fallback words that say nothing | 'somewhere' as a destination in a report sentence; 'This choice' for an option with no label (four files); 'a card', 'a permanent', 'That card'; 'effect's value for' in a told value. | ActionReports.java placeWords; QuestionWindows.tsx NO_LABEL; GameScreen.tsx QuestionBar, ActionPopup; DiceWindows.tsx; TriggerWindows.tsx; MatchController.java toldValue | Both players | low | Safe, but a player who sees one learns nothing; they should be recorded when they fire. | SOURCE |
| F-WIN-23 | The same helper is written more than once | targetName exists in QuestionWindows.tsx and TriggerWindows.tsx; Picture and BigCard exist in both too; the 'or hold Space' hint is hand-copied in three windows; 'This choice' is typed in four files; 'One less' / 'One more' in four. | QuestionWindows.tsx; TriggerWindows.tsx; AwayWindow.tsx; pause.tsx; OpeningHand.tsx; CardTrays.tsx; DiceWindows.tsx | Developers (and players when the copies drift) | low | Copies drift apart; one shared piece keeps wording identical. | SOURCE |
| F-WIN-24 | Combat has two sets of words for one act | The act button says 'Select creatures, then click what they attack'; the worker's prompt, shown only in 'List choices', says 'Choose a creature to attack with, or pass to stop attacking.'; the hint says 'Choose attackers one at a time. Pass when you are done attacking.' | GameScreen.tsx combatWords; CombatChoices.java; matchText.tsx hintFor | Actor | low | Three instructions for the same step depending on where the player looks. | SOURCE |
| F-WIN-25 | Passive wording in reports and the log | 'was put into Bob's graveyard', 'were exiled', 'was countered', 'did nothing: its target was gone'. | PlayLog.java moved; ActionReports.java fizzleWhy | Both players | low | The master prompt asks for active voice; the log is factual, so this is a judgement for the language standard. | SOURCE |
| F-WIN-26 | The word 'Forge' in player text: none found on the game screen | A search of every extracted page and worker string found the word only in the failure reason the worker records ('Forge asked for ... which this adapter does not implement'). The game screen shows fixed words for a failed game ('The game stopped before it finished. Nobody won it.'), so it is not shown there. The reason string does travel with the match result; whether another page prints it was outside this scope. | GameHost.java failUnsupported, describeFailure; matchText.tsx resultText; stops.ts gameOverWords | Nobody on the game screen | low | Recorded so the check is on file; the Hall and Admin pages were not read. | RUN (search of the extracted strings) + SOURCE |
| F-WIN-27 | A failed game gives no reason the player can act on | When the worker meets a question it cannot ask, the game ends as 'Game over. The game stopped before it finished. Nobody won it.' with no card or cause named (by an earlier owner decision: admins and logs only). | GeneratedControllerBase.java loud; GameHost.java failUnsupported, whereNow; stops.ts gameOverWords | Both players | low | Against 'explain the specific actionable reason where available'; kept as an earlier decision to list. | SOURCE |

### Messages shown to the wrong audience

None found by reading (SOURCE). Reports name who is told in `ActionReports.java` `Kind`; question windows are drawn only for the seat asked; the waiting line for everyone else uses fixed words. This was not checked in a running game.

### Earlier owner decisions these findings touch (Decision 7)

- Report windows for card actions, kept until closed (owner 2026-11-12; spec 0088): F-WIN-13.
- 'Say what it does' target windows (spec 0055, owner 2026-11-06): F-WIN-14.
- The five-second response countdown and automatic passing with nothing to play (specs 0005, 0028, 0035, 0061): F-WIN-18.
- Failure reasons for admins and logs only (owner 2026-10-22): F-WIN-27.
- Capital-letter state tags (spec 0113 item 10, owner 2026-11-21): F-WIN-15.

## 5. Keep as it is

| What | Why it passes | Evidence |
|---|---|---|
| One frame for question windows | Bubble and Tray carry every question window, with the card asking, one button style and the main answer in gold on the right. | GameWindow.tsx |
| Refusals stay inside the window | The game's refusal of an answer and 'Playing for Alice' are drawn by the frame, so no window can leave them out. | GameWindow.tsx WindowFacts |
| Peek | Hold Space or the Peek button to fade every window and see the table. | GameWindow.tsx usePeek |
| Act on the board | Combat, discarding and targets are answered by clicking cards; the act button names what the pass will do ('To blocks', 'End turn'). | GameScreen.tsx Rail; stops.ts passWords |
| Every question kind has a title, and an unknown kind stays answerable | A test reads the question record and fails when a kind has no title; a kind the page has never seen still gets a plain window. | everyQuestion.test.ts; matchText.tsx headingFor |
| Cancel says what it undoes | 'Cancel Lightning Bolt. It goes back to your hand. Nothing is spent.' | matchText.tsx cancelWords |
| Specific reasons for 'not now' | 'It came in this turn, so it can't attack yet.', 'You've already played a land this turn.' | WhyNot.java; NotChosen.java |
| Reports go to the right reader | A report is told to the other player, not the one who acted; a report made for one reader is kept for that reader alone; nothing hidden is shown. | ActionReports.java Kind; ReportBook.java |
| Waiting lines say who and what without leaking | 'Bob's move. Choosing blockers.' uses fixed words chosen on the server, never the question's own text. | AskingWords.kt doingWord; stops.ts |
| Answer once for many copies | 'Yes to all seven', 'Same target for all seven', 'Skip all three' are the player's own instruction, then applied. | triggers.ts; TriggerWindows.tsx |
| Game-over reasons come from codes | Loss reasons are mapped from codes to plain sentences. | stops.ts LOSS_WORDS |
| Shared number and list helpers | numberWord, countWords, andList, orList give 'two cards', 'A, B and C' everywhere they are used. | words.ts |
| Fight captions are for screen readers only | No caption words over the table; numbers and marks show the fight. | Board.tsx FightMarkDrawn |
| The short target window beside your own spell | When your spell is shown big, the window says only what to choose. | QuestionWindows.tsx shortTargetWindow |
| 'Done with two targets' | The finish button says what it finishes. | QuestionWindows.tsx DoneButton |
| Play log privacy mark and filter | '(only you were told)' on private lines; 'Everything' / 'Spells and combat'. | GameChat.tsx PlayLogView |

## 6. Not covered

- Nothing was run in the app: no screenshots, no live messages. Every on-screen claim is from reading code (SOURCE) or from scripts over the code (RUN).
- Worker sentences are listed as literal fragments, not whole sentences, because the Java builds them by joining pieces. The whole templates are in the 2026-11-19 wording lists (local notes); they were spot-checked, not re-derived line by line.
- Board.tsx (11,655 lines) and GameScreen.tsx (6,931 lines) were searched and read in parts, not read end to end.
- Single-word labels held in variables (for example a button word passed in as a prop) can be missed by the extraction script; the ones found by reading were added by hand.
- Screen positions come from the code and style sheets, not from measurement.
- Report dialog (bug report), Lobby, Hall, Depot, Account and Admin pages were out of scope. Whether any of them prints a failed game's stored reason was not checked.
- Card rules text, card names and the engine's own rules messages were not inventoried (they are the card's words, not the game's).

## How this was made

Two scratch scripts (kept outside the repository) pulled string literals and JSX text out of the game-screen source files and the worker's game package, with the name of the enclosing function, and built this file and its JSON twin. The component table, the question-kind mapping, the findings and the keep list were written by hand from reading the code. The JSON file beside this one holds the same content for machines: `components`, `questionKinds`, `texts`, `findings`, plus `keep` and `notCovered`.
