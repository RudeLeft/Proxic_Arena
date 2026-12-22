# Gate 4 proposal: the battlefield's layers (what sits above what, and who takes the click)

*A dated proposal, kept as it was written. What the owner approved is `../PHASE_12_APPROVED_STANDARDS.md` Standard 1, with its Decisions. (2026-12-22, a documentation check.)*

Phase 12, Gate 4, Battlefield Presentation Layer Architecture (master prompt section 4).
Written 2026-12-09 on branch `p12` (main 76621859, 1.91.1). A proposal only: nothing here is
approved, nothing in the game changes until the owner picks an option on Canvas 4 (master
prompt 11B; Decisions 1, 3, 7, 13, 16).

Canvas: `local/notes/phase-12/canvases/canvas-4-layers.html` (pictures `canvas-4-p1.png` to
`canvas-4-p6.png`, questions `canvas-4-q1.png` to `canvas-4-q5.png`). Sources: the Gate 2
inventory `inventory/layers-and-input.md` (131 layer numbers, 17 stacking contexts, the 36-row
effective order, arrow cases AC-01 to AC-08, findings F-LAY-01 to F-LAY-15), the real-screen check
`inventory/on-screen.md` (F-SCR-01, F-SCR-02, the AC confirmations), `docs/architecture/BATTLEFIELD_RENDERING.md`,
the Phase 10 exit gate, and the code (`effects.ts`, `battlefield.css`, `game.css`, `Arrows.tsx`,
`AimPointer.tsx`, `Board.tsx`, `GameScreen.tsx`, `GameChat.tsx`).

Labels: RUN = measured (on the real screen or the inventory's skeleton page), SOURCE = read in the
code, THINK = my judgement.

## The problem in one paragraph

The owner saw combat arrows above a component in some situations and under it in others. The
inventory found four mechanisms, not one bug (RUN + SOURCE): the whole game screen is one flat
list of layer numbers (`.gs-screen` is the only real stacking context; `.bf-board`, `.bf-rail`
and `.bf-cards` make none); the settled arrows sit at one fixed number (4800) in the middle of the
card families (battlefield cards under, stack, fans, hand and casting card over); the arrow is
drawn by two pieces on two levels (AimPointer at 26000 while aiming, `svg.bf-lines` at 4800 once
chosen); and the rail is a sealed box at level 0, so lists that open out of it are under every
card, which spec 0086 worked round by lifting the whole rail to 9000 while a dungeon map steps.
Panel 1 of the canvas shows the four on real 1.91.1 screenshots.

## 1. The semantic layer list

Twenty-four named layers, bottom to top, derived from the inventory's effective order. "Keep"
means today's order already matches; "change" means the order moves. Marks ON a card (tabs,
counters, badges, highlights, seals, pay ribbons) are part of the card and never a screen layer
of their own; they follow their card in every direction. That is already why they are under the
arrows on the table and over them on the stack (AC-06).

