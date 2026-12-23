# Gate 6 proposal: clicks and choices (the Interaction Standard)

*A dated proposal, kept as it was written. What the owner approved is `../PHASE_12_APPROVED_STANDARDS.md` Standard 4, with its Decisions. (2026-12-22, a documentation check.)*

Phase 12, Gate 6, interaction and gameplay flow standard (master prompt section 7, with the section
8A rows for card interaction states, turn and priority, gameplay efficiency, player perspectives and
error handling). Written 2026-12-10 from main at 1.95.0 (spec 0172 released). A proposal only:
nothing here is approved and nothing in the game changes until the owner answers on the Gate 6
canvas (next canvas number: Canvas 10; master prompt 11B; Decisions 1, 3, 4, 7, 13).

Sources: the Gate 2 inventories (`inventory/windows-and-messages.md` W-001..W-080 and its question
kinds, `inventory/layers-and-input.md` section 6, `inventory/on-screen.md`,
`inventory/card-and-player-state.md`), Standards 1-3 (`PHASE_12_APPROVED_STANDARDS.md`),
Decisions 1-34, the owner's 2026-12-09 point about where question windows point
(`PHASE_12_CONTEXT.md`), the code at 1.95.0, and a real game played on stack B (port 8081) for this
proposal (section C).

Labels, as in Gates 2 and 5: **SOURCE** = read in the code; **RUN** = seen in a run made for this
proposal (a screenshot or a measurement on stack B); **THINK** = my judgement or inference, not
checked on screen.

---

## Plain-English summary (for the owner)

**What this gate is about.** Every time the game wants something from you (a target, a mode, a
yes or no, how to pay, who attacks), it either lights cards on the battlefield for you to click or
opens a small window. This gate decides one way of doing that everywhere: where the window sits
and what it points at, how a card looks when you can choose it, when you have chosen it, and when
you can't; when you press Done and when the game moves on by itself; what your opponent sees while
you think; and what happens when you click something you can't choose.

**What we found.**

1. **The window points at the wrong place in a third of the cases you raised.** Your Bonesplitter
   case is real and has a simple cause: the window is only allowed beside a card if the whole
   window fits to the LEFT of the stack's column. Every card standing in that column (the
   equipment and other non-creatures at the front line's right end, specs 0163/0164) can never
   pass, so the window falls back to the stack's spot and points at an empty space. The same
   fallback catches every triggered ability (Boggart Shenanigans' trigger points at the stack
   before the trigger is on it), and a card low on the screen gets a window whose arrow points
   above it. Seen on screen, section C.
2. **There are 36 different kinds of "the game asks you something"**, drawn by 26 different
   windows. They work, but they confirm in seven different ways (first click, automatic at the
   count, Done, a named button, "Pass", a timer, the page answering for you), and "chosen" looks
   eleven different ways (a gold ring, a tick, a red lift, a corner sign, a number...).
3. **You can't take back a target or a tapped land**, only cancel the whole spell. Cost picks,
   attackers, blockers and discards can be clicked again to take back.
4. **Clicking something you can't choose says the wrong thing.** While choosing a target, a click
   on an illegal card says "Nothing to do with this card right now" instead of why it can't be
   chosen.
5. **What your opponent sees is sometimes wrong.** While you choose a target for a trigger, their
   waiting line can name a different spell (whatever is on top of the stack), and while you pick
   attackers they see each one marked ATTACKING before you press "Attack with...".

**What we ask you to decide (section D):** six main questions with two or three drawn options each
(where windows point; one look for choosing; Done or automatic; what moves to the battlefield;
what the opponent sees; what happens on a wrong click), and four smaller ones found on the way.
The recommendations are: point at the card always and draw a short tether when the window has to
sit away from it; one gold look with a number badge and "1 of 2" everywhere; one click acts when
there is exactly one thing to pick, Done when there are several; damage and blockers' splits on
the battlefield; the opponent sees the card being thought about, never your unfinished picks; a
wrong click says why, at the card.

---

## A. Every interaction type on the battlefield today

Read from the code at 1.95.0 (SOURCE unless marked). Shared plumbing: what a click means is
`interaction.ts` `questionOf` and `clickOn` (a card with exactly one option answers on the first
click; with several, `ActionPopup` opens); the worker asks one pick per question and its loops end
by themselves at the count (`MatchController.selectTargets`, `pickSeveral`,
`MatchCostDecision.pickCards`, `ManaPayment.pay`); the page answers some questions for the player
from a plan it was given (`GameScreen.tsx` `answeredForYou`: tray plans, `modeQueue`, `orderQueue`,
`openingQueue`, `handOrder`, the combat plan, `triggers.ts` `autoAnswer`).

"Clicks" counts every click for one typical case, payment included. "Opponent" is what the waiting
player sees (`server/.../AskingWords.kt` `doingWord`, `stops.ts` `doingLine` and `whatTheyDo`).

### A1. The table (36 types)

