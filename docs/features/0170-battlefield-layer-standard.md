# 0170 — Phase 12 Standard 1: the battlefield's layers and input

**Status:** **Approved by the owner 2026-12-09 (by prompt)**, Phase 12 Gate 4, Canvas 4 v1
(`local/notes/phase-12/canvases/canvas-4-layers.html`), Decisions 18-22
(`docs/history/phases/phase-12/PHASE_12_DECISIONS.md`): direction A "one list, same tree"; place 2 "over every
card"; a window wins over an arrow; the chat stays on top; the Escape and Space order. The
approved standard is `docs/standards/PHASE_12_APPROVED_STANDARDS.md` Standard 1; the proposal it
came from is `docs/history/phases/phase-12/standards/GATE_4_LAYERS_PROPOSAL.md` (direction A only). Part of
Phase 12 (Battlefield Standardization; Decision 13: standard by standard).
**Built:** 2026-12-09, on branch `p12-layers` (from main fbf13069, after spec 0169); not pushed,
not released. *(2026-12-17, a documentation check: released in 1.93.0.)*
**Follows:** the Gate 2 inventory `docs/history/phases/phase-12/inventory/layers-and-input.md` (findings
F-LAY-01 to F-LAY-15, arrow cases AC-01 to AC-08), the real-screen check
`docs/history/phases/phase-12/inventory/on-screen.md` (F-SCR-01, F-SCR-02), `docs/architecture/BATTLEFIELD_RENDERING.md`
§5.5, specs 0066 (arrows round the stack), 0069 and 0070 (the arrows' looks), 0063 (arrows from
state), 0086 (the rail lift), 0128 (the away window's layer), 0110 (the casting card's place),
0169 B4 (the result above reports), Phase 9 W-00 rule 5 (the gear), Phase 10 Amendment 12 (act
on the board).
**Rule:** AGENTS.md UI-009 (the list, the arrow rule, the chat rule, the key order; gate
`ci/check-layers.mjs`).

## What the player sees

The arrows are one drawing at one level, always: the beam you aim with is the beam that settles,
and it runs over every card it crosses -- on the table, on the stack, in a pile fan, in your hand
-- and under every window, prompt and pop-out. A list opened from a plate (a player's status
list, who is watching, this turn's counts, the cards you know on top of your library, a dungeon
map stepping) opens over the cards, the arrows and the stack instead of behind them. The pause
window and the result always stand above your own windows, like the away window. The chat stays
on top of everything in the game except a close-up (Decision 20). A window faded with Peek takes
no clicks while faded; a stack card hidden under its own flight takes none until it lands; a
click on the enlarged reading card is a click on its own hand card. One press of Escape closes
one thing, the top-most: a close-up, then the game menu, then a plate pop-out, then the action
pop-up, then it cancels a target or payment, then it unselects attackers. Space goes to the chat
box when you are typing, else to "resolve now", else to Peek.

## The list (Standard 1, items 1 and 2)

One module, `frontend/src/battlefield/layers.ts`: `LAYER` (the 24 layers), `LEVEL` (the named
places inside a family), `INSIDE` (order inside one piece: a card slot, the rail, a window, the
chat; never a screen layer), written once at start-up as `--layer-*`, `--inside-*` and
`--screen-over-page` custom properties on `:root` (`ensureLayerStyles`, called when `Board.tsx`
loads). Every `z-index` in `game.css` and `battlefield.css` and every inline `zIndex` under
`frontend/src/battlefield` is one of those names; `ci/check-layers.mjs` fails the build on a bare
number. The `.gs-screen` tree is unchanged: one flat stacking context, no new box on any card
(direction A). The 18 "keep" rows keep today's magnitude, so nothing else shifts.

