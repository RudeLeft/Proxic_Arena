# Phase 12 inventory: what the real screen shows

*A snapshot of 2026-12-09 (1.91.1), kept as it was written; the game screen has changed since. How each finding ended is `../register/FINDINGS_CLOSURE.md`. (2026-12-22, a documentation check.)*

Gate 2, read-only. The three code-only inventories (`windows-and-messages.md`, `layers-and-input.md`,
`card-and-player-state.md`) made claims from the source. This file puts real screenshots behind them:
the dev board (`/dev/board`, signed in as the first test account) and one real game between the two
test accounts on the local stack B (1.91.1), both at 1920x1080 in Chromium through Playwright, with
two browser contexts (one per seat).

Pictures: `local/notes/phase-12/shots/` on the owner's PC (188 files: 94 full 1920x1080 frames and
94 crops; the crop of `X.png` is `X-crop.png`, `X-table.png`, `X-stack.png` or similar). Scripts and
raw facts (`g2shot-*.mjs`, `g2shot-devboard-facts.json`, `g2shot-measure-facts.json`,
`g2shot-game-facts.json`) are in the session scratchpad; the deck used is a throw-away package made
with `scripts/make-ci-deck.mjs` (22 Mountain, Shock, Lightning Bolt, Lightning Strike, Raging Goblin,
Goblin Piker, Boggart Shenanigans, Goblin Instigator, Pyroclasm, Bonesplitter, Abrade), imported on
stack B as "g2shot-deck" with dealt opening hands (`PROXIC_TEST_DEALS` is on there).

## How to read the labels

- SOURCE: the code-only inventory's claim.
- RUN: measured on the running page. The layer measurements use `document.elementsFromPoint` at
  points sampled along each arrow's own SVG path (`getPointAtLength`, 23 points a path). The arrow
  SVGs and several overlays are `pointer-events: none` in production, so `elementsFromPoint` skips
  them; for the measurement only, a style was injected into the live page making every element
  hit-testable, then removed. Paint order (what `elementsFromPoint` returns) is not changed by it.
  "Above" means returned before the arrow's SVG, "under" after it.
- THINK: judgement, not seen.
- Verdict per row: CONFIRMS (the screen shows what the code said), CONTRADICTS (it shows otherwise),
  THINK (not reachable or not decidable from what was captured).

## A. The dev board (script=combat, named boards)