| # | Layer | Purpose and what it holds | May overlap | Must stay visible under it | Pointer | Lifetime | Today |
|---|---|---|---|---|---|---|---|
| 1 | table | felt, zones, divider, day/night wash | nothing | nothing | takes clicks only to "click away" | always | keep (auto, wash 4400) |
| 2 | rail | plates, life shields, pile tiles, turn ladder, act button | the table | nothing | yes | always | keep (level 0) |
| 3 | cards | battlefield cards with everything on them | rail edge, table | the rail's plates and tiles (layout keeps them apart) | yes, per card; gaps click through | while on the table | keep (10..2400) |
| 4 | table light | dims, board-wipe sweep, dice, steal tether, merge burst | cards | the cards' faces (dims are translucent) | never | one animation | keep (4400..4700) |
| 5 | raised cards | attacker or blocker picked, fighters, cards leaving the table, a pile card peeking out | neighbours, table light | the seal on a picked card | yes (the picked card) | while picked or moving | keep (4400..4799) |
| 6 | ARROWS | settled blades, beams, ripples, crossed swords, source threads, and the aiming beam and tab preview | per Question 2 | the arrow's source and target picture | never | while the game state that made them exists; 160 ms fade | change (4800 and 26000 become one place) |
| 7 | stack | stack cards, caption, copies arriving, Change split | the arrows (Question 2) | order badges, caption | yes | while on the stack | keep (4900..4910) |
| 8 | flights and effects | stack cards leaving, strikes, fizzles, damage numbers, fight marks, "N attacking", pile flights, return marks | cards, arrows, stack | nothing (they are brief) | never | one animation | keep (4949..9000) |
| 9 | pile fans | cards fanned beside a plate, fan float | cards, stack | their corner marks | yes | while the fan is open | keep (9000+) |
| 10 | hand | both hands, the enlarged reading card | the land line (by the layout contract) | nothing | yes (reading card: see section 4) | always | keep (10000+, 12000+) |
| 11 | player marks | mana balls, crown and emblem flights | everything below | nothing | never | one flight | keep (14000) |
| 12 | rail pop-outs | status list, watching list, this-turn list, known cards, dungeon map | every card, arrow and the stack | the plate they open from | yes | while open; Escape or a click outside closes | change (sealed in the rail; 9000 while a map steps) |
| 13 | casting | casting card and its flights, hand numbers | pop-outs, hand | the stack's next slot is where it stands (spec 0110), so no legal target is under it | never (a preview) | while a spell is cast | keep (25000, 26000) |
| 14 | notices | turn flash, turn sweep, table notices, "nothing to do" note | everything below | the card a note points at (it sits beside it) | never (notices: their own buttons only) | timer or animation | change (15000; sweep 3 and note 40 move up) |
| 15 | prompts | spectating chip, question bar, opening hand | notices, casting | nothing | yes | while asked | keep (16000, 17000) |
| 16 | replay | the second table | everything below, clipped to the table | nothing (it replaces the table for a moment) | inert | while replaying | keep (28000) |
| 17 | report windows | report, missed-moves | everything below | nothing | yes, own rectangle | until closed or drained | keep (29000) |
| 18 | decision windows | bubbles, trays, action pop-up | reports | the decision's buttons: never covered by 19 except by a game-state decision | yes, own rectangle | while the decision is open | keep (30000) |
| 19 | game-state windows | result banner, pause window, away window | decision and report windows | their buttons | yes | while the state holds | change (15000, 15000, 30001 become one place) |
| 20 | gear | gear menu, Report button | windows and wide trays (Phase 9 W-00 rule 5) | nothing | yes | always (menu: while open) | keep (31000; the Report dialog moves to 22) |
| 21 | chat | chat and play log, docked or floating | Question 4 | Question 4 | yes | while open | keep? (35000, 35001) |
| 22 | close-ups | card, stack card, zone viewer, log peek, Report dialog | everything, with a scrim | nothing (by design) | yes, whole screen | until closed | keep (40000; dialog joins) |
| 23 | loading | the burst as the table arrives | everything | nothing | never | once | keep (45000) |
| 24 | dev-only | dev note | dev pages only | - | - | - | keep (100000, never on the game screen) |

The six moves against today:

1. The aiming beam joins the settled arrows: one drawing, one place (F-LAY-03, AC-02).
2. Rail pop-outs leave the rail through a portal (as GameChat does) to layer 12, over every card
   and arrow, under windows; the rail-lift rule of spec 0086 goes (F-LAY-04, AC-03, AC-07).
3. Pause and result windows join the away window in layer 19, over decision and report windows
   (F-LAY-05, F-SCR-02; Canvas 3 B4 is the first case of it).
4. The turn sweep (3) and the "nothing to do" note (40) move to notices (F-LAY-07).
5. The Report dialog moves to close-ups, so the chat can no longer cover it (F-LAY-09).
6. Dead numbers go: 5004..5006 inside the effects layer, `.bf-peek` 6, `.bf-return-back` 5,
   `.gs-banner`, the hovered tab's `99 !important` (F-LAY-08).

Ties end: no two families share a number (F-LAY-10). Inside one family DOM order is allowed and
stated: stack cards by position, windows by arrival, close-ups by opening.