| # | Type (real card) | How today | Clicks | Eligible / selected / unavailable | Deselect | Confirm / cancel | Opponent sees | Evidence |
|---|---|---|---|---|---|---|---|---|
| 1 | Target, one (Shock at a creature) | board click on a card, a life circle or a stack card; bubble `TableQuestionWindow` (at most three listed) or `ChoiceWindow` | 3 (hand card, target, a Mountain), then the 5 s countdown or a 4th click | eligible: gold breathing `bf-choosable` + `Breath`, life `gs-choosable`; selected: `bf-chosen-target`, TARGET tag; unavailable: no mark, no reason | not possible (only Cancel all) | automatic at the count; act button "Cancel Shock" or Esc | "Choosing a target for ..." + the casting card; no beam until the spell is on the stack (RUN: `target-shock-other-player.png`) | `MatchController.selectTargets`, `GameScreen.tsx` `pick` |
| 2 | Targets, exactly N (Seeds of Strength, three targets) | as 1 | N | + "Chosen so far: A and B" (`ChosenLine`) | not possible | automatic at N, no Done | as 1 | `QuestionWindows.tsx` `ChosenLine` |
| 3 | Targets, up to N (Electrolyze's "one or two") | as 1 | k + "Done with k targets" | as 2; title "Choose up to two more targets" | not possible | `DoneButton` "Done with no target" from 0 when the minimum is 0 (a PASS), plus "Don't {verb}" (the CANCEL answer), plus the act button's Cancel | as 1 | `targetsTitle`, `DoneButton`, `TableQuestionWindow` `decline` |
| 4 | Divided amounts (Arc Lightning, Forked Bolt) | targets as 3, then the tray `DivideTray` with steppers; one target takes all unasked (`divideAll`) | 8 for three targets | prefilled `usualDivide`, "needs 3 ✓", "Damage left: n" | − stepper; targets can't be removed | Done once nothing is left; no cancel in the tray | THINK: nothing until on the stack | `CardTrays.tsx` `DivideTray`, `cardPlans.ts` `divideSteps` |
| 5 | Choose from a list (a colour, a creature type, a player) | `ChoiceWindow`: bubble (at most six short choices) or tray | 1 | `gs-option`; unpayable rows "(not enough mana right now)"; no other reason | n/a | first click; "Pass" when not mandatory | "Making a choice for their X" | `QuestionWindows.tsx` `ChoiceWindow`, `passWordFor` |
| 6 | Library search, opponent's hand, revealed cards (Rampant Growth, Thoughtseize) | tray `HiddenZoneTray`: tiles, filters, search | 1 (or k + Done for "up to") | offered tiles lit; in an opponent's hand the others disabled WITH the game's reason (`arrange.why`); picked `gs-win-tile-picked` + `PaySign` | click a picked tile (`unpick:`) except the last | each click answers; "Find nothing" / "Pass" / "Done"; none when mandatory | "Choosing from your hand" (to the hand's owner) | `CardTrays.tsx` `HiddenZoneTray` |
| 7 | Revealed cards with no tray (old path) | `QuestionBar` on the centre of the table | 1 per card | `bf-dim` + "Chosen" tag | not possible | its own "Done" (`gs-pass`) | "Choosing" | `GameScreen.tsx` `QuestionBar` |
| 8 | Modes, choose one (Abrade) | `ChoiceWindow` bubble | 1 | plain buttons | n/a | first click; **no Pass, Cancel or Esc** (the first mode is mandatory, `chooseModeForAbility` not in `CANCEL_KINDS`) | "Making a choice for ..." | `MatchController.chooseModeForAbility` |
| 9 | Modes, choose two / up to / paw prints (Fiery Confluence, Season of the Burrow) | bubble `ModesWindow`: rows with a ✓ (buttons, not tick boxes), a stepper where a mode may repeat | 3 for "choose two" | `gs-mode-on` ✓; `gs-mode-off` dims modes that no longer fit (no reason) | click again or − | Done ("Choose N more" until enough); no cancel | as 8 | `DiceWindows.tsx` `ModesWindow` |
| 10 | Yes / no (a "may" trigger, a replacement, a static choice) | bubble `ConfirmWindow` | 1 | main gold Yes, quiet No | n/a | Yes / No; copies "Yes to both", "Choose each one", "No to both" (Decision 32) | "Choosing" | `TriggerWindows.tsx` `ConfirmWindow`, `triggers.ts` `yesNo` |
| 11 | Pay or not (a ward cost, Rhystic Study's tax) | `ConfirmWindow` | 1 | | | "Pay" / "Don't pay"; for a cost the player started: the cost's own verb ("Sacrifice") + "Cancel" | "Choosing" | `ConfirmWindow` `act` branch |
| 12 | Optional costs (kicker, buyback) | `ChoiceWindow`, one cost at a time | 1-2 | list buttons | not possible | "No" = none on the first ask, "no more" later | "Choosing" | `MatchController.chooseOptionalCosts` |
| 13 | A number (X of Fireball, multikicker, choose a number) | bubble `NumberWindow` dial | 1 (starts at the most you can pay) | over-budget says why ("Costs {3}, more than you can pay now") | − | gold `gs-dial-go` ("Cast Fireball with X = 3"); "Pass" when not mandatory | "Choosing" | `QuestionWindows.tsx` `NumberWindow`, `dialWords` |
| 14 | Name a card (Pithing Needle) | bubble `NameWindow` search, or click a card on the table (`gs-nameable`); `QuestionBar` + `NameSearch` without a name layout | type + 1 | a card that can't be named says why; refused name `gs-name-refused` (role=alert) | n/a | the result; no pass or cancel | "Choosing" | `NameWindow`, `GameScreen.tsx` `nameCard` |
| 15 | Pay mana | click lands on the board; floating mana as listed buttons; bubble "Pay the mana"; "Still to pay" pips on the card | 1 per land | `bf-choosable` on what can pay | **no take-back of a tapped land** | automatic when paid; no auto-pay (by design, `ManaPayment`); Cancel or Esc | every step shown to both (mana balls, the pips) | `ManaPayment.pay`, `Board.tsx` `OwePill` |
| 16 | Costs that pick cards (sacrifice, discard, tap an untapped creature, convoke) | board click (W-005) or tray tiles; `PaySign` corner signs; a card picked to tap leans | N (automatic at N); convoke k + "Pass" | `bf-pay-picked` + `PaySign` | click again (`unpick:`), except the last | Cost kinds: Cancel / Esc; convoke's "Pass" means done | **not shown** to the opponent (picks go to the asking seat only) | `MatchCostDecision.pickCards`, `CostPicks`, `payPicks.ts` |
| 17 | Sacrifice as an effect (Diabolic Edict, Barter in Blood) | board click (W-005), with the "sacrificed before you" lead (`EarlierLines`) | N, automatic | choosable | not possible | automatic; Pass only when optional | "Choosing what to sacrifice · you choose next" | `MatchController.choosePermanents`, `pickSeveral` |
| 18 | Declare attackers | click your creatures (selected, local), then the defender's plate or a planeswalker or battle; act button "Attack with N"; "Attack with everything" | 3 for one attacker | selected `bf-marked` + gold tick badge (RUN `attack-selected.png`); declared `bf-attacking` + orange ATTACKING tag; can't attack: the reason from `WhyNot.attack` | Esc (unsent ones); click a declared attacker (`unattack:`) | act button locked while some are selected but not pointed; "Attack with one" sends; a refusal line `gs-combat-notice` (role=alert) | **each pointed attacker shows ATTACKING to the opponent before "Attack with ..."** (RUN `attack-pointed-other-player.png`: "1 attacking" on their plate, waiting line "Choosing attackers") | `combatPlan.ts`, `CombatChoices.declareAttackers` |
| 19 | Declare blockers | the same: blocker(s), then the attacker | 3 | `bf-marked`, then `bf-blocking` + BLOCKING | Esc; click a blocker again (`unblock:`) | "Block with one" / "No blocks" | as 18 | `CombatChoices` block loop |
| 20 | Combat damage, two or more blockers (Hill Giant double-blocked) | tray `DamageTray`, steppers, prefilled lethal in order | 1 (Done) | "needs N ✓" | − | Done once valid; no cancel | THINK: nothing until damage | `CardTrays.tsx` `DamageTray` |
| 21 | Trample split (Kalonian Tusker? no: Colossal Dreadmaw blocked) | automatic (lethal to each blocker, rest to the player) unless "Change split" (`bf-split`) was clicked at blocks, which opens `DamageTray` (planeswalker row, spec 0162) | 0, or 2 | | | | | `CombatChoices.assignCombatDamage`, `automatic` |
| 22 | Order triggers (two Soul Wardens' triggers) | tray `OrderTray`, pre-numbered | 1 (Done) | gold number | "Start over" only | Done; the last one implied | "Choosing" | `TriggerWindows.tsx` `OrderTray` |
| 23 | Order cards (Ponder, cards to the bottom) | tray `OrderCardsTray` | N−1 + Done | number + "next draw" caption | clicking a numbered card takes it back and every one after it | Done; "Any order"; "Shuffle instead" | "Choosing" | `CardTrays.tsx` `OrderCardsTray` |
| 24 | Scry / surveil (Opt) | tray `RowsTray`, two rows; a click moves a card across; "◀ Sooner" | 1 (Done) | the row a card is in | click again | Done; no pass | "Choosing" | `RowsTray` |
| 25 | Piles (Fact or Fiction) | trays `SplitTray`, `PilesTray` | k + Done / 1 | the pile a card is in | click to move back | Done / "Take this pile" | "Splitting the cards" / "Choosing a pile" | `CardTrays.tsx` |
| 26 | Dice, sector, sprocket, crank, dungeon | bubbles `DiceWindow`, `SectorWindow`, `SprocketWindow` (`PlaceChoices` light the cards on hover), `CrankWindow`, `DungeonWindow` | 1 | `gs-option` | n/a | first click; "Keep them" / "Don't swap" / "Don't crank" | "Choosing a sector" / "Choosing a dungeon"; dice shown to both (`RollsOverlay`) | `DiceWindows.tsx` |
| 27 | Mulligan and opening hand | own frame `OpeningHand` at the top of the table | 1 to keep; N + "Keep these six" | `gs-opening-on` / `-back`, tags "Goes back" | click again; picks past the limit ignored | named buttons | "Choosing their opening hand" | `OpeningHand.tsx` |
| 28 | Priority: pass / next | act button (`stops.ts` `passWords`: "To blocks", "End turn"...), "Let it all resolve" | 1 | | | the click | "Bob's move" + the step, or "May respond to your Shock" | `stops.ts` `passWords`, `waitingLine` |
| 29 | Response countdown | act button "Resolves in 5" with a ring; a pause circle; Space | 0 or 1 | | pause | **passes for you after 5 s** (owner-approved, Decision 33 kept) | | `GameScreen.tsx` countdown |
| 30 | Automatic pass "Passing. Nothing to play" | worker `PriorityStops.shouldAsk` | 0 | `gs-passing` with the reason | | automatic | | `PriorityStops` |
| 31 | Cancel / take back | act button "Cancel {card}" + Esc for `CANCEL_KINDS` (targets, which ability, mana, every cost kind); take-back for picked cost cards, attackers, blockers, discards, opening picks | 1 | | no take-back of a target or a tapped land | "Nothing is spent" / "The trigger does nothing." | | `matchText.tsx` `cancelWords` |
| 32 | The action pop-up (a card with several things to do: Chandra, a hand card that can't be played now) | own frame `ActionPopup`, centred over the card, above it (below it in the top 300 px), no pointer | 2 | rows with cost; greyed rows with the reason (`WhyNot`), "Not now." + reason | Close, Esc, click away | the row click | nothing | `GameScreen.tsx` `ActionPopup`; `MatchController` `notNow`, `missingPlays` |
| 33 | "Nothing to do" note | `NothingNote`, fades after about 2 s | | no reason | | | | `GameScreen.tsx` `pick`, `NothingNote` |
| 34 | Discard to hand size | click hand cards (`bf-picked`, lifted, red edge), then the act button "Discard two cards" | 2+ | idle "Choose a card" | click again; a pick past the count replaces the earliest | named act button; no cancel | THINK: "Choosing" | `discard.ts`, `GameScreen.tsx` `DiscardAct` |
| 35 | List choices | tray `ListTray` from the corner "List choices (N)" | +2 | unpayable rows dimmed with words | | Done; the Pass/Cancel word; "Hide the list" | | `QuestionWindows.tsx` `ListTray` |
| 36 | Keyboard | Space (hold: Peek; during the countdown: resolve now), Esc (six owners in rank order, Decision 22), R (replay a report), Tab focus; Enter/Space press a focused button | | | | **no key for Done, yes/no, pass outside the countdown, or a number** | | `keys.ts` `useKeyOwner`, `layers.ts` `ESCAPE_ORDER`, `GameWindow.tsx` `usePeek` |

(Row 21's card: a Colossal Dreadmaw blocked by two Grizzly Bears.)

### A2. Counts (SOURCE)

- **36 interaction types**, about **18 families** as a player feels them (target, divide, pick from
  a list, pick from a hidden zone, modes, yes/no, optional cost, number, name, pay mana, pay with
  cards, attack/block, damage split, ordering, rows and piles, dice and places, opening hand,
  priority).
- **7 ways to confirm:** first click submits; automatic at the count; a Done button; a named button
  ("Cast Fireball with X = 3", "Attack with two"); a "Pass" that means "done" ("Pass", "No", "Find
  nothing", "Don't crank"); a timer (Resolves in 5); the page answering from a plan.
- **11 "selected" looks:** inspect ring `bf-selected`; combat `bf-marked` + tick badge; discard
  `bf-picked` red lift; costs `bf-pay-picked` + `PaySign` + lean; targets `bf-chosen-target` +
  TARGET tag; tray tiles `gs-win-tile-picked` + `PaySign`; numbered tiles; mode ✓; opening tags;
  the row or pile a card sits in; the old bar's dim + "Chosen".
- **Frames:** 12 bubbles (TableQuestion, Choice, Number, Name, Confirm, CopyTarget, Dice, Sector,
  Sprocket, Crank, Dungeon, Modes), 10 trays (Choice, List, Order, OrderCards, Rows, HiddenZone,
  Split, Piles, Damage, Divide), 4 own frames that take answers (OpeningHand, QuestionBar,
  ActionPopup, the act button), plus the board's "Change split" button. `ChoiceWindow` is both.

### A3. Inconsistencies and rules-risk spots

| # | What | Evidence | Kind |
|---|---|---|---|
| I-1 | **Done or automatic at the same count.** Targets, sacrifices and cost picks submit on the Nth click (the last can't be taken back); modes, orders, rows, piles, damage and divide need Done. Within targets, "up to N" needs Done below N but not at N. | `selectTargets`, `pickSeveral`, `pickCards` vs `CardTrays.tsx`, `ModesWindow` | inconsistency |
| I-2 | **Six words for "I'm finished picking":** Pass (convoke, the table window), Done (a search once something is chosen), No (optional costs, which also means "no more"), "Find nothing", "Keep them", "Don't crank". | `passWordFor`, `HiddenZoneTray` | words (Standard 3 owns the words, this gate the behaviour) |
| I-3 | **Three "no" buttons on a "may" target** at once: "Done with no target" (a PASS: go on with none), "Don't deal 1 damage" (the CANCEL answer) and the act button's "Cancel Boggart Shenanigans" (the same CANCEL). | `TableQuestionWindow` `decline`, `DoneButton`, `Rail` cancel | inconsistency |
| I-4 | **No way back at the mode step.** Izzet Charm's "choose one" has no Cancel or Esc; Cancel appears only at the target or payment step. The X dial has only "Pass" (THINK whether Pass there cancels the cast). | `chooseModeForAbility` not in `CANCEL_KINDS` | rules-safe, but surprising |
| I-5 | **A Cancel where cancelling may be illegal.** A trigger's target question is always asked as not mandatory (`chooseTargetsFor` `mandatory=false`, `CANCEL_TARGETS` always listed), so a mandatory trigger (Flametongue Kavu's) shows "Cancel Flametongue Kavu / The trigger does nothing." THINK: what Forge then does with a mandatory trigger was not checked; a Lab scenario must settle it before the standard is built. | `MatchController.playTrigger`, `cancelWords` | **rules risk** (master prompt section 7: no Cancel where cancelling is illegal) |
| I-6 | **"Nothing is spent" can be untrue** after paying with a mana ability that can't be undone (a pain land's damage, a sacrificed Treasure). THINK: Forge refunds only undoable mana abilities. | `cancelWords`, `ManaPayment` | **rules-adjacent words risk** |
| I-7 | **A wrong click during targeting gives the wrong message** ("Nothing to do with this card right now"), never why it can't be targeted (hexproof, "you control", "nonblack"). Reasons exist for priority hand cards, combat and naming only. | `GameScreen.tsx` `pick`; `GameHost.offerUnavailable` callers | error feedback |
| I-8 | **The opponent's waiting line names the stack's top**, not what is being chosen: a trigger's target is chosen before it is on the stack, so they read "Choosing a target for their Mogg Fanatic" while Boggart Shenanigans' trigger is the one choosing (RUN, section C). | `stops.ts` `doingLine` (`board.stack[0]`) | **wrong information** |
| I-9 | **Two stepper styles** (the number dial vs the damage / divide / repeat-mode steppers), two minimums (damage 0, divide 1). | `NumberWindow` vs `gs-win-stepper` | inconsistency |
| I-10 | **Three ordering behaviours:** trigger order (click order, Start over only, last implied), card order (a click truncates from there), scry rows (move across, "Sooner"). No drag anywhere. | `OrderTray`, `OrderCardsTray`, `RowsTray` | inconsistency |
| I-11 | **Limits behave differently:** discard replaces the earliest pick; the opening put-back ignores extra picks; modes dim what no longer fits; costs and targets submit at the count. | `discard.ts` `togglePick`, `OpeningHand` `toggle` | inconsistency |
| I-12 | **Two undo models inside one cast:** a tapped land can't be taken back, a picked cost card can. | `ManaPayment` vs `CostPicks` | inconsistency |
| I-13 | **Attacks commit as you click.** The selection is local, but each pointed attacker goes into the engine at once and the opponent sees it marked ATTACKING before "Attack with ..." (RUN). | `combatPlan.ts`, `CombatChoices`, `GameHost.publishDecision` | perspective (hidden intent shown early) |
| I-14 | **The countdown and the automatic pass decide for you by design** (owner 2026-10-29; Decision 33 kept "Resolves in 5"). Flash on the opponent's main phase is unreachable unless the card is an "only now" card. | `PriorityStops`, countdown | rules-adjacent, owner-approved; listed, not reopened |
| I-15 | **Copies remembered by name.** After "Yes to all 3", a new trigger with the same name arriving before the count runs out would be answered for the player (THINK). | `triggers.ts` `endsCopies` | **auto-choose risk** |
| I-16 | **Old and new frames side by side:** `QuestionBar` still answers some questions in the centre with its own Pass/Done and the raw hint "Cancel (or Esc) backs out". | `GameScreen.tsx` `QuestionBar` | inconsistency |
| I-17 | **The keyboard covers little:** no Enter for the main answer, no key for yes/no or pass outside the countdown. Esc cancels only `CANCEL_KINDS`. | `keys.ts` | gap |
| I-18 | **While a spell is being cast, every window sits by the casting card,** even a question not about it (the anchor is keyed on `casting`, not on the question). THINK: rare (a trigger that fires mid-cast, Mindslaver). | `GameScreen.tsx` `questionWindow`, `castingAt` | anchoring |

---

## B. Where pointing windows point

### B1. Today's rule (SOURCE)

Every bubble (the 12 bubble frames above) is placed by ONE value, `anchor`, worked out in
`GameScreen.tsx` `questionWindow`:

1. **A card is being cast** (`castingAt`, spec 0110: the big card waits at the stack's next slot):
   `castingWindowAnchor` → `anchorByCard` with `orAbove`: left of the casting card, then right,
   then above; if none fits, **left of the casting card anyway** (fallback = the casting card),
   covering whatever is there.
2. **Otherwise** `askingCardAnchor`: only when the worker names the card (`about.card`, set by
   `GameHost.offerSubject` for a card on the battlefield or in the asker's hand) **and** the
   question's kind is `ability` or `card`. A hand card: above it. A battlefield card: the side with
   more room, then the other.
3. **Anything else, or when no side fits: the stack's spot**, `stackSpotBoxes(geometry,
   max(1, stack.length))[0]`: left of the stack's top card, pointing right at it. **With an empty
   stack this is the empty first slot.** A trigger (`about.kind` "trigger") and a spell
   (`about.kind` "spell") always go here.

`anchorByCard` (`GameWindow.tsx`) accepts a side only if the whole bubble (380 px wide, assumed
240 px tall, `BUBBLE_H`) is on the table, **entirely left of the stack column**
(`box.x + box.w <= stack.x - inset`), not over the stack's top spot, and not over any card the
question needs clicked (`avoid` = every card in `question.onBoard`).

Three consequences (SOURCE, then RUN):

- **The right-end column never passes.** A card whose left edge is right of the stack column's
  left edge (`stack.x`) has no room on its right (that is the stack) and its left-side bubble ends
  18 px from the card, past `stack.x`. RUN: Bonesplitter at x 1536, the stack column's left edge
  about 1386, so both sides fail and the window falls back to the empty stack slot at x 1086-1466,
  y 430, pointing at nothing 380 px above Bonesplitter (`equip-bonesplitter.png`). The front line's
  right end (specs 0163/0164: equipment, auras, other noncreatures, and in combat the creatures
  that stay home) is exactly this column.
- **A trigger points at the stack before it is there.** In Forge a trigger's targets are chosen as
  it is put on the stack, so while you choose, the stack's top is something else (the spell that
  caused it) or nothing. RUN: Boggart Shenanigans' trigger target window points at Mogg Fanatic's
  ability on the stack (section C); 0172's `copies.png` shows two copies' window pointing at an
  empty slot.
- **A low card gets a high arrow.** `bubbleSpot` clamps the bubble's top to 60% of the screen height
  and the pointer is drawn 26 px below the bubble's top (`.gs-bubble-pointer`), so a side bubble
  beside a card in the bottom land row (y above 648 at 1080) points above the card. THINK on
  screen; no land asks a question in the run made (a land with an ability, e.g. Mutavault, would).

The other pointing pieces:

- **The action pop-up** (`ActionPopup`) has no pointer. It is centred over the card's middle,
  above it (below it when the card is in the top 300 px), clamped to the table's edges. It ignores
  the stack and the hand, and its clamp uses the whole screen's width, so on a right-end card it
  runs off the table onto the side rail: RUN `popup-chandra.png`, Chandra's pop-up at x 1395-1775
  covers the turn list and the act button (section C).
- **The dice toss** (`RollsOverlay`) plays at the stack's spot (no pointer).
- **Away and pause windows** point at the absent player's plate (as designed, spec 0128).
- **Trays, the opening hand, the old question bar** do not point (bottom, top, centre).

### B2. The table: every pointing window × every place the card can be

Key: **C** = beside the card (correct); **K** = beside the casting card (correct); **S** = the stack's
top card (correct when that card IS the one asking); **S✗** = the stack spot, wrong (an unrelated
stack card, or an empty slot); **K✗** = beside the casting card for a question not about it;
**H✗** = beside the card but pointing above it; **—** = cannot happen. Each ✗ cell is a wrong cell.

Places: **Hand** = an ability of a card in your hand (cycling, ninjutsu, channel). **Middle** =
a creature line on your side, left of the stack column. **Edge** = the bottom land row, or a card on
the opponent's side near the top. **Right end** = the front line's right end, inside the stack
column (specs 0163/0164: equipment, auras, artifacts, enchantments, creatures at home in combat).
**Stack** = asked while it resolves (it is the stack's top). **Cast** = a card being cast. **Trigger
→ stack** = a trigger being put on the stack (its source on the battlefield, or gone). **No card** =
a question about no card (a player's choice at cleanup, the game's own).

| Window family | Hand | Middle | Edge | Right end | Stack | Cast | Trigger → stack | No card |
|---|---|---|---|---|---|---|---|---|
| Question / targets (`TableQuestionWindow`) | C above; S✗ if a needed card is under it | C; S✗ if the targets surround it | C or H✗ (low card); S✗ if no side clears | **S✗ (Bonesplitter's equip, RUN)** | S | K (RUN Shock) | **S✗ (RUN Boggart)** | S✗ |
| Choice (`ChoiceWindow` bubble) | C / S✗ | C / S✗ | C / H✗ / S✗ | **S✗** | S | K | **S✗** | S✗ |
| Number (`NumberWindow`) | C (X in a cycling cost: rare) | C (an X ability, Walking Ballista) | C / H✗ | **S✗** (an X ability of an artifact) | S (choose a number) | K (Fireball) | S✗ (a trigger with X: rare) | S✗ |
| Name (`NameWindow`) | — | C (an ability that names) | C / H✗ | **S✗** (Pithing Needle's later abilities: none; Sorcerous Spyglass: as it enters = stack) | S (Pithing Needle as it resolves) | K (Meddling Mage? no: as it enters = S) | S✗ (a trigger that names) | S✗ |
| Choose one (`ChoiceWindow`, modes) | — | C (a modal ability) | C / H✗ | **S✗** (a modal artifact ability) | S | K (Abrade) | **S✗** (a modal trigger: Charming Prince) | — |
| Modes (`ModesWindow`) | — | C | C / H✗ | **S✗** | S | K (Fiery Confluence) | **S✗** (Goblin Cratermaker? no: a trigger with "choose two": Shadrix Silverquill) | — |
| Dice (`DiceWindow`) | — | C (a dice ability) | C / H✗ | **S✗** | S (Delina) | K | S✗ | S✗ |
| Sector (`SectorWindow`) | — | — | — | — | S (as it resolves) | — | S✗ | S✗ |
| Sprocket (`SprocketWindow`) | — | — | — | — | S (assembling) | — | S✗ | S✗ |
| Crank (`CrankWindow`) | — | — | — | — | — | — | — | S✗ (cranking at your upkeep: no card; the sprocket's Contraptions are on the battlefield) |
| Dungeon (`DungeonWindow`) | — | — | — | — | S (venture as it resolves) | — | S✗ (a venture trigger) | S✗ (the initiative) |
| Trigger confirm (`ConfirmWindow`) | — | C (an ability's cost confirm: Mogg Fanatic's sacrifice, RUN) | C / H✗ | **S✗** | S ("may" at resolution) | K (a cost confirm while casting) | S✗ (an optional trigger asked before the stack) | S✗ |
| Copy-target (`CopyTargetWindow`) | — | — | — | — | — | — | **S✗ (0172 `copies.png`: empty slot)** | — |
| The action pop-up (`ActionPopup`) | over the card, above it | over the card, above it (RUN) | below it in the top 300 px; above in the land row | **above it, off the table over the side rail (RUN Chandra)** | n/a (a stack card opens its close-up) | n/a | n/a | n/a |

Count: 13 families × 8 places = 104 cells; 60 can happen; **27 are wrong (✗)**, of which 9 always
(every right-end column cell and every "trigger → stack" cell), the rest only when no side clears.
(The "can happen" calls are THINK per card; the wrong-cell mechanism is SOURCE; four are RUN.)

### B3. Windows that cover what they ask about

- **The yes/no copies window covers the stack item's caption** ("Next: your trigger. Two on the
  stack.") and its number and face badges (1.95.0, `local/notes/phase-12/shots/0172/yesno-copies.png`):
  the bubble's box is checked against the stack's top card only (`overlapping(box, stack)`), not
  against the caption under it or the badges left of it (`stackBadgeRects`,
  `stackCaptionBottom`). The same happens for every left-of-stack bubble whose height reaches the
  caption (THINK: most). RUN in this pass: see section C.
- **The casting-card fallback covers targets:** when neither side nor above clears, the window is
  left of the casting card anyway (spec 0068's own bug, Swords to Plowshares hiding its creature, can
  come back on a crowded left side) (SOURCE).
- **The action pop-up over the right-end column** can cover the stack (THINK).
- **The bubble's height is assumed (240 px).** A taller window (a choice list, a long sentence, the
  copies window at about 330 px) is checked as if it were 240, so it can run onto cards the check
  thought were clear (SOURCE `BUBBLE_H`; RUN the copies window measures 330 px).

---

## C. Real screenshots (stack B, port 8081, 1.95.0 code)

How they were made: a temporary Playwright script (deleted afterwards) played two real games on
stack B with a 60-card test deck (Mountain, Island, Raging Goblin, Bonesplitter, Shock, Mogg
Fanatic, Boggart Shenanigans, Abrade, Opt, Prodigal Pyromancer, Hill Giant, Fiery Confluence,
Chandra, Torch of Defiance) and Lab deals (`PROXIC_TEST_DEALS`), host RudeLeft against guest Pat,
1920×1080, real mouse clicks. Each shot was taken with the waiting player's screen at the same
moment (`*-other-player.png`) and the window, pointer, stack and card boxes were measured
(`g6-facts.json` in the scratchpad, numbers quoted below). The test deck has no pictures, so card
faces show as flat colours; that is the test deck, not a defect.

Folder: `local/notes/phase-12/shots/gate6/` (git-ignored, kept). One known artefact: before
each shot the script parked the mouse at the screen's left edge, so in the targeting shots the
aiming beam runs from the card to the left edge. That beam follows the mouse; it is not a bug.

| Shot | What it shows | What is wrong (RUN) |
|---|---|---|
| `opening-play-or-draw-host.png` | the play-or-draw choice | nothing found (own frame, top of the table) |
| `opening-hand.png` (+ other) | the opening hand window | nothing found; the opponent sees "Choosing their opening hand" |
| `pay-mana.png` (+ other) | Opt being cast (second game; the first game's Bonesplitter payment measured the same): "Pay the mana" beside the casting card, the Island lit, the pip under the card | correct anchor (window x 988-1368, pointer at the casting card). The act button "Cancel Opt / It goes back to your han..." is cut off |
| equip (first game; the file was replaced by the second game's, C2; measured in `g6-facts.json`) | **the owner's case.** Equip {1}: Bonesplitter at the front line's right end (x 1536, y 846) | the window (x 1086-1466, y 430-625) points at y 453, **at the empty stack slot, about 390 px above Bonesplitter**. Nothing on the board ties the window to Bonesplitter |
| `attack-selected.png` (+ other) | Raging Goblin clicked as an attacker (gold tick badge) | the act button is locked until the goblin is pointed at a defender, but nothing on the board says so (only the act button's words) |
| `attack-pointed.png` (+ other) | the goblin pointed at Pat's plate, before "Attack with one" | **the opponent already sees ATTACKING and "1 attacking"** on their plate before the attack is sent (I-13). On the attacker's own screen no arrow joins the goblin to the plate |
| `target-shock.png` (+ other) | Shock, "Choose any target": beside the casting card, Hill Giant and Pat's life lit | correct anchor. The opponent's screen shows the casting card and "Choosing a target", **no sign of what is being aimed at** (by design today) |
| `target-fanatic.png` (+ other) | Mogg Fanatic's ability after the sacrifice: "Deal 1 damage, Choose any target" | correct anchor (window right of Mogg Fanatic, x 944-1324). The act button "Cancel Mogg Fanatic / The ability is not used...." is cut off mid-sentence; **the Fanatic is already sacrificed, so "not used" with nothing said about the sacrifice** reads as if it comes back (THINK: Forge returns a sacrificed cost card on cancel? not checked; it must be, or Cancel is unsafe, see E) |
| `window--8.png` (+ other) | Mogg Fanatic's cost confirm "Sacrifice Mogg Fanatic?" with Cancel / Sacrifice | the bubble sits left of the Fanatic and **covers the equipped Raging Goblin and Bonesplitter's strip** (x 431-811 over the goblin at about x 712-808): the check avoids only cards the question needs clicked. The act button says "YOUR ANSWER / Your choice is on the battlefield" while the answer is in the window |
| `target-boggart-trigger.png` (+ other) | Boggart Shenanigans' trigger (Mogg Fanatic died): "Choose a target player or planeswalker" | **the window points at Mogg Fanatic's ability on the stack, not at Boggart Shenanigans** (bottom right, x 1536). Two "no" buttons: "Don't deal damage" in the window and "Cancel Boggart Shenanigans / The trigger does nothing..." on the act button (I-3). **The opponent reads "Choosing a target for their Mogg Fanatic"** (I-8, wrong card) |
| `window--10.png` (+ other) | the same trigger's "may": "Deal 1 damage? Targeting Pat", No / Yes | asked a **second** time: the "may" was already answerable at the target step ("Don't deal damage"). The window (x 1086-1466, y 450-719) **covers the stack caption** ("...ur trigger. Two on the stack.") and touches the stack's "2" badge (B3). Act button "Your choice is on the battlefield" is wrong again |
| `choose-one-abrade.png` (+ other) | Abrade's "Choose one" | **Abrade is still in the hand** (bottom centre); the window points at the empty stack slot (y 453), not at the card. No Cancel anywhere (I-4) |
| `target-abrade.png` (+ other) | Abrade's target after the mode: Hill Giant and the goblin lit | correct anchor once the card is cast. **The opponent sees a face-down card back** as the casting card while Shock showed its face: the waiting player cannot tell what is coming (THINK: a modal spell is shown once its mode is announced; whether that is the rule-correct moment needs the worker, not this pass) |
| `popup-pyromancer.png` (+ other) | the action pop-up on Prodigal Pyromancer (summoning sick) | good: the greyed row says why ("It came in this turn, so it can't tap yet"). No pointer and it sits above the creature row, over the opponent's half (fine here) |
| `modes-fiery-confluence.png` (+ other) | Fiery Confluence "Choose three", three steppers | **Fiery Confluence is still in the hand**; the window points at the empty stack slot. A stepper row per mode, a disabled "Choose three more". The opponent sees "Making a choice" with no card named |
| `popup-chandra.png` (+ other) | the action pop-up on Chandra, Torch of Defiance (right-end column) | **the pop-up (x 1395-1775, y 386-834) runs off the table onto the right rail, covering the turn list and the act button.** The −7 row says why it is greyed ("Needs 7 loyalty (it has 4)") |
| `scry-opt.png`, `equip-bonesplitter.png`; blockers and damage split | see C2 | |

### C2. The second game (scry, blockers, damage split)

A second, shorter game was dealt for the scry, the double block and the damage split.

| Shot | What it shows | What is wrong (RUN) |
|---|---|---|
| `scry-opt.png` (+ other) | Opt's "Scry 1" tray (the question kind is `willPutCardOnTop`, a two-row tray), Done | the tray sits at the bottom with no pointer and **covers the hand**; Opt waits on the stack at the right, unconnected. A one-card scry needs a move plus Done (2 clicks for a yes/no). The act button again says "Your choice is on the battlefield". The opponent's screen is right: "Making a choice for their Opt", the card hidden |
| `equip-bonesplitter.png` | (this second game also drew Bonesplitter; its shot replaced the first game's) "Equip Bonesplitter, Choose a target creature you control", Bonesplitter alone at the right-end column (x 1536, y 846) | **the same bug, cleaner:** the window points at the empty stack spot (y 453) with nothing there; Hill Giant is lit, Bonesplitter is not marked |

**Not captured: blockers and the damage split** (`block-selected`, `block-guest`, `damage-tray`).
In both games the guest's Raging Goblins died or attacked before two could block Hill Giant
together (the script could not force the guest's board), and each game took about 25 minutes, so
I stopped rather than run a third. Sections A (rows 19-21) describe them from the code; the
blocker look is the same as `attack-selected.png` (gold tick badge) by the shared `bf-marked`
style (SOURCE). A targeted Lab scenario (two blockers on one attacker) would capture them for the
canvas.

### C3. What the screenshots add to sections A and B

- The anchoring bug is one mechanism with **four visible faces**: a right-end card (Bonesplitter),
  a trigger (Boggart Shenanigans), a modal spell before it is cast (Abrade, Fiery Confluence),
  and a "may" trigger's second question. In five of the eleven pointing windows shot, the pointer
  points at the stack's empty slot or a different stack card.
- **The mode question comes before the card is cast** (Forge announces modes first), so
  `castingAt` is empty and the window falls to the stack spot while the card waits in the hand.
  This was not visible in the code reading alone (I-18's mirror image).
- **The action pop-up is not kept on the table.** Its clamp uses the whole screen width, so on the
  right-end column it covers the side rail (turn list, act button).
- **The act button's words lag the question.** "YOUR ANSWER / Your choice is on the battlefield"
  shows while the answer is in a window (three shots), and two Cancel captions are cut off.

---

## D. Design directions for the owner

Each decision has two or three options, each concrete enough to draw on the canvas, and a
recommendation. "Today" is the 1.95.0 behaviour. Every example uses real cards.

### D1. Where a pointing window points, and what happens when there is no room

Game example: you activate Bonesplitter's Equip. Bonesplitter stands at the front line's right
end, next to the stack.

| | Option | Drawn as |
|---|---|---|
| **A (recommended)** | **Always point at the card the question is about.** Hand card: above it. Battlefield card: beside it (more room first), then above or below. A trigger: at its source card while you choose (Boggart Shenanigans on the battlefield; a source that has left: its card in the graveyard or the stack card once there). A spell or a mode before casting: the card in the hand, lifted. While casting: the casting card (today). While resolving: the stack card (today). No card (cleanup, the game's own question): a fixed spot at the table's centre with no pointer. **No room beside the card:** the window goes to the nearest free spot and a short gold tether (the same line style as the arrows, Standard 2) joins it to the card; the card gets the gold "asking" ring. | Bonesplitter: window to its left at its own height (allowed over the empty stack column when the stack is empty), pointer at Bonesplitter. Crowded: window over empty felt, tether to Bonesplitter |
| B | **One fixed spot for every window** (table centre-right, above the act button) with no pointer; the card asked about gets the gold "asking" ring and a tether. | Bonesplitter ringed, the window always in the same place |
| C | **Fix the bugs only.** Keep today's rule; let the right-end column use the stack column when the stack is empty; send triggers to their source; send modes to the hand card; clamp the pop-up to the table. | today's pictures, minus the empty-slot pointers |

Why A: it is what the owner asked for (the window points at what it is about), it keeps today's
correct cases unchanged (casting, resolving), and the tether covers every crowded case without a
wrong pointer. B is simpler but loses "beside the card" that players already know from 0057/0110.
C leaves the 240 px height guess and the cover-the-caption cases.

Rule in A also: **a window never covers the card, the caption or the badges it asks about** (the
check uses the window's real measured height and the stack caption and badges, not only the stack's
top card); the pointer is drawn at the card's centre height, not 26 px from the window's top.

### D2. One look for "you can choose this", "chosen", "can't"

Game example: Electrolyze (one or two targets) with Hill Giant and Raging Goblin on the table,
one goblin with hexproof (Gladecover Scout).

| | Option | Drawn as |
|---|---|---|
| **A (recommended)** | **One gold family everywhere:** choosable = the gold breathing edge (today's targets); chosen = solid gold edge + a gold number badge in the corner (1, 2, 3) + the counter "1 of 2" in the window; can't = no glow, and on hover or click a short reason note at the card. The same on cards, life circles, stack cards and tray tiles. Combat keeps its own colours for attacking/blocking (Standard 2) but uses the same "chosen" badge before sending. | Electrolyze: Hill Giant "1", the goblin breathing, Gladecover Scout plain; window "1 of 2 chosen" |
| B | Keep each family's look (combat ticks, cost corner signs, target tags) but put the same "1 of 2" counter in every window. | today's looks + a counter |
| C | Ticks for everything (a tick badge as in combat). | a tick on every chosen card |

Why A: eleven looks become one; numbers show order where order matters (divide damage, ordering);
it needs no tick boxes (Decision 32). Cost corner signs (`PaySign`, spec 0070, owner-approved
looks) would become the number badge's "what it pays" variant, not be removed.

**Deselect (same decision):** A also proposes that a second click on a chosen card takes it back
everywhere, **targets and tapped lands included**. Targets need a worker change (today each target
goes to Forge as it is clicked); tapped lands can be taken back only for mana abilities Forge can
undo (a basic land yes; a Treasure or a pain land's damage no: those say why).

### D3. Confirm, cancel, decline, and Done vs automatic

Game example: Boggart Shenanigans' "may deal 1 damage to target player" trigger.

| | Option | Drawn as |
|---|---|---|
| **A (recommended)** | **Exactly one pick needed → the click is the answer** (Shock's target, a mode of Abrade, a yes/no). **More than one, or "up to" → a gold Done showing the count** ("Done, 2 chosen"), never automatic at the count. **One decline button, named for the effect**, only for a "may" ("Don't deal damage"), in the window's right corner. **Cancel {card}** only where cancelling is legal (a spell or ability you started), on the act button + Esc, saying what comes back ("Shock goes back to your hand, your lands untap"). **No Cancel on a mandatory trigger**; the "may" is asked once, at the target step. | Boggart: window at Boggart Shenanigans, Pat's life lit, one "Don't deal damage" button, no act-button Cancel, no second "Deal 1 damage?" window |
| B | Done always (every question, even one pick), Cancel always where legal. | one more click per spell |
| C | Today's rules, minus the duplicates: remove "Done with no target", remove the second "may" question, keep the automatic count. | today minus two buttons |

Never auto-choose: the page never answers a question for the player except plans the player
made (copies "Yes to all", combat plans) and the owner-approved countdown/auto-pass (I-14, not
reopened). I-15 (copies remembered by name) must be fixed whichever option.

### D4. What moves from a window to the battlefield, and what stays a window

Game example: Hill Giant blocked by two Raging Goblins; you split its 3 damage.

| | Option | Drawn as |
|---|---|---|
| **A (recommended)** | **Anything visible on the table is chosen on the table:** targets, permanents for costs, sacrifices, attackers/blockers, **combat damage and divided damage** (a small − n + stepper on each chosen card, the total at the attacker or the casting card, Done in the window). **Stays a window:** hidden zones (library, hand, revealed), ordering (triggers, cards), modes, numbers, names, dice/sectors/dungeons, piles, scry rows, yes/no. | Hill Giant with "3 left"; each goblin "− 1 +"; window "Done" |
| B | Today's split: damage and divide stay trays (they work, and the tray shows every number together). | today |
| C | Move also scry and ordering onto the table (cards lifted over the library). | scry cards over the library pile |

Why A: Amendment 12 ("no popups where a click can do"), and the damage tray today hides the
creatures it is about. C moves private cards onto the shared table view, where hidden information
must stay hidden from the opponent; not recommended.

### D5. What the waiting opponent sees

Game example: you put Boggart Shenanigans' trigger on the stack and choose its target.

| | Option | Drawn as |
|---|---|---|
| **A (recommended)** | **The card being thought about, ringed, and a correct waiting line** ("Choosing a target for their Boggart Shenanigans"), never the unfinished picks. Attackers and blockers are shown to the opponent only when sent ("Attack with two"), not per click. | opponent: Boggart Shenanigans ringed, the line names it |
| B | Live aims: the opponent sees each target as it is picked (like the payment today). | dotted aim lines on the opponent's screen |
| C | Today, with only the waiting line fixed. | today |

Why A: it shows *what* without revealing *intent* before it is final (B would let the opponent
react to half-made choices; payments are already public by rule once paid). Making attackers
local until sent needs the combat plan sent as one answer (worker change, section F).

### D6. Wrong clicks and recovery

Game example: choosing Shock's target, you click Gladecover Scout (hexproof).

| | Option | Drawn as |
|---|---|---|
| **A (recommended)** | **A short reason note at the card** from the game ("Hexproof: can't be the target of your spells"), 3 s, nothing else changes; picks made so far are kept. Refusals by the game after sending (a combat requirement, an illegal split) keep today's red line (role=alert) and keep the picks. | a small dark note under Gladecover Scout |
| B | A shake of the card and no words. | |
| C | Today ("Nothing to do with this card right now"). | |

Why A: the reasons already exist for hand cards, combat and names (`WhyNot`); targets need the same
(worker work, section F).

### D7-D10. Smaller decisions found on the way

- **D7. The act button during a window.** A: while a window holds the answer, the act button shows
  only Cancel (if legal) or nothing, never "Your choice is on the battlefield" (recommended).
  B: today's words. Example: Mogg Fanatic's "Sacrifice Mogg Fanatic?" window (`window--8.png`).
- **D8. The action pop-up stays on the table** (recommended) and points at its card like the
  other windows (D1's rule); or B: keep it centred over the card, clamped to the table only.
  Example: Chandra, Torch of Defiance in the right-end column (`popup-chandra.png`).
- **D9. Keyboard.** A: Enter = the window's main gold button, Esc = decline / cancel where legal,
  1-9 = pick list rows (recommended). B: Enter only. C: today.
- **D10. Ordering.** A: one ordering model: click in order, a number badge, a click on a numbered
  card takes back it and the ones after, "Start over" (recommended; today's card-order rule).
  B: drag to order. Example: two Soul Warden triggers, Ponder's three cards.

---

## E. Rules safety, per proposal

| Proposal | Rules risk | How it stays safe | Proof needed before build |
|---|---|---|---|
| D1 anchoring | none (where a window sits) | display only; the question and its options are unchanged | the anchor tests per family × place (F) |
| D2 one look | none, if "choosable" still comes only from the worker's offered options | the page never computes legality; a reason note text comes from the worker | e2e: an illegal card never shows the gold edge |
| D2 deselect a target | **medium**: Forge takes targets one at a time (`MatchController.selectTargets`) | the page collects targets and sends them together at Done, or the worker supports "remove the last target" through Forge's own target selection; never an edit after the spell is on the stack | a Mechanics Lab scenario per target shape (one, exactly N, up to N, divided) |
| D2 take back a tapped land | **high** for mana that can't be undone | only lands whose mana ability Forge marks undoable; others say why | Lab: basic land, Treasure, pain land |
| D3 one click / Done | low | the count and minimum come from the worker (today's `min`/`max`) | targeted e2e per kind |
| D3 no Cancel on mandatory triggers (I-5) | **high**: must not let a player skip a mandatory trigger | ask the worker whether the trigger is optional; offer Cancel only when Forge allows it | a Lab scenario with Flametongue Kavu (mandatory) and Boggart Shenanigans (may) |
| D3 "may" asked once | **medium**: Forge asks "optional" and "targets" separately | the page answers the second ask from the first only if the worker marks them as the same trigger instance; never by name (I-15) | Lab: two Boggart Shenanigans triggers at once |
| D3 cancel words (I-6) | low (words) but wrong words are a rules-adjacent lie | words from the worker's actual refund | Lab: cancel after a Treasure |
| D4 damage on the board | **medium**: lethal-first ordering, deathtouch, trample to a planeswalker (spec 0162) | the worker keeps validating the split (today's `assignCombatDamage` checks); the board is only another input | today's damage scenarios rerun with board input |
| D5 attackers sent at once | **medium**: Forge declares attackers per creature with requirements ("attacks each combat") | send the whole plan as one answer; the worker applies it and refuses with reasons (today's `CombatChoices` refusal path) | combat Lab scenarios (must attack, can't attack alone, menace blocks) |
| D5 waiting line | none | names the worker's decision subject, not the stack top | unit test on `doingLine` |
| D6 reason notes for targets | none if the reason comes from Forge | a new `WhyNot` for targets (hexproof, shroud, protection, "you control") | unit tests on the reasons |
| D7-D10 | none | display and input only | targeted e2e |

Hidden information (AGENTS hidden-id rules): D5 must not send the asker's unfinished picks to the
opponent; D4 keeps hidden zones in windows; the reason note for an opponent's hidden card must not
name it.

## F. Build split, size and tests

Following the lean build brief: per-spec targeted checks + one real-click game; full suites via CI.

| Spec (proposed) | What | Where | Size | Tests |
|---|---|---|---|---|
| G6-1 Windows point at their card | D1 + D8 + B3 (real height, caption and badge avoid, pointer at card height, tether, pop-up on the table, trigger → source, mode → hand card) | frontend: `GameScreen.tsx` (`askingCardAnchor`, `castingWindowAnchor`, `ActionPopup`), `GameWindow.tsx` (`anchorByCard`, `bubbleSpot`); worker: `GameHost.offerSubject` to name a trigger's source | medium | a unit test table: 13 families × 8 places (section B2) with no wrong cell; one Playwright shot set like section C |
| G6-2 Wrong-card waiting line + opponent ring | D5 (line and ring only) | `stops.ts` `doingLine` reads the decision's subject | small | unit tests; the Boggart shot on both screens |
| G6-3 One choosing look | D2 look, D7, D10 | frontend CSS + `Board.tsx`, trays | medium | visual shots per family; the Gate 5 word checks |
| G6-4 Done / one-click / decline / cancel | D3 (I-1, I-3, I-4, I-5, I-6, I-15), D9 | worker (`MatchController.playTrigger` optional flag, cancel words) + frontend windows | large | Lab scenarios listed in E; targeted e2e |
| G6-5 Take back targets and lands | D2 deselect | worker (collect targets, undoable mana) + frontend | large | Lab per target shape and mana kind |
| G6-6 Reasons for wrong clicks | D6 | worker `WhyNot` for targets + the note | medium | unit tests on reasons; one e2e click on a hexproof creature |
| G6-7 Damage and attackers on the board | D4, D5 (attack as one answer) | worker `CombatChoices` + `Board.tsx` steppers | large | combat Lab scenarios; damage e2e |

Order: G6-1 and G6-2 first (the owner's bug, small risk), then G6-3, G6-6, G6-4, then G6-5 and
G6-7 (biggest rules risk). G6-1 alone fixes every wrong cell in B2.

## G. Earlier decisions and specs a proposal would overturn

| Earlier | What it says | Overturned by | How |
|---|---|---|---|
| spec 0057 item 6 | a window with no card goes to the stack's spot | D1 A | only for resolving questions; others go to their card or the fixed spot |
| specs 0068 / 0110 | the casting card's window: left, right, above, else left anyway | D1 A | keep the order; replace "left anyway" with the tether |
| specs 0163 / 0164 | the right-end column | none | kept; D1 stops windows failing there |
| Amendment 17 (Done) | Done for trays | D3 A | widened: Done for every multi-pick |
| Amendment 21 (mode ticks) | ✓ on modes | D2 A | the ✓ becomes the number badge (Decision 32 kept: no tick boxes) |
| Phase 9 W-14 (combat selection) | per-click declare | D5 A | the plan is sent as one answer |
| spec 0061 (discard) | a pick past the count replaces the earliest | D2 A / D10 | one rule for limits (to decide on the canvas) |
| spec 0070 (pay marks) | corner signs on cost picks | D2 A | kept as the badge's variant |
| owner 2026-11-03 (pop-up centred over the card) | the action pop-up's place | D8 A | pointed and on the table |
| owner 2026-10-29 auto-pass; specs 0005 / 0028 / 0035 countdown; Decision 33 | automatic pass, 5 s countdown | none | listed only, not reopened |
| Amendment 12 (no popups where a click can do) | | none | kept and extended (D4) |
| Decision 32 (no tick boxes) | | none | kept |

---

## Evidence notes

- Code read at 1.95.0 (main); code references are by file and function only.
- Screenshots: `local/notes/phase-12/shots/gate6/` and, from spec 0172, `local/notes/phase-12/shots/0172/`
  (`equip.png`, `copies.png`, `yesno-copies.png`).
- Stack B (port 8081) ran the image built from this worktree after the 0172 code; later commits were
  e2e-only and VERSION, so the game code was 1.95.0. Stack A (port 8080) was not touched.
- The temporary script and `frontend/test-results` were deleted after the runs.