The dev page draws the `Board` only: no rail, no plates, no windows, no act button. It is always drawn
for seat 1 ("you"); there is no parameter for the other seat, so "both seats" is not possible there
(THINK: the game's own layer numbers are the same for both seats, SOURCE in layers-and-input.md).
Its "life shield" is a bare ring with "N attacking" at the far right. Only the combat script's steps
that draw something are listed with a measurement.

| Id / scenario | File | What the screenshot shows | RUN measurement | Verdict |
|---|---|---|---|---|
| A-combat 0 | `A-combat-00.png` (+ `-table`) | The board before combat: Bob's Serra Angel, White Knight, Goblin token; your Goblin Guide, Llanowar Elves, Grizzly Bears, Walking Corpse, The Wandering Emperor (loyalty 4 on the card's bottom line), Bonesplitter; lands folded as "x4", "x3". Hand of four. | no arrows | CONFIRMS the fixture |
| A-combat 1 | `A-combat-01.png` | "Bob attacks": three ATTACKING word tags; the token's molten blade runs from the token down and right to the Emperor; no blade for the two attackers at you (the ring at the far right says "2 attacking"). | blade path: 23/23 points, nothing above it but the effects overlay; under it the felt and, where it crosses, cards | CONFIRMS AC-06 half (blade over battlefield cards); see F-SCR-01 |
| A-combat 2 | `A-combat-02.png` | Blocks: Goblin Guide and Elves slide opposite Serra Angel, Bears opposite White Knight, BLOCKING tags; blockers are drawn facing their attackers so no block bar is drawn; the token's blade stays. | one blade only; no block path exists | THINK for AC-06's "block bar" (never drawn here: facing blockers need no bar, SOURCE) |
| A-combat 3 to 5 | `A-combat-03.png`, `-04`, `-05` | First strike: Bears gone. Damage step: the table dims (`bf-fight-dim`), the token and its blade stay bright, a gold caption "Damage: your opponent's Goblin Token hit The Wandering Emperor" sits top left, slashes on the three fighters; the Emperor's loyalty reads 3 afterwards. | at step 5, above the blade: `div.bf-fight-number`, `div.bf-fight-hit` (the damage numbers are over the arrow); the dim is under it | CONFIRMS AC-06 (numbers over arrows, dim under); CONTRADICTS W-070's "caption is screen-reader only" on the dev page, see F-SCR-03 |
| A-combat 6 | `A-combat-06.png` | Combat ends: survivors home, no tags. | none | CONFIRMS |
| A-combat 7 | `A-combat-07.png`, `-07-stack.png` | Lightning Bolt on the stack at the right, "1" badge and a caster face beside it, gold beam from the stack card to the Emperor with a ripple on its picture; caption "Next: your Lightning Bolt". | beam 23/23 under nothing; the ripple ring sits on the Emperor's picture (`img.bf-art` under it) | CONFIRMS AC-04 (ripple on a battlefield card) |
| A-combat 8 | `A-combat-08.png`, `-08-stack.png` | Shock added: two stack cards, two faces with "1" and "2"; Shock's beam to White Knight, ripple on its picture. | beam and ripple over the Knight (`span.bf-sight`, `img.bf-art` under) | CONFIRMS W-065 (order numbers, caster faces) |
| A-combat 9 | `A-combat-09.png`, `-09-stack.png` | Pointing at Lightning Bolt: it is drawn large with its name and "Spell", an "Ability" card under it, three faces; caption "Next: your ability. Three on the stack."; the Bolt's beam crosses Bonesplitter on its way to the Emperor and is drawn over it. | beam under: `div.bf-cards` only; Bonesplitter's card is among the elements under the beam where they cross | CONFIRMS AC-01 (arrow over battlefield cards) |
| A-combat 10 and 11 | `A-combat-10.png`, `-11.png` | Shock resolves (Knight dies), then Bolt resolves (Emperor dies); the stack empties. | none | CONFIRMS |
| A-combat 12 | `A-combat-12.png` | "You equip Bonesplitter: choosing Walking Corpse": Bonesplitter stands alone at the right edge; NO window, no highlight on the Corpse. | no `.gs-win`, no dialog | THINK: the dev board cannot show the Equip choice window (it has no GameScreen); the real game's equip windows are in section C |
| A-combat 13 | `A-combat-13.png` | Bonesplitter is a vertical name tab on Walking Corpse's right edge with a small glyph (W-064). | `.bf-tag` count 1 on the Corpse's slot | CONFIRMS W-064 |
| A-scn arrows | `A-scn-arrows.png` (+ `-table`, `-busiest`) | Spec 0063 board with `combat=1&pw=1&blocked=2`: five attackers (Grizzly Bears x2 as one card), two BLOCKING cards facing them, Raging Goblin's blade to Chandra; "2 attacking" ring at the far right for the unblocked two at Bob; no blade for them. | one blade path, nothing above it | CONFIRMS F-SCR-01 |
| A-scn arrows-fans | `A-scn-arrows-fans.png` | Same with `fans=3,3`: three small fan cards by each plate corner (a face-down one, "Bonecrusher Gi...", "Think Twice" with corner marks). No arrow reaches a fan card. | the blade crosses no fan card | THINK for AC-04's fan half: the dev board cannot aim a beam at a fan card |
| A-scn arrows-sick | `A-scn-arrows-sick.png` | `sick=3`: the first three creatures came in this turn (no visible square on them at this size beyond the state word). | | THINK |
| A-scn stress | `A-scn-stress.png` (+ `-table`, `-busiest`) | 94 cards, both sides full: tapped cards show the TAPPED word tag; no counters, no keyword squares anywhere. | 0 `.bf-badges` on the whole board | THINK for F-CARD-05/06: the dev boards carry no counters or gained keywords, so 5+ marks on one card cannot be shown there |
| A-scn stress-combat, horde, horde-combat, wide, tokens, combat, attack8, unsets | `A-scn-*.png` | Crowded boards; `combat=1` on stress and horde produced no attackers (those boards mark none); `combat` has 10 attackers and 2 facing blockers and no blade; `attack8` with `pw=2&blocked=3` has two blades to the Emperor. `unsets` adds sector and sprocket marks to stress. | attack8: two blade paths, both over the cards they cross | CONFIRMS AC-01 on a crowded board |