## 2. Three directions

All three share the list above, the six moves, the arrow rule (section 3), the input rule
(section 4) and a CI check that every `z-index` on the game screen comes from the named list.
They differ in what the tree looks like and how hard the order is to break later. Canvas 4,
Panel 3 draws them side by side.

### A. One list, same tree (recommended)

One module (`frontend/src/battlefield/layers.ts`) exports every layer's number and writes them as
CSS custom properties on `.gs-screen` (`--layer-arrows`, `--layer-decision`, ...). Every
`z-index` in `game.css`, `battlefield.css` and the battlefield TSX becomes a named token; the
card arithmetic (`10 + (line * 100 + place) * 4`, hand `+ i`, fan `+ i`) stays, written on top of
its token. The tree stays as it is: one flat `.gs-screen` context, no new stacking context on any
card. Arrows become one SVG at `--layer-arrows`; AimPointer draws its beam into it instead of its
own 26000 root. Rail pop-outs render through a portal into `.gs-screen` at `--layer-popouts`,
positioned from their plate's measured rectangle.

Cost: about 131 declarations touched, each a rename (SOURCE: 81 style rules + 50 inline). The
pop-out portal is the one piece of real work: the lists must be placed from the plate's
rectangle instead of the rail's own coordinates. Risk: low on redraw (same compositing groups);
the only new box is the portal holder, `pointer-events: none` and empty when nothing is open.

### B. Named bands (isolation per family)

Five real stacking contexts (`isolation: isolate`): TABLE (table, rail, cards, table light,
raised cards, stack, effects, fans, hand), ARROWS (its own band), OVERLAYS (player marks,
pop-outs, casting, notices, prompts, replay), WINDOWS (report, decision, game-state), TOP (gear,
chat, close-ups, loading). Inside each band small local numbers from the list (1..12). Nothing in
a lower band can be above a higher band whatever number it carries, so a stray `z-index` cannot
break the order. Pop-outs portal to the OVERLAYS band.

Cost: the same 131 declarations plus five wrappers in `Board.tsx` and `GameScreen.tsx`; every
overlay GameScreen hands into `.bf-cards` moves to its band. Risk: new stacking contexts are new
compositing groups: repaint and layer counts (Phase 11 P11-C5) can change and must be measured
(THINK until measured). A piece that must one day rise above its band (nothing today does) can
only do so through a portal.

### C. Minimal corrections only

Keep the flat list and today's numbers. Make exactly the six moves: aiming beam down to 4800,
pop-outs portal out at a new 9500, pause and result to 30001, sweep and note to 15000, the Report
dialog to 40000, dead numbers removed; chat per Question 4. Add the CI check so every `z-index`
is one of today's numbers, listed with its family in one file.

Cost: cheapest, about twelve declarations, one portal and one script. Risk: the numbers stay
spread over five files and twenty `Z_LINES - n` sums (F-LAY-01); "one source of truth" is a
table the check enforces, not a structure the code reads. The next new component can pick a wrong
number as easily as the last one did; the check catches an unlisted number, not a listed number
in the wrong family.

### Shared pieces

| Piece | A | B | C |
|---|---|---|---|
| The named list and the six moves | yes, as tokens the code reads | yes, as bands plus local numbers | yes, as a documented table |
| One arrow drawing (settled and aiming) | yes | yes | yes (aiming moves down to 4800) |
| The arrow place (section 3) | Question 2 | Question 2 | place 1 only |
| Pop-outs through a portal | yes | yes | yes |
| CI check | a bare number fails; only token names pass | a number outside its band's range fails | a number not in the table fails |
| Input rule and Escape order (section 4) | yes | yes | yes |
| Phase 10/11 measurement (section 5) | touched measures against the 1.91.1 baseline | same, plus the layer-count check | same |

## 3. The arrow rule

In every direction there is one arrow drawing and it never changes level between aiming and
settled, so AC-02 ends. What remains is where that one place is. Canvas 4, Panel 4 draws two
places; a third ("over everything but a window's buttons") is not drawable with one drawing and
is not offered.