| # | Layer | `LAYER` | Was (1.91.1) | Holds |
|---|---|---|---|---|
| 1 | table | 0 | auto | felt, zones, divider (nothing carries the number) |
| 2 | rail | 1 | auto (level 0) | plates, life shields, pile tiles, ladder, act button (`.bf-rail`) |
| 3 | cards | 10 + (line × 100 + place) × 4 | same | battlefield cards and everything on them; a leaving card is its own place + 2000 |
| 4 | light | 4400 | 4400-4700 | wash and tether 4400, sweep and dice +100, the fight's and a merge's dim +150, merge burst +300 |
| 5 | raised | 4400 | 4400-4799 | a picked attacker or blocker 4400, merge partner +199, fighters and a merge's old face +200, a card dying in a fight and the merge host +201, the peeking pile card +399 (interleaved with the light by design: the dim is under the fighters it frames, the burst over the merging cards) |
| 6 | stack | 4900 | 4900-4910 | card i at 4900 − i; pointed card and caption +1, copies waiting +2, a copy peeling on +3, Change split +10 |
| 7 | fans | 9000 | 9000-9800 | fan card i at 9000 + i; the fan float +800 |
| 8 | hand | 10000 | 10000-12000+ | hand card i; the reading card and a card leaving a hand +2000 |
| 9 | **arrows** | **13000** | 4800 and 26000 | ONE drawing: settled blades, beams, ripples, swords, source threads, the fading copies, AND the aiming beam and the tab preview |
| 10 | **effects** | **13500** | 4949-9000 | countered spell leaving +49 − place, resolving +50, a copy's ghost +51, strike +60, "N attacking" +99, the effects box (damage numbers, fight marks) +100, fizzle +105, discard +180, pile flights +190 (+ i), return marks +200 (same order as before, on the family's base) |
| 11 | marks | 14000 | 14000 | mana balls, the crown's and emblems' flights |
| 12 | **popouts** | **14500** | sealed in the rail (40000, 86, 70, 30; the rail at 9000 while a map stepped) | status list, watching list, this-turn list, known cards, the stepping map (`PopOut.tsx`) |
| 13 | **casting** | **14800** | 25000 | the casting card and its flights; the hand numbers +100 (was 26000) |
| 14 | **notices** | 15000 | 15000, sweep 3, note 40 | `.bf-top`: turn flash, pause dim, table notices; the turn sweep and the "nothing to do" note now here |
| 15 | prompts | 16000 | 16000 | spectating chip, question bar; the opening hand +1000 (17000) |
| 16 | replay | 28000 | 28000 | the second table, inert |
| 17 | reports | 29000 | 29000 | the report window, missed moves |
| 18 | decision | 30000 | 30000 | bubbles, trays, the action pop-up (in the order written) |
| 19 | **state** | 30001 | away 30001; pause and result 15000 (30500 raised, 0169) | `.bf-gamestate` (result banner, pause window) and `.gs-away-front` |
| 20 | gear | 31000 | 31000 | the gear menu and the Report button |
| 21 | chat | 35000 | 35000, floating 35001 | docked; floating +1 |
| 22 | closeups | 40000 | 40000; the Report dialog 60000 inside the gear's 31000 | card, stack card, zone viewer, the log's card peek; the Report dialog (portaled, `.gs-screen > .pa-report-backdrop`) |
| 23 | loading | 45000 | 45000 | the burst |
| 24 | dev | 100000 | 100000 | the dev note |

`INSIDE`: behind2 −2, behind −1, base 1, low 2, mid 3, high 4, higher 5, top 6, float 8, hover 99
-- the numbers the inventory's tables 1b and 1c carried, by name (the hovered tab keeps its
`!important`, which outranks the tab's inline order). The screen itself against the page:
`--screen-over-page` 20 (not a layer of the list).

Why the casting card moved down and not the notices up: the standard's order puts the casting
card under the notices and the prompts (its row 13, theirs 14 and 15); the notices row was a
"change" row anyway, and moving one family (two numbers) kept the three "keep" rows (notices,
prompts, opening hand) where they were. Why the effects moved up: Decision 21 told the owner that
damage numbers and slashes stay over the arrows, and the arrows now sit over the hand, so the
effects family (stack cards leaving, strikes, fizzles, the numbers, pile flights, return marks)
follows them above the hand, in its own order unchanged.

## The six moves (Standard 1, item 3)

1. **One arrow drawing.** `AimPointer` draws its beam and ripple into the board's own
   `svg.bf-lines`, in a `.bf-lines-aim` group after the settled lines, through a portal
   (`AimLayerContext`, provided by `Board.tsx`); the tab preview is an HTML piece at the same
   layer. Looks (0069), routes (0066) and timing (0063) untouched: only the level. Without a board
   to draw into (a bare test) it draws its own SVG at `LAYER.arrows`.