The dev board's stack faces: every stack object shows the same avatar (seat 1's) at steps 8 and 9,
although the script says Bob cast the Bolt (F-SCR-09, dev-page only).

## B. The eight arrow scenarios (AC-01 to AC-08)

| Id | File | What the screenshot shows | RUN measurement | Verdict |
|---|---|---|---|---|
| AC-01 | dev: `A-combat-09.png`; game: `AC-blade-attack-pointed-host.png`, `AC-blade-attack-declared-host.png`, `F-stack-three-host.png` | Dev board: a stack beam crosses Bonesplitter over it (see A-combat 9). Real game, turn 2: Raging Goblin selected then attacking at Pat; the life shield shows "1 attacking" and a glow; NO blade is drawn in either frame, so there was nothing to cross the stack. The three-object stack (turn 7) was reached outside combat, so blade and stack never met. | dev: beam 23/23 points with only `div.bf-cards` under; game: 0 `.bf-blade-body` paths at both moments | CONFIRMS the half "arrow over battlefield cards"; THINK for "under the stack cards": not reached. SOURCE in Board.tsx: an attack at a player draws its blade only while that attacker is pointed at, and never once blocked; an attack at a planeswalker or battle always. The inventory's "attack with a creature ... its blade runs ... to the other player's life shield" needs the pointer held on the attacker (F-SCR-01) |
| AC-02 | `AC-02-aiming-over-hand-guest.png`, `AC-02-aiming-over-stack-guest.png`, `AC-02-settled-over-hand-guest.png`, `AC-02-other-seat-while-guest-aims-host.png` | Pat casts Shock in response: the big casting card at the stack column, the target bubble "SHOCK / Deal 2 damage / Choose any creature, player or planeswalker.", the gold aiming beam drawn over the enlarged reading card (a Mountain, grey) and the hand. After the click on Raging Goblin: a blue beam from the casting card to the Goblin, its ripple on the Goblin's picture; "Pay the mana" bubble. The host's page meanwhile shows nothing of the aim. | aiming: at the hand card's centre the order is `svg.bf-pointer (z26000)` above `img.bf-art` of the hand card and the reading card; above the pointer only the two empty overlays `gs-balls`, `gs-flights` (z14000, containers). Settled: the beam (`svg.bf-lines`) is under `img.gs-cast-picture`, `div.gs-cast`, the `.gs-win` bubble (its prompt and title) and, at the ripple, under `img.bf-read-scan` / `div.bf-read` (the reading card); under the beam: the Goblin's tag and bar, Bonesplitter's tab, the Piker's picture | CONFIRMS |
| AC-03 | `AC-blade-attack-declared-host.png`, `W-010-yes-host.png` | A trigger's beam to Pat's life shield (turn 7, Boggart Shenanigans "At Pat") runs over the rail's plate area up to the shield and is drawn over the plate. No dungeon in the deck, so the map-stepping exception was not reached. | not measured on the map case (unreachable); the beam over the plate is seen | CONFIRMS the normal state; THINK for the dungeon exception |
| AC-04 | dev: `A-combat-07.png`; game: `AC-02-settled-over-hand-guest.png`, `W-005-host-Boggart_Shenanigans-host.png` | Ripple on a battlefield card's picture (Emperor, Goblin, Piker) in both. No deck card plays from a graveyard, so no pile-fan target existed. | ripple ring: the target's `img.bf-art` is under it | CONFIRMS the battlefield half; THINK for the fan half (not reachable with this deck; the dev board's fans cannot be targeted) |
| AC-05 | `W-010-boggart-target-host.png`, `W-050-report-guest.png` | Bolt resolved first (Piker "−3", then gone); the dying Piker left under the remaining beams and the report window arrived afterwards. The flight itself was not frozen in a frame. | no frame of the ghost | THINK: the leaving-card layers were not caught; a filming pass is needed |
| AC-06 | dev: `A-combat-05.png`; game: `W-010-boggart-target-host.png` | Damage numbers (`bf-fight-number`, "−2", "−3") and hit marks are drawn over the arrows; the fight dim is under them; a card's ATTACKING tag and Bonesplitter's tab are under the beam where it crosses (AC-02 settled measurement). No counters existed to cross with a bar. | step 5: `div.bf-fight-number`, `div.bf-fight-hit` above the blade; game: the Goblin's tag/bar and Bonesplitter's tab under the beam | CONFIRMS |
| AC-07 | `W-046-no-chip-host.png` | With Pat's Shock and the host's Abrade on the stack the host tapped a Mountain to float mana: the stack shows the two cards and "LET IT ALL RESOLVE", a small red mana ball row "1" appears under the act button, but NO status chip opened and no status list could be opened. | `.gs-chip` count 0 after the tap | THINK: the status list over the stack was not reached (floating mana is shown as a ball row by the act button, not as a chip; see F-SCR-07) |
| AC-08 | none | The replay layer was not opened (no R press was scripted; the fizzle report has a medallion). | | THINK: not reached in this pass |

## C. Windows and prompts (real game)

Each row names the seat the frame was taken from; where both seats were captured at the same
moment the other seat's frame has the same name with `-guest` or `-host`.

| Id | File | What the screenshot shows | RUN measurement | Verdict |
|---|---|---|---|---|
| W-057 | `W-057-loading-ring-guest.png` | The loading ring: five mana symbols circling in a dust cloud on a black screen, with no words readable at this size. | | CONFIRMS (the words "Setting up the table..." are there but very faint) |
| W-026 keep or mulligan | `W-026-keep-host-asked-host.png` / `-guest.png`, `W-026-keep-guest-asked-*.png` | "Your opening hand / Seven cards, three lands", seven big cards across the table top, "KEEP THESE SEVEN" (gold) and "MULLIGAN / Draw seven again and put one back"; the act button says "YOUR ANSWER / Your choice is above the board" (here it is true: the window is above). The other seat sees "RudeLeft's move / Choosing their opening hand" and "BEFORE THE GAME" in the ladder. | | CONFIRMS W-026 and W-035; F-WIN-19 only half true here |
| W-026 play or draw | `W-026-playdraw-host-asked-host.png` / `-guest.png` | Same frame with "Play first" / "Draw first" buttons (Forge asked the guest first in this game; the guest chose to play, so the host's turns were the even ones). | | CONFIRMS |
| W-030 | `W-030-act-Main-1-host.png`, `W-030-act-Main-2-host.png`, `W-030-act-End-host.png`, `W-030-act-pass-guest.png`, `W-030-act-respond-guest.png` | The act button's words by step: "NEXT / Nothing can attack. On to Main 2.", "RESOLVE / Pat's Shock at Raging Goblin" with "LET IT ALL RESOLVE" above it when two are on the stack, "RESOLVE / RudeLeft's Bonesplitter" on the other seat. | | CONFIRMS |
| W-036 | `AC-blade-attack-declared-host.png` | "PASSING / Nothing to play: One land; a land already played this turn" during the host's own combat damage step. | | CONFIRMS (the words are digits-free as spec 0113 asks) |
| W-032 | `W-032-declare-attackers-host.png`, `W-032-attacker-selected-host.png`, `W-032-declare-attackers-guest.png` | Red sword emblem "ATTACK WITH ONE / 1 power. Select more, or click one to take it back." once the Goblin is selected; the ladder's COMBAT row says "ATTACKERS" then "DAMAGE". The guest sees the waiting state. | | CONFIRMS |
| W-005 board form | `W-005-host-Bonesplitter-host.png` (+ `-guest`), `W-005-host-Abrade-host.png`, `W-005-host-Lightning_Bolt-host.png`, `W-005-guest-Shock-guest.png` | Target bubbles: "BONESPLITTER / Attach to a creature you control / Attach to a creature you control. / Click a creature you control." with the small picture; "SHOCK / Deal 2 damage / Choose any creature, player or planeswalker."; the act button is "CANCEL BONESPLITTER / The ability is not used...." or "CANCEL SHOCK / It goes back to your han..." (the sub-line is cut with an ellipsis). The legal target glows gold. The other seat sees the casting card only. | | CONFIRMS W-005, W-033; the sentence doubled ("Attach to a creature you control" as title and body) is F-WIN-14 on screen |
| W-005 for a trigger | `W-005-host-Boggart_Shenanigans-host.png` (+ `-guest`) | "BOGGART SHENANIGANS / Deal 1 damage / Boggart Shenanigans may deal 1 damage to a player or planeswalker. / Click a player or planeswalker." with a "DON'T DEAL 1 DAMAGE" decline button; act button "CANCEL BOGGART SHENANIGANS / The trigger does nothing..."; Pat's life shield glows as the legal target; a small Piker ghost flies to the graveyard tile at the same moment. | | CONFIRMS W-005's decline button; CONFIRMS F-WIN-02 (Cancel, Don't, No all on screen for one trigger) |
| W-006 (general) | `W-other-chooseSingleEntityForEffect-host.png` (+ `-guest`) | After aiming the equip, a second bubble: "BONESPLITTER / Choose one / Choose / Only these can be chosen. The line above says why." with no option listed; the Goblin has gold corner brackets; "List choices (1)". The stack card shows "Still to pay" with one grey pip. | the window holds no button; the only answer is the bracketed card | CONFIRMS F-WIN-06 and F-WIN-07 on screen (title "Choose one", body "Choose", a hint that points at a line that says nothing); F-SCR-04 |
| W-025 / W-006 mode | `W-025-mode-choice-host.png` (+ `-guest`) | "ABRADE / Choose a mode / Choose a mode for Abrade. / The card does the mode you pick. If you can pass, passing means no more modes." with two option buttons; drawn as a bubble beside the stack. On the stack the chosen mode later shows as a gold line and the other struck through (`W-005-guest-Shock-guest.png`). | | CONTRADICTS the inventory's routing: a "choose one" card uses the general choice window (W-006), not the modes window (W-025), which is for several picks; the inventory already said so for W-025, so this CONFIRMS W-006's catch-all role. The hint sentence about passing is shown when passing is not possible (F-SCR-05) |
| W-010 yes/no | `W-010-yes-host.png` (+ `-guest`) | "BOGGART SHENANIGANS / Use Boggart Shenanigans's triggered ability? / At Pat" with NO and YES (gold), beside the trigger's stack card; the beam to Pat's shield is drawn under the bubble. | | CONFIRMS W-010; the title is the engine's own wording with the possessive "Shenanigans's" (F-WIN-03 on screen) |
| W-010 yes to all | `W-010-yes-to-all-host.png` (+ `-guest`) | "BOGGART SHENANIGANS: TWO COPIES ON THE STACK / Use Boggart Shenanigans's triggered ability? / At you" with NO, JUST THIS ONE, YES TO ALL TWO; the trigger's stack card behind shows its full rules text in a cream box. | | CONFIRMS |
| W-011 | `W-nokind-Deal_1_damage-host.png` (+ `-guest`) | "BOGGART SHENANIGANS: TRIGGER ONE OF TWO / Deal 1 damage / ... / Click a player or planeswalker." with chips "RudeLeft (you)" and "Pat", a ticked "Same target for all two", and "DON'T DEAL 1 DAMAGE"; the two dying Goblins show "−2" each with a burst. The window has no `data-kind` on its frame. | | CONFIRMS W-011 |
| W-034 | `W-034-discard-guest.png`, `W-034-discard-picked-guest.png` (+ host) | Pat at CLEANUP with eight cards: "DISCARD ONE / Click a card to pick it" with a grey X emblem; the hand glows; the host's old fizzle report is still open on the guest's table (turn 10). | | CONFIRMS W-034 |
| W-035 | `W-035-waiting-their-turn-*.png`, `W-035-waiting-own-turn-*.png` | Hourglass "RudeLeft's move / Main 1, their turn" and the like. | | CONFIRMS |
| W-050 | `W-050-report-host.png`, `W-050-report-guest.png` | Fizzle report to BOTH seats: "YOU, WITH ABRADE / Your Abrade did nothing: its target was gone." with the two pictures and "→ graveyard", "in Pat's graveyard"; on the other seat "RUDELEFT, WITH ABRADE / RudeLeft's Abrade did nothing...". It stayed open from turn 8 through turn 11 on both seats, under every later window and over the result banner (see F-SCR-02). | | CONFIRMS W-050's audience ("a fizzle goes to both") and its persistence; the overlap with the result window is new |
| W-053 | `W-053-pause-host.png`, `W-053-pause-host-plate.png` | After the guest's tab closed: "PAT · CONNECTION / Pat's connection dropped / The game is paused until Pat is back. You can look at cards, chat or concede." with OK, pointing at Pat's plate; the plate shows a "Dropped" pill and a broken-link mark on the face; act button "Connection dropped / Pat · game paused · 0:04" with a pause emblem; the table dims. | | CONFIRMS W-053 and W-040 |
| W-040 back | `W-040-back-host.png` / `-guest.png`, `W-051-missed-or-catchup-guest.png` | The guest's new tab shows the game with the report window still there and "RudeLeft's move / Main 1, their turn"; the host's act button is back to its normal words. No "While you were away" window appeared (nothing was missed). | | CONFIRMS; W-051 not reached |
| W-058 not now | `W-058-not-now-guest.png` | Clicking a Mountain in hand on the other player's turn: "Mountain / Basic Land - Mountain / Not now. Lands are played in your main phase, with nothing on the stack. / Look closer · Close" beside the hand. | | CONFIRMS W-058 |
| W-058 ability menu (several actions) | none | Bonesplitter's equip activated straight from the click (one action), so no menu with rows was reached. | | THINK |
| W-060 | `W-060-close-up-host.png` | Right-click on Boggart Shenanigans: big card, "Boggart Shenanigans" with its cost pips, "Kindred Enchantment - Goblin", "Whose Yours", PEEK, CLOSE; the table dims. No keyword line (the card has none), no marks shown. | | CONFIRMS W-060; the keyword line could not be shown with this deck (F-CARD-02 untested on screen) |
| W-046 | `W-046-no-chip-host.png` | See AC-07: floating mana shows as a small ball row under the act button, no chip. | 0 chips | THINK, see F-SCR-07 |
| W-078 | `W-078-game-menu-host.png`, `W-078-concede-confirm-host.png` | The gear menu: "Bigger text" toggle, "Concede / End the game now; your opponent wins.", "Abandon match / For a stuck game: ...". Then the confirm. | | CONFIRMS |
| W-054 | `W-054-game-over-host.png`, `W-054-game-over-guest.png` | Guest: "YOU WON / RudeLeft conceded · Turn 11" across the middle, act button "YOU WON / RudeLeft conceded"; the still-open fizzle report sits ON TOP of the banner's lower half, covering its buttons. Host: the mirror. | | CONFIRMS the banner; CONTRADICTS the inventory's "Yes (the game is over)" blocking: another window can cover it (F-SCR-02) |
| W-041 | `W-041-over-act-host.png` | After "Look at the board": "SHOW THE RESULT" above "BACK TO THE ROOM / Pat won". | | CONFIRMS |
| W-065 | `F-stack-three-host.png`, `W-010-yes-host.png` | "Next: Pat's Shock. Two on the stack." under the stack; "Next: RudeLeft's Abrade" on the other seat; order numbers in dark circles with the caster's face beside each. | | CONFIRMS |
| W-066 | `W-other-chooseSingleEntityForEffect-host.png` | "Still to pay" pill with one grey pip on the equip's stack card. | | CONFIRMS |
| W-068 | `W-005-guest-Shock-host.png`, `F-stack-three-guest.png` | The other seat sees a large card back at the stack column while a hidden spell is paid ("Resolving... Lightning Bolt" on the act button while the back is still shown). | | CONFIRMS |
| W-070 | `W-nokind-Deal_1_damage-host.png`, `W-010-boggart-target-host.png`, `W-034-discard-guest.png` | "−2", "−3" rising numbers with a red burst on the cards; "−1" by the plate for life lost. No gold caption on the real game screen (unlike the dev page). | | CONFIRMS W-070 for the game screen |
| W-063 | `AC-blade-attack-declared-host.png`, `A-scn-stress.png` | ATTACKING and TAPPED word tags in the card's middle. | | CONFIRMS |
| W-064 | `AC-02-aiming-over-hand-guest.png` | Bonesplitter as a vertical name tab on Raging Goblin, whose line reads "3/1". | | CONFIRMS |

Not reached in this pass (THINK): the away window W-052 (needs ten minutes), the order tray W-012, the
card trays W-013 to W-019, dice and Un-set windows W-020 to W-024, the number and name windows W-008
and W-009, the old question bar W-028, the list tray W-007, the zone viewer W-062, the stack
close-up W-061, the spectator windows, the replay W-080, the status list W-046, the "this turn"
tooltip W-047, the status marks W-048, the missed-moves window W-051, the "Nothing to do" note W-059.

## D. Card states

| Id | File | What the screenshot shows | RUN measurement | Verdict |
|---|---|---|---|---|
| D tapped + legal target | `W-005-host-Bonesplitter-host.png`, `AC-02-aiming-over-hand-guest.png` | A legal target glows gold round its frame; chosen targets get gold corner brackets; a tapped land is tilted with the TAPPED tag. Tapped AND a legal target together was not reached (the only attacker was untapped and never targeted while tapped). | | CONFIRMS the single states; THINK for the combination |
| D attacking | `AC-blade-attack-declared-host.png` | Tilted, ATTACKING tag, the life shield says "1 attacking". | | CONFIRMS |
| D many marks (F-CARD-05/06) | `A-scn-stress-busiest.png`, `D-card-states-host-table.png` | No card on the dev boards or in this game carried any counter or gained keyword: the busiest card had 0 squares. | `cardMarks`: 0 badges on every board | THINK: the overlap in F-CARD-05/06 cannot be shown by these fixtures; a deck with counters and keyword grants is needed |
| D gained-keyword square | none | Not reached (no grant in the deck). | | THINK |
| D close-up keyword line | `W-060-close-up-host.png` | The close-up of a card without keywords has no keyword line. | | THINK (F-CARD-02 untested) |
| D Un-set marks | `A-scn-unsets.png` | Sector and sprocket marks on the stress board. | | CONFIRMS W-071's extra marks exist |

## E. The turn header clip

| Id | File | What the screenshot shows | RUN measurement | Verdict |
|---|---|---|---|---|
| E | `E-turn-header-guest-theirs.png`, `E-turn-header-host-theirs.png`, and in full in `W-058-not-now-guest.png`, `W-054-game-over-guest.png` | On the waiting seat the ladder head reads "TURN 7  YOUR OPPONENT'S T" and "TURN 11  YOUR OPPONENT'S '": the words are cut at the column's right edge with no ellipsis. "YOUR TURN" fits. On the result frame the apostrophe alone survives. | the head is one line of two spans; the right span overflows and is clipped | CONFIRMS the backlog bug (F-SCR-06) |

## F. The stack with three objects and the cast-by faces

| Id | File | What the screenshot shows | RUN measurement | Verdict |
|---|---|---|---|---|
| F | `F-stack-three-host.png`, `F-stack-three-guest.png`, `-crop` | Abrade and Shock settled on the stack with faces "3" (RudeLeft) and "2" (Pat) beside them while Lightning Bolt is being cast as the big card over them; on the other seat the Bolt is a card back and the act button says "Resolving... Lightning Bolt". The target beam to the Piker runs under the casting card. | 3 `button[data-zone="stack"]` at the moment of the frame; the beam measurement found the casting card (`div.gs-cast`) above the beam | CONFIRMS W-065 and W-068; CONFIRMS AC-01's "arrow under the casting card" |

## Findings

- F-SCR-01 (CONTRADICTS layers-and-input.md AC-01 and AC-03 as worded). An attack at a player draws
  NO blade on the real screen: the attacker gets the ATTACKING tag and the life shield a "N attacking"
  glow, and the blade appears only while the pointer is held on that attacker, and never once it is
  blocked; an attack at a planeswalker or battle always has a blade (SOURCE: Board.tsx, the attackers
  loop; RUN: `AC-blade-attack-declared-host.png`, no `.bf-blade-body` path; `A-scn-arrows.png`, one
  blade for the planeswalker attack out of five attackers). The scenario "point at the unblocked
  attacker while the stack holds cards" is therefore the only way to see a blade cross the stack, and
  it was not reached.
- F-SCR-02 (new). The report window stays open across turns and is drawn OVER the result window: on
  the guest's "YOU WON" frame the fizzle report from turn 8 covers the banner's lower half and its
  buttons (`W-054-game-over-guest.png`). windows-and-messages.md lists the result window as blocking
  "Yes (the game is over)" and the report at 29000 under the result; on screen the report is on top.
  Severity high for the moment it matters most.
- F-SCR-03 (dev page only). The fight caption ("Damage: your opponent's Goblin Token hit The Wandering
  Emperor") is a visible gold box on `/dev/board` at the damage step, while W-070 says it has been
  screen-reader only since spec 0107. On the real game screen no caption was seen
  (`W-nokind-Deal_1_damage-host.png`), so the game-screen claim holds and the dev page lacks the
  hiding rule.
- F-SCR-04 (CONFIRMS F-WIN-06/07 with an example). The equip's "which creature" question is a bubble
  titled "Choose one" with the body "Choose" and the hint "Only these can be chosen. The line above
  says why." and no button at all; the only answer is the bracketed card on the table
  (`W-other-chooseSingleEntityForEffect-host.png`). It comes AFTER the real target bubble "Attach to
  a creature you control", so the player is asked the same thing twice with different words.
- F-SCR-05 (new wording). Abrade's mode bubble says "If you can pass, passing means no more modes."
  when there is no pass (`W-025-mode-choice-host.png`): a conditional sentence shown where the
  condition is false.
- F-SCR-06 (CONFIRMS the backlog). "YOUR OPPONENT'S TURN" is clipped to "YOUR OPPONENT'S T" (and to
  "YOUR OPPONENT'S '" on the result frame) in the ladder head at 1920x1080; no ellipsis, no wrap.
- F-SCR-07 (THINK, needs a check). Floating mana after tapping a land with the stack non-empty showed as
  a small ball row under the act button and no status chip appeared, so the status list could not be
  opened from mana alone; W-046 says floating mana is a chip in the status tray. Either the chip
  needs a settled pool or the ball row has replaced it for mana; not decided here.
- F-SCR-08 (CONFIRMS F-WIN-02 and F-WIN-03). One trigger shows three different "no" words at once:
  "CANCEL BOGGART SHENANIGANS" on the act button, "DON'T DEAL 1 DAMAGE" in the target bubble, then
  "NO" in the yes/no bubble whose title is the engine's "Use Boggart Shenanigans's triggered
  ability?".
- F-SCR-09 (dev page only). On `/dev/board?script=combat` every stack object carries seat 1's face,
  although the script has Bob cast the Bolt; the real game shows the right face per caster
  (`F-stack-three-host.png`).
- F-SCR-10 (CONFIRMS F-WIN-19 only in part). "Your choice is above the board" is true for the opening
  hand (it is above) and false for the bubbles beside the stack (`W-010-yes-host.png`).
- F-SCR-11 (new). Act-button sub-lines are cut with an ellipsis at this width: "It goes back to your
  han...", "The ability is not used....", "The trigger does nothing..." (`W-005-*-host.png`).

## Not covered

AC-05 (a leaving card's layer), AC-07 (status list over the stack), AC-08 (replay), the pile-fan half
of AC-04, the dungeon half of AC-03, every window listed as not reached above, cards with 5+ marks,
the gained-keyword square and the close-up keyword line. Each needs a deck built for it (counters,
flashback, a dungeon) or a filming pass; none is a code question.