Place 1, today's place (spec 0066): over the table's cards and the plates; under the stack, the
pile fans, the hand, the casting card, pop-outs, notices and every window. C can only choose
this; A and B may. The aiming beam now runs under the stack and under a hand card while you aim
across them (today it is over them: AC-02). A ripple on a pile-fan card stays hidden (AC-04).

Place 2, over every card (recommended with A or B): over table cards, picked cards, the stack,
the pile fans and the hand; under the casting card, pop-outs, notices, prompts and every window.
One sentence a player can learn: arrows are over cards and under windows. Spec 0066's routing
round the stack stays (an arrow still goes round the stack; it just cannot be lost if it must
cross a card). The ripple on a fan card and on a stack card can sit on the card. This changes spec
0066's "the stack is over the lines" and BATTLEFIELD_RENDERING §5.5 "below the hand" (section 6).

The rule written out (place 2; place 1 differs only in the rows marked with an asterisk):

| The arrow meets | Draws | While aiming | Note |
|---|---|---|---|
| battlefield card, its tabs, counters, seals, pay ribbons | over | over | as today (AC-01, AC-06) |
| card picked to attack or block, a fighter, a card leaving the table | over | over | as today; the picked card's seal stays visible by its own raise |
| stack card, caption, badges (*) | over (place 1: under) | same | a beam still leaves its stud and routes round the stack (spec 0066); the ripple for a stack target may sit on the card |
| pile-fan card (*) | over (place 1: under) | same | AC-04's hidden ripple ends with place 2 |
| hand card, the reading card (*) | over (place 1: under) | same | today: under once settled, over while aiming (AC-02) |
| casting card | under | under | the beam leaves from under its edge, as the settled beam does today; the casting card is a preview, never a click target |
| rail plate, life shield, pile tiles | over | over | as today; the dungeon-map rail lift that flipped this goes with the pop-out portal (AC-03) |
| rail pop-out (status list, map ...) | under | under | new: today a pop-out is under the arrow (AC-07) |
| notices, prompts, question bar | under | under | as today |
| any window (report, decision, result, pause, away) | under | under | as today; hold Space (Peek) to see it; a window never covers its own target because targets are chosen on the board (Amendment 12) and bubbles stand beside the stack |
| chat, gear, close-ups | under | under | as today |
| the replay's own arrows | inside the replay, at the replay's level | - | as today (AC-08) |

The owner's example, a combat arrow meeting a window: the window wins in every place and every
direction; Peek shows the arrow through it (Question 3).

While aiming: the beam follows the pointer outside React, as today, but is drawn inside the one
arrow SVG, so it is where it will be once chosen; the Aura or Equipment tab preview goes with it.
Lifetime: an arrow exists only while the game state that made it exists (kept, spec 0063); the
"pointed at" state is cleared when its card leaves (F-LAY-13) in every direction; the 160 ms
fade stays.

## 4. The input rule

A higher visual layer is not a higher input priority (master prompt section 4). Proposed, for
every direction:

Pointer policy per layer:

- Take the pointer, on their own shapes: table (click-away only), rail, cards, stack, fans,
  hand, pop-outs, prompts, windows, gear, chat, close-ups. `.bf-cards` keeps passing clicks
  through its gaps (keep).
- Never take the pointer: arrows, table light, flights and effects, player marks, notices (their
  own buttons excepted), replay (inert). Kept: BATTLEFIELD_RENDERING decision 5, the inventory's
  "keep" list.
- The casting card never takes the pointer (a preview). It stands at the stack's next slot
  (spec 0110), where no legal target can be, so this is stated rather than fixed.
- New: a click on the enlarged reading card goes to its own hand card, never to a neighbour it
  covers (F-LAY-11).
- New: a window faded by Peek takes no clicks while faded (F-LAY-11).
- New: a stack card hidden under its own flight takes no clicks until it lands (F-LAY-11).

Rule: what looks solid takes the click inside its rectangle; what is drawn transparent to show
something never does. The two exceptions (casting card, reading card) are listed, not implied.

Required decisions always reachable:

- The layer holding the current required decision (a bubble, tray, question bar or the result)
  is never covered by anything below close-ups, except a game-state window, which is itself a
  decision (pause, away, result). Canvas 3 B4 is the first case.
- A close-up (full scrim) is the only thing allowed over a decision; Escape or a click outside
  closes it.
- Chat: Question 4 decides whether it may cover a decision window.
- Nothing blocks the table while a window is open (Amendment 12, act on the board): kept.

Keyboard (F-LAY-12), one key, one owner: Escape is taken by the first of these that is open and
stops there: 1 close-up, 2 gear menu, 3 rail pop-out, 4 action pop-up, 5 cancel the target,
payment or ability choice, 6 unselect attackers or blockers. Space: typing in chat, then "resolve
now" during the countdown, then Peek. R: replay, never while typing. One document-level listener
decides; the pieces register what they own instead of each listening. Question 5.

## 5. Phase 10 and Phase 11 protection

What could move a card or change redraw cost, per direction, and how it is measured:

| | A | B | C |
|---|---|---|---|
| Card positions (Phase 10, nothing jumps) | none: `layout()` and the slot transforms are untouched; pop-outs are re-anchored from the plate's rectangle, which must land on the same pixels | none, same; band wrappers are `position: absolute; inset: 0` with no transform | none, same |
| New stacking contexts | 1 (the pop-out holder) | 5 bands plus the holder | 1 |
| Redraw cost (Phase 11) | expected equal: same compositing groups (THINK until measured) | may change: five isolation groups | expected equal |
| Measure | `node ci/measure.mjs touched` (redraw-bench, redraw-game, repaint, busy-board; three runs) and `compare <after>/<measure> --against local/notes/phase-12/baseline/1.91.1-stack-b/<measure>` | the same, and the repaint measure's layer counts (P11-C5) read side by side | the same |
| Jump check | targeted (Decision 10): the Lab scenarios that open a status list, aim a spell, fight, and venture into a dungeon; plus a crop diff of the plates and lists before and after | same | same |

Nothing new is sent to the browser on any snapshot in any direction: layers are presentation
only (master prompt section 9).

## 6. Earlier decisions the standard touches (Decision 7)

Listed so nothing is reversed silently.

| Earlier decision | A | B | C |
|---|---|---|---|
| Spec 0066 (owner 2026-11-08): the stack is over the arrows; beams route round the stack | kept with arrow place 1; changed with place 2 (the routing stays) | same as A | kept |
| BATTLEFIELD_RENDERING §5.5: lines above the battlefield, below the hand | amended with place 2 | amended with place 2 | kept |
| Specs 0069 and 0070: molten blade, beam with ripple, shield-and-steel, click-to-pay ribbons | kept (looks unchanged; only the level) | kept | kept |
| Spec 0086: the rail lifts to 9000 while a dungeon map steps | mechanism replaced by the pop-out portal; the intent (the map over the stack) kept | same | same |
| Spec 0128: the away window in front of the player's own windows (30001) | kept; pause and result join it | kept | kept |
| Spec 0110: the casting card waits at the stack's next slot, above the table | kept | kept | kept |
| Phase 9 W-00 rule 5: the gear above wide trays | kept | kept | kept |
| Phase 10 Amendment 12: act on the board; windows never block the table | kept, written into the input rule | kept | kept |
| Canvas 3 B4 (Decision 17): the result above reports | kept, made structural | kept | kept |
| Specs 0059 and 0063: a blade at a player only while pointed at; arrows from state, 160 ms fade | kept | kept | kept |
| F-LAY-15: the chat above every window (never decided) | Question 4 | Question 4 | Question 4 |

## Recommendation

Direction A with arrow place 2, arrows under windows, chat under decision windows, and the Escape
order as written.

Why A: it makes the list structural (the code reads one module; a bare number fails CI) without
adding compositing groups, so Phase 11's numbers are expected to hold and the measurement is a
confirmation rather than a gamble. It is the same amount of renaming as B with one new box
instead of six, and unlike C it leaves no second place for a number to live. B is the strongest
wall, and the right answer if A's check ever proves too weak; it costs five stacking contexts
that must be measured and cannot be crossed later without a portal. C is the quickest fix for the
six cases on the canvas, and the one most likely to need Gate 4 again.