2. **Pop-outs through a portal.** `PopOut.tsx`: a pop-out renders into `.gs-popouts` (a direct
   child of `.gs-screen`, `--layer-popouts`, `pointer-events: none`, empty until something opens).
   It is placed from its plate piece's MEASURED rectangle, its corner at the corner the rail's CSS
   gave it (so many rail units left of the tray, so many above its top), scaled as the rail is
   drawn (`transform: scale`), so it lands on the same pixels. The status list (from its tray;
   `StatusTray.tsx`, a click inside the list is not a click away), the watching list (from the
   ladder, now opened by state on pointing or focus instead of a CSS sibling rule;
   `GameScreen.tsx` `StepLadderView`), the this-turn list (from its plate piece's offset parent;
   `thisTurn.tsx`), the known cards (from the zone tiles' box; `knownTop.tsx`) and the dungeon map
   while it steps (`playerMarks.tsx` `DungeonMap`: a `.gs-map-hold` span of its size keeps its place
   in the row, the step's animations start once the map is in the layer). Spec 0086's
   `.bf-rail:has(.gs-map-stepping)` lift and the rail-local numbers (40000, 86, 70, 30) are gone.
3. **Game-state windows.** `Board.tsx` takes a `state` slot beside `top`: `.bf-gamestate` at
   `--layer-state`, holding the result banner and the pause window; `.gs-away-front` is the same
   layer. `top` keeps the turn flash, the pause dim and the table notices at `--layer-notices`.
   Spec 0169's `topRaised` / `.bf-top-over` state is gone (B4 made structural).
4. **Notices.** `.gs-turn-sweep` (was 3) and `.gs-nothing-note` (was 40) at `--layer-notices`.
5. **The Report dialog** opened from the game's gear is portaled into `.gs-screen`
   (`ReportDialog.tsx` `dialogAt`), where `.gs-screen > .pa-report-backdrop` gives it
   `--layer-closeups`; report.css's 60000 stays for the other pages.
6. **Dead numbers.** `.gs-banner` (no user), `.bf-peek` 6 and `.bf-return-back` 5 (overridden
   inline) removed; the three fight marks inside the effects box (5004-5006) are `INSIDE` order
   now, not screen numbers.

*(2026-12-21, a documentation check: the list is still these 24 layers. Since this spec the question
bar it names in "prompts" was removed (spec 0222), the ladder's `StepLadderView` and `StatusTray.tsx`
went with spec 0250's player plate (the turn bar is `TurnBarView`), and the closeups layer also holds
the hover note (`LEVEL.note`, spec 0234). `ESCAPE_ORDER` and `SPACE_ORDER` are written in
`layers.ts`; `keys.ts` reads them.)*

## The arrow place, the input rule and the keys (items 4, 6, 7)

- **Arrows (Decision 21, place 2):** `LAYER.arrows` over the table's cards, the raised cards, the
  stack (cards, caption, badges), the pile fans, both hands and the reading card; under the
  casting card, the pop-outs, notices, prompts and every window (Decision 19: a window wins; Peek
  shows the arrow through it). Spec 0066's routing round the stack stays. The replay's own arrows
  stay inside the replay.
- **Chat (Decision 20):** unchanged, 35000/35001, above every game window.
- **Pointer:** arrows, the tab preview, the table light, the effects box, the pop-outs holder, the
  game-state and notices holders, player marks, the replay never take the pointer (CSS
  `pointer-events: none`, as before, now asserted); windows, cards, stack cards, fans and
  pop-outs take it on their own shapes. New (F-LAY-11): `.gs-win-peek { pointer-events: none }`
  with the Peek button kept live (`.gs-win-peek .gs-peek-btn`); a stack card hidden under its
  flight (`hiddenStack`) gets `pointer-events: none` with its `opacity: 0`; the reading card is
  `pointer-events: auto` (its children still none) and its click calls its own hand card's click
  (`ReadingCardView`).
- **One key, one owner (Decision 22):** `keys.ts`: one document-level listener (bubble phase, so a
  piece's own handler such as a report picture's Enter or Space has had the key); pieces register
  what they own with `useKeyOwner(key, rank, active, handle, when?)`; the lowest rank that wants
  the press acts and `preventDefault`s. Escape: `ESCAPE_ORDER` closeUp 1 (`Inspect`,
  `StackInspect`, `ZoneViewer`), gameMenu 2, popOut 3 (the status list), actionPopup 4, cancel 5
  (a target, payment or ability choice), unselect 6 (attackers and blockers). Space: typing in the
  chat (or any text field) is the browser's; `SPACE_ORDER` resolveNow 2 (a focused button keeps
  its own Space, except the act button), peek 3 (`usePeek`; its keyup and blur listeners stay).
  The close-ups' and pop-up's `onKeyDown` handlers and the five independent `keydown` listeners
  are gone. Note: a close-up now closes on Escape wherever focus is (before, only with focus
  inside it).

## Decided here (not by the owner)

- The custom properties are written on `:root`, not only on `.gs-screen`: the dev board
  (`/dev/board`) and the bench draw the same board and sheets with no game screen round them,
  and a `var()` with no value would turn every z-index to `auto`.
- The table light and the raised cards both start at 4400 (the inventory's effective order rows
  8-13 interleave them by design); their offsets are listed above and the list test allows this
  one tie. Separating them would change a look (the picked attacker under or over the wash and
  the steal tether), so it is left for the owner (open question 1).
- The this-turn list and the known cards keep `pointer-events: none` (they are read, not
  clicked); the status list and the watching list take the pointer, as before.
- The game-state holder is `.bf-gamestate`, because `.bf-state` is the card's state word
  (found on the first stack B build, where the holder took the word's CSS).

## Scope

In: `frontend/src/battlefield/layers.ts`, `keys.ts`, `PopOut.tsx` (new); `game.css`,
`battlefield.css` (every `z-index`); `Board.tsx`, `AimPointer.tsx`, `GameScreen.tsx`,
`StatusTray.tsx`, `thisTurn.tsx`, `knownTop.tsx`, `playerMarks.tsx`, `GameWindow.tsx`,
`FanCards.tsx`, `layout.ts`, `pileFan.ts`, `motion.ts`, `effects.ts`; `frontend/src/ReportDialog.tsx`
(the game's dialog portal); `ci/check-layers.mjs` and `.github/workflows/ci.yml`; AGENTS.md
UI-009; dated notes in spec 0066, spec 0086, spec 0094 and `BATTLEFIELD_RENDERING.md` §5.5. Out:
every other page's z-index (app.css, base.css, report.css's own number); `layout()` and every
card transform (Phase 10); anything sent over the wire; the words of any window; the mana balls'
and flights' hit-testing quirk noted below.

## Rules and boundaries

AGENTS UI-003 (layers are presentation only), UI-006 (measured at 1920x1080), UI-009 (new),
TEST-004 (bites below), TEST-011 (code and eyes: the real-screen run below), EVID-006 (no line
numbers), PHASE-002 (the earlier specs get dated notes, not rewrites), Phase 11 (the compare
below), Phase 12 Decision 7 (amended decisions listed), Decision 10 (targeted jump check).

## Acceptance tests (`frontend/src/battlefield/layers.test.tsx`)

- **F-0170-A** (the list): `LAYER_ORDER` names the standard's 24 layers in its order; the
  numbers never go down and are distinct except the stated light/raised tie; the arrows are over
  the highest card number and under casting, pop-outs, notices, prompts and windows; the effects
  are over the arrows and under the marks; the chat over every window, close-ups and loading above
  it; the game-state layer over decision and report windows, under the gear; the style block
  carries every name; every `--layer-*` the two sheets use exists; neither sheet has a bare
  number; `node ci/check-layers.mjs` passes.
- **F-0170-B** (one drawing): a real `Board` with the aiming overlay draws the beam as a `<g>`
  inside `svg.bf-lines`, after the fading copies, with the SVG at `LAYER.arrows` and every slot
  below it; no second SVG; the tab preview at the same number; without a board the beam's own SVG
  is at the same number.
- **F-0170-C** (the portal): a status list opens inside `.gs-popouts`, not the rail, carrying its
  side class and corner; a click inside it does not close it; Escape does; the opponent's hangs
  from its tray's top, yours stands on its bottom; the this-turn list and the known cards open
  in the layer too (the marker span stays in the tiles); a bare tray draws its list in place;
  `popOutPlace` puts a corner at the anchor's corner moved by rail units, scaled; the rail lift
  rule and the lists' own numbers are gone from the sheet.
- **F-0170-D** (moves 3-5): `.bf-gamestate` and `.gs-away-front` at `--layer-state`, no
  `.bf-top-over`, `GameScreen` fills the `state` slot; sweep, note and `.bf-top` at notices, the
  casting card below them; the game's Report dialog rule and portal.
- **F-0170-E** (input): the Peek fade takes no clicks and its button does; a real `Board` with
  `hiddenStack` gives the hidden stack slot `pointer-events: none` and clears it when it lands;
  the reading card's pointer rule; the never-take-the-pointer rules of every overlay named.
  `fixes0094.test.tsx` (amended): a click on the reading card clicks its own hand card.
- **F-0170-F** (keys): Escape goes to the lowest open rank only and the next press to the next;
  a taken press is `defaultPrevented`, an unowned key untouched; Space in a text field goes to
  nobody, else to "resolve now" before Peek; a focused button's Space is let go by "resolve now"
  and taken by Peek; no piece listens for Escape or Space by itself any more.
- **F-0170-G** (the gate): `ci/check-layers.mjs --self-test` (11 planted cases, the repository
  clean), in CI's checks job.

Updated for the new numbers or places: `Board.test.tsx` (the lines over the stack now),
`fixes0073`, `fixes0087`, `fixes0086` (the stepping map is a new element in the layer),
`fixes0169screen` (the banner in `.bf-gamestate`), `awayPregame0128screen` (reads layer names),
`StatusTray.test` (Escape on the document), `repaintLayers.test` (`LEVEL.effectsBox`; deleted by spec
0260, `frontend/tools/measure/repaint.spec.ts` measures the repaint).

## As built (2026-12-09, branch p12-layers) -- what was built, not a change to the spec

"RUN" = run here on this tree; "SOURCE" = read from the code; "THINK" = my reading (EVID-001).
Screenshots in `local/notes/phase-12/shots/0170/` (the owner's PC, Decision 14); the scratch
bots, the skeleton proof and the measure folders in the session's scratchpad (prefix `p0170-`),
not committed.

**Checks (RUN).** Frontend: `tsc -b`, `eslint .`, `prettier --check .` clean; vitest 187 files,
2,473 tests passed (`layers.test.tsx` new, 26 tests). `node ci/check-layers.mjs`: clean;
`--self-test`: 11 cases OK. Mutation of the gate: a planted `.p0170-mutant { z-index: 7; }` in
game.css made the check exit 1 naming the line; removed, exit 0. `scripts/check-doc-refs.py` OK;
`scripts/check-wording.py --source` 0 hits.

**The tests bite (TEST-004, RUN).** Before the fixes, the new tests failed for the right reasons
while they were written: the key-owner test found nothing registered when its component prop was
named `key` (React's own) and found the close-up's handler pre-empted at the capture phase (the
listener moved to the bubble phase, so a report picture's own Space is still the picture's,
`fixes0109screen` "Enter or Space on a focused picture"); the map test found the step's
animations never started once the map was re-mounted in the layer (the step now waits for the
holder); the 0169 banner test found the holder always present (it asserts the banner's place
instead); the skeleton proof found the game-state holder displaced off screen under the card
state word's CSS (the holder was renamed `.bf-gamestate`). `fixes0094`'s "can't be clicked" failed
against the new pointer rule and was amended with the owner's item 6.

**The skeleton proof re-run (RUN,** the inventory's own method on the built sheets, layers.ts
parsed for the inline numbers, `p0170-lay-order.cjs`**).** Top to bottom at one point:

```text
report-dialog > closeup-backdrop > chat-docked > gear-dock > away-window > pause-window > result-banner > action-popup > question-window > report-window > question-bar > corner > nothing-note > turn-sweep > table-notices > hand-number > casting-card > map-stepping > thisturn-list > status-list > mana-balls > ghost-discard > effects-numbers > attacked-life-glow > ghost-stack-resolving > tab-preview > ARROWS-one-drawing > reading-card > hand-card > pile-fan-card > stack-caption > stack-card > peek-card > ghost-leaving-in-fight > fight-dim > dice-roll > marked-attacker > ghost-leaving-table > battlefield-card > life-shield-plate > gs-rail > bf-rail > felt-edge
```

The inventory's order had `ARROWS-settled` between `peek-card` and `stack-card` and
`ARROW-aiming` above the casting card; the status list and this-turn list under every card; the
pause window and result banner under the casting card. Clicks: with everything present the Report
dialog; with the windows and pop-outs removed the reading card (which now hands the click on);
with the hand, fan and stack cards removed the marked attacker. The Report dialog inside
`.gs-screen` computes to 40000; the pop-outs holder to 14500.

**The dev board (RUN, stack B,** `p0170-devboard.mjs`**).** `script=combat&change=9` (a beam from
the stack to the Emperor) and `change=7`: `svg.bf-lines` 13000, stack slots 4900, caption 4901,
effects 13600, rail 1; the beam's 23 sample points are covered by nothing, with Bonesplitter and
the Emperor under it (`dev-combat-09.png`). `scenario=arrows&...&fans=3,3`: fan cards 9000 under
the lines (`dev-arrows-fans.png`). The stress and attack8 boards: the blades covered by nothing.

**The real screen (RUN, stack B rebuilt from this branch, Chromium 1920x1080, both seats,**
`p0170-game.mjs` **with the Gate 2 deck; measurements by `elementsFromPoint` with every element
made hit-testable for the probe only).** Read by eye:

- `AC-02-aiming-over-hand-host.png`: Lightning Bolt being aimed with Shock on the stack; the
  pointer on a hand card; the gold beam runs from the casting card down OVER the enlarged reading
  card and the hand card (before: under them once settled, over them only while aiming). Probe at
  the hand card's centre: `svg.bf-lines (13000)` above the card's picture; the beam's path has
  only the casting card's embers above it. The aim pointer is a `<g>` inside `svg.bf-lines`, 0
  `svg.bf-pointer` on the page.
- `AC-02-aiming-over-stack-host.png`: the same beam drawn over Shock's stack card on its way to
  Pat's shield (AC-01 and AC-02: an arrow is never lost behind a stack card now). Probe at the
  stack card's centre: the casting card (14800) is what stands there, by design.
- `AC-01-07-two-beams-settled-host.png` / `-guest.png`: Bolt and Shock on the stack, the settled
  beam over Shock's card (probe: `button.bf-card.bf-stack-card <Shock>` under the beam body, nothing
  above it), the ripple on Pat's shield over the rail. Pointing at the lower stack card brings it
  to 4901, still under the beam. Right-clicking a hand card opened the close-up and Escape closed
  it alone: the stack still held two (the cancel owner did not fire).
- `AC-02-settled-pointer-over-hand-host.png`: after the click, pointing at a hand card: the
  reading card and the hand under the arrows layer (probe at the hand card: lines above its art).
- `AC-07-thisturn-list-over-stack-host.png`: "Pat, this turn" opened from the plate while two
  spells were on the stack: the list is drawn over the beam and over the table's edge (probe:
  nothing above it; the effects box and the lines under it; its holder `.gs-popout-top-right`),
  level with the plate's head as before.
- `W-005-equip-bubble-host.png`, `chat-open-over-bubble-host.png`, `chat-open-two-on-stack-host.png`:
  the equip bubble (30000) with nothing above it and the lines under it; the docked chat open with
  nothing above it (Decision 20), the hand under it.
- `state-pause-window-host.png`: Pat's tab closed: "Pat's connection dropped" in `.bf-gamestate`
  (30001), nothing above it, the pause dim, effects and lines under it. `state-result-banner-settled-host.png`
  / `-guest.png`: "Pat won / You conceded · Turn 8" in `.bf-gamestate`, full width, nothing above
  it (the chat tab is above the banner only where the two overlap, as Decision 20 says).
- `AC-01-blade-attack-pointed-host.png`: the Goblin's blade while pointed at, over the table.

Not reached on the real screen (THINK, the mechanism proven by the skeleton and the unit tests):
a status list (the Gate 2 deck has no counters, emblems or command-zone pieces, and floating mana
is a ball row, F-SCR-07; the this-turn list is the same `PopOut`), the watching list (no third
account signed in; same `PopOut`), the known cards (no scry card in the deck; same `PopOut`), the
"nothing to do" note (clicking the Goblin on the other player's turn drew neither a note nor a
pop-up on this build; its number is measured on the skeleton), the dungeon map (no dungeon in the
deck), a fan-card ripple (AC-04: the fan is 9000, the lines 13000, measured on the dev board), the
replay (AC-08: its number is unchanged).

**Phase 11 (RUN).** `node ci/measure.mjs touched --files <the battlefield files> --runs 3` on
stack B named the four board measures; the first redraw-game run timed out signing in (its
sign-in page was already signed in; a measure-tool quirk, not the page) and the first redraw-bench
ran while six Forge games were generating the Lab traces on the same CPU, so redraw-bench was run
again alone and redraw-game, repaint and busy-board as their own commands (`p0170-after2`,
`p0170-after3` in the scratchpad), 3 runs each, medians compared with
`local/notes/phase-12/baseline/1.91.1-stack-b`:

| Measure | Rows compared | Renders / commits / app ms per update | Other numbers beyond 10% |
|---|---|---|---|
| redraw-bench (clean re-run) | 110 | none higher; app ms per update lower on tap-one-land (2.37 vs 2.89) and tap-one-land-100 (3.32 vs 3.74), renders and commits 0% on every scene | style ms per update 11-28% higher on every scene with updates (3.67 vs 3.31, 5.28 vs 4.76, 16.15 vs 14.19, 23.78 vs 20.5, 15.59 vs 12.2, 24.79 vs 21.64), gc and frame-worst both ways (one 60 Hz frame) |
| redraw-game | 531 | hover 1x: renders 45.5 vs 35.5 over 2 updates (the baseline's own runs span 35.5-43.67 and 25.5-38.67 at 4x: a 2-update moment); every other scene within 10% or lower (4x hover app ms 14.8 vs 20.6, 4x cast 6.8 vs 7.9) | 188, style and frame timings, the wire unchanged |
| repaint | 141 | none beyond 10% | 0: painted area and paints per update unchanged |
| busy-board | 129 | 1x busy: renders 19.55, commits 2.15, app ms 2.68 vs 2.89 (within); 4x busy: median renders 66.85 vs 19.55 because two of three runs fell into the measure's "triple renders" mode that the baseline's own runs show too (its 1x busy runs read 19.55 / 58.25 / 19.55, its 4x busy 54.2 / 19.55 / 19.55; spec 0169's after-run 53.95 / 19.55 / 19.8); the low-mode runs read 19.55 and 20.4, the baseline's numbers | 24, the idle scenes (0 updates) and the same mode |

Reading (THINK): no render, commit or app-ms-per-update number rose beyond 10% on a scene with
updates outside the measure's own spread. The one consistent cost is style recalculation: about
0.4 ms per update at 1x and 2-3.5 ms at 4x CPU, on every bench scene. The likely cause is the 77
`z-index: var(--layer-*)` rules the sheets now carry (a custom property is resolved per element at
style time); the rail's new `z-index` is the other change on the hot path. Frame p95 stays 16.7 ms
on every bench scene; no Phase 11 budget is exceeded. Noted as open question 5.

**Browser specs on stack B (RUN,** this branch's build**).** `match-attachments`, `match-cast-at-stack`,
`match-card-trays`, `match-concede` (2), `match-away`, `battlefield.spec.ts` (all), `bench-scenes.spec.ts`:
first pass 18 passed, 2 failed, 5 skipped; the skips and the away failure were the CI decks not
built in this worktree (`ci/ci-decks.mjs` built all 51), the other failure the 0094 test's
`pointer-events: none` assertion on the reading card, amended to the owner's item 6 (the pointer
still stays on the hovered card, which the test checks with `elementFromPoint`); second pass of
those seven: 8 passed, 0 skipped. `npx tsc -p tsconfig.e2e.json --noEmit` clean.

**Targeted jump check (RUN, Decision 10).** Six Lab traces made with this branch's worker jar and
the pinned resources (`check-players.py` dungeon, initiative, energy: a venture, the initiative's
venture and the energy badge; `check-card-actions.py` unsummon: a spell aimed; `check-blocks.py`
menace and `check-combat-choices.py` double-block: fights), replayed into the real page in a headed
Edge window on stack B (`tools/jumps/jumps.spec.ts`, both seats), then `scripts/check-jumps.py`:
690 boards followed (both seats; 118 draws into a hand, 80 casts, 40 arrivals on the table, 40 landings on the stack, 30 stack cards resolving onto the table, 10 to a graveyard, 8 deaths, 2 tokens, the dungeon's and the initiative's ventures, the energy badge stepping, Unsummon aimed and resolved, the menace and double blocks' fights), **0 findings**: no jump, pop-in, blink or unseen move (`p0170-jumps/report2.json`). The plates' and tiles' CSS is untouched by this spec (the diff touches only the
pop-outs' rules), and each pop-out is placed from its plate piece's measured rectangle with the
offsets the rail's CSS had, so no plate, tile or list moves; `AC-07-thisturn-list-over-stack-host.png`
shows the this-turn list level with the plate's head where spec 0103 put it.

**Noticed, not changed (out of scope).** With every element made hit-testable, `elementsFromPoint`
lists the two `position: fixed` full-screen holders `.gs-balls` and `.gs-flights` (14000) before
pieces with higher numbers (the pop-outs holder 14500, a bubble 30000) at every point on the
screen; in production both are `pointer-events: none` so no click is affected, and the skeleton
(absolute holders) paints them in number order. Whether a mana ball in flight is drawn over a
question window on the real screen was not seen (no flight crossed a window in these games);
noted for Gate 5/6 (THINK).

## Earlier decisions amended by this spec (Decision 7)

Dated notes added, nothing rewritten: spec 0066 item 2 ("drawn under the stack's words and
badges" -> over, routing kept); `BATTLEFIELD_RENDERING.md` §5.5 "below the hand" (-> above, and
the numbers are names); spec 0086's rail lift (mechanism replaced by the portal, intent kept);
spec 0094 item 2 "can't be clicked" (-> a click goes to its own card). Kept as built: specs 0069
and 0070 (looks), 0063 (timing), 0128 (the away window's layer, now shared), 0110 (the casting
card at the stack's next slot), Phase 9 W-00 rule 5 (the gear), Amendment 12 (windows never block
the table), Canvas 3 B4 (the result above reports, structural now).

## Not done / open questions

1. **Table light and raised cards share 4400** (the interleave the inventory found: dims under
   fighters, the burst over them). Separating the two families would put the picked attacker
   either under or over the day/night wash and the steal tether, a look the owner has not seen.
   Left as is; the list test states the one tie. Question for the owner (plain English): when a
   creature is picked to attack while a day/night wash or a steal tether is on the table, should
   the picked card stay exactly as today (under the wash, under the tether) -- yes keeps 4400 for
   both -- or should it rise above them?
2. **The casting card now sits under the table notices and the question bar** (its row in the
   standard); before it was over them (25000). No screen in these games showed a notice over the
   casting card. If a notice ever covers the card being cast, that is the standard's order, not
   a bug; if the owner wants the card over notices, it is one number in `layers.ts`.
3. **A close-up closes on Escape wherever focus is** (the registry decides); before, only with
   focus inside the dialog. Reported as a behaviour change, not reverted.
4. Firefox and WebKit not run (CI's other-engines job covers the loading measure, not these
   places); `:has()` is no longer used for the rail.
5. **Style time per update is 11-28% higher** on the bench scenes (about 0.4 ms at 1x, 2-3.5 ms at
   4x) while renders, commits and app ms are unchanged or lower; no Phase 11 budget is exceeded
   (frame p95 16.7 ms everywhere). THINK: the `var()` z-index rules. If the owner wants it back, the
   style sheets could carry the numbers that `layers.ts` generates (a built file, still one
   source), at the cost of a build step; not done here (direction A says the sheets read the
   custom properties).
6. The busy-board measure's "triple renders" mode (one run in three at 19.55 -> 54-67 renders per
   update, in the baseline and spec 0169's runs too) is a measure flake worth its own look; not this
   spec's.