Why place 2: one sentence covers every family; AC-02 and AC-04 end together; the owner's two
decisions it touches (spec 0066's stack-over-lines, the rendering note's below-the-hand) were made
to keep arrows from being lost behind the stack, which place 2 also achieves, by the opposite
means. The routing round the stack stays, so the arrows still look as spec 0066 and 0069 drew
them.

## The questions (Canvas 4)

1. Canvas 4, Question 1, Panel 3 (and Panel 2): which direction should the layer standard take?
   A one list, same tree; B named bands; C minimal corrections. Recommendation A.
2. Canvas 4, Question 2, Panel 4: where does the one arrow drawing sit? Place 1, today's place
   (over the table's cards, under the stack, fans and hand); place 2, over every card, under
   everything that talks. Recommendation place 2 (A or B only; C can only keep place 1).
3. Canvas 4, Question 3, Panel 4 (the window row): a combat arrow meets a window: under the
   window (Peek shows it) or over the window's body? Recommendation under.
4. Canvas 4, Question 4, Panel 5 and Panel 2 row 21: may the chat cover a decision window?
   Under decisions (chat below decision, game-state and report windows) or as today (over every
   window). Recommendation under decisions.
5. Canvas 4, Question 5, Panel 5 (keyboard): approve "one key, one owner" with the Escape and
   Space order as written, or change the order?

A decision on Question 1 is needed before any layer work; Questions 2 to 5 can be answered with
it or after.

## Exact approval scope

Common to every direction, when approved: a spec (next number as the context file says) with the
named list as its table; a CI check (`ci/check-layers.mjs` or a Python check in `ci.yml`'s set)
over `game.css`, `battlefield.css` and `frontend/src/battlefield/**`; the six moves; the input
rule and Escape order; AGENTS.md gains a UI rule naming the list and the check (the rule and its
gate in one edit); the layers section of `layers-and-input.md` is re-run on the built result;
the rendering note's §5.5 is amended if place 2 is chosen. Verification in every direction: the
AC-01 to AC-08 scenarios on the real screen (both seats, the spectator for AC-02), the skeleton
proof re-run against the built style sheets, the Phase 11 touched measures against the 1.91.1
baseline, the targeted jump check, and owner screenshots before "done" (AGENTS TEST-011).

Direction A, what changes: `layers.ts` (new), every `z-index` in `game.css` and `battlefield.css`
(81 rules), the inline numbers in `Board.tsx`, `AimPointer.tsx`, `FanCards.tsx`, `layout.ts`,
`pileFan.ts`, `effects.ts` (50 places, folded into tokens), AimPointer drawing into
`svg.bf-lines`, a portal for `StatusTray`'s pop-outs and the dungeon map, the `.bf-rail:has(.gs-map-stepping)`
rule removed, `.gs-away-front` generalised to game-state windows, the Report dialog mounted at
close-ups. What does not change: `layout()` and every card transform; the arrows' looks (0069),
routes (0066) and timing (0063); any window's words or buttons; anything sent over the wire.
Player impact: arrows at one level always; lists from the rail readable over the table; the
result, pause and away windows always on top of the player's own windows.

Direction B, what changes: all of A, plus five band wrappers in `Board.tsx` and `GameScreen.tsx`
with `isolation: isolate`, and the GameScreen overlays re-homed to their bands. What does not
change: as A. Extra verification: the repaint measure's layer counts compared with the baseline.

Direction C, what changes: AimPointer's level (26000 to 4800), the pop-out portal at 9500 and the
rail-lift rule removed, `.gs-pause-win` and `.gs-over` to 30001, `.gs-turn-sweep` and
`.gs-nothing-note` to 15000, the Report dialog to 40000, the dead rules removed, chat per Question
4, and one table of today's numbers with its CI check. What does not change: every other number
and file. Player impact: the six visible cases fixed; the rest as today.
