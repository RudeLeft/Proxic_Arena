# 0173 — Phase 12 Standard 4, step 1: windows point at their card

**Status:** **Approved by the owner 2026-12-11 (by prompt)**, Phase 12 Gate 6, Canvas 10 v1-v4
(`local/notes/phase-12/canvases/canvas-10-clicks.html`, `canvas-10-v2-clicks.html`,
`canvas-10-v3-clicks.html`, `canvas-10-v4-clicks.html`), Decisions 35, 39, 41 and 43
(`docs/history/phases/phase-12/PHASE_12_DECISIONS.md`), approved with Decision 44 ("Built in steps, windows
pointing at their card first"). The approved standard is `docs/standards/PHASE_12_APPROVED_STANDARDS.md`
Standard 4 (items 1, 5 and 7, in part); the research is `docs/history/phases/phase-12/standards/GATE_6_CLICKS_PROPOSAL.md`
(sections B, B3, C and F rows G6-1 and G6-2). Where a Decision differs from the proposal, the
Decision wins: the proposal's "short gold tether" for a crowded table became the notch on any edge
with one fixed gap (Decision 35, Canvas 10 v3 "a"), and the dashed line is only for the far spot.
**Built:** on branch `p12-clicks` (from main at 1.95.0 plus the Gate 6 papers); not pushed, not
released. *(2026-12-17, a documentation check: released in 1.96.0.)*
**Follows:** specs 0042 and 0068 (the window by the casting card), 0057 item 6 (a window by the card
asking; replaced here), 0110 (the casting card at the stack's next slot), 0163/0164 (the front
line's right-end column), Phase 9 W-16 (the action pop-up; its place replaced here), spec 0002 and
Phase 9 Amendment 21 (the waiting line), 0170-0172 (Standards 1-3, which still bind).
**Rule:** AGENTS.md UI-012 (windows point at their card; gate `pointing.test.ts`).

## What the player sees (plain English)

- **Every window points at the card it is about.** The question, choice, number, name, choose-one,
  modes, dice, sector, sprocket, crank, dungeon, yes/no and copies windows, and the action pop-up
  (Chandra's list of abilities), each sit next to their card with the small notch aimed at it:
  - a card in your hand, before it is cast (Abrade's or Fiery Confluence's "Choose one/three"): the
    card rises a little out of the hand and the window sits above it;
  - a card being cast: the big casting card, as today;
  - a spell or ability resolving: its card on the stack;
  - a trigger while you choose its target (Boggart Shenanigans after Mogg Fanatic dies): the card
    that triggered, on the battlefield; if that card has left, the trigger's card on the stack;
  - a question about no card at all (discarding at cleanup): a fixed spot in the middle of the table,
    with no notch.
- **Where it goes, in order:** (1) beside the card, left or right, on empty table; (2) above or
  below it, on empty table; (3) still next to the card, but over cards the question isn't about --
  your lands first, then the other player's lands, then anything else; (4) only when nothing else
  works, a fixed spot above the action button, with a gold ring on the card and a thin dashed gold
  line from the window to it.
- **It never covers** the card it's about, any card you can choose right now, the stack and its
  "Next: ..." caption and badges, or a life total you can choose. It uses the window's real height,
  so a tall window (the copies window, a long list) is never placed as if it were short. PEEK and
  holding Space still fade it.
- **The notch** sits on whichever edge faces the card (right, left, bottom or top), slid along it to
  aim at the card's middle, and **the gap between the notch's tip and the card is the same on every
  side** (the owner's rule).
- **Bonesplitter** at the right end of the front line (next to the stack): "Equip Bonesplitter" now
  sits beside Bonesplitter and points at it, using the stack's column when the stack is empty.
- **Chandra's action pop-up** in the right-end column opens beside her with the notch pointing at
  her and stays on the table: it never runs over the turn list or the action button.
- **The other player, while you choose** (Decision 39, in part): their waiting line names what you
  are choosing for -- "Choosing a target for their Boggart Shenanigans" -- never whatever happens to
  be on top of the stack, and that card has a gold ring on their screen. A card they can't see
  (in your hand, face down) is never named or ringed: the line says "Choosing a target" or
  "Making a choice". Showing attackers only once sent is a later step, not this one.
- **The action button while a window holds the answer** (Decision 41, D7): only "Cancel ..." where
  backing out is allowed, otherwise nothing; never "Your choice is on the battlefield".

## Technical plan

### 1. One placement rule (`frontend/src/battlefield/pointing.ts`, new)

- Pure functions, no React: `placeWindow(ask, size, table)` returns the window's box, the side it
  sits on (`left`, `right`, `above`, `below`, `far`, `middle`), the step (1-4, or 0 for no card),
  where the notch sits along its edge, the notch tip, and for step 4 the line's two ends.
- Constants: `NOTCH_DEPTH` (how far the notch's tip stands out of the window's edge: a 16 px square
  turned 45 degrees, centred on the edge) and `NOTCH_GAP` (the tip to the card, every side). The
  window's edge is `NOTCH_GAP + NOTCH_DEPTH` from the card on every side.
- Candidates per side slide along the card's edge (centred first) so the notch stays aimed at the
  card's middle where it can, and always faces some part of the card; a candidate must be on the
  table (the play area, clear of the game-chat tab, never the rail), clear of `keep` (never-cover
  boxes plus the card itself), and then pass the step's cover test: step 1 beside with no card under
  it; step 2 above/below with no card under it; step 3a only your lands under it, 3b only lands,
  3c anything not kept; step 4 the far spot. A card in the hand tries above first.
- `windowAsk(...)` builds the request from the decision and the board: the subject (below), `keep`
  (the subject, every card the question lets you click, every stack card with its caption and
  badges, the casting card when it is not the subject, choosable life totals), and the step-3 lists
  (your lands, their lands, everything else on the battlefield and in the hands), tapped cards by
  their turned footprint.
- **The subject**, in order: the stack entry the question belongs to while it resolves
  (`decision.resolving`, new from the worker); the card named by `about.card` in your hand (lifted)
  or on the battlefield (any kind now, triggers included); the casting card; else none.

### 2. The windows (`GameWindow.tsx`, `GameScreen.tsx`, `game.css`)

- `Bubble` measures its own height (`useLayoutEffect`, before paint) and places itself with
  `placeWindow`; the notch element gets the side's edge and its offset; step 4 also draws the gold
  ring (`.gs-far-ring`) on the card and the dashed line (`.gs-far-line`, Standard 2's arrow line,
  dashed) under the window. Every family keeps passing the one `anchor` it is given.
- `GameScreen.questionWindow` computes the one `anchor` with `windowAsk` (replacing
  `castingWindowAnchor` and `askingCardAnchor`; `anchorByCard`, `bubbleSpot`, `bubbleBox` and the
  240 px guess `BUBBLE_H` go).
- `ActionPopup` uses the same rule (Decision 43): measured, placed with `placeWindow`, a notch, on the
  table; its keep is its card and the stack.
- `Board` gets `liftHand`: the subject hand card rises as a pointed-at card does (`handRiseBox`).

### 3. The waiting line and ring (Decision 39, part)

- Worker `GameHost`: `about.seen` = what everyone can see the question is about -- `card:N` for a
  face-up card on the battlefield, `casting` for the spell being cast; never a hand card or a
  face-down card. A new decision field `resolving` = `stack:N` while the stack resolves and the
  question belongs to the top entry (or names no card).
- Server: `DecisionRequest.resolving`, passed to the asking seat; `MATCH_ASKING` gets `subject`
  (`resolving`, else `about.seen`) for every reader, and spectators, only beside a `doing` word.
- Page: `match.ts` keeps `asking.subject`; `stops.ts` `doingLine` names the subject from the
  reader's own board (a face-down or unknown card is not named) and never reads the stack's top;
  `GameScreen` draws the ring (`.gs-asking-ring`, at the table light layer) on that card for the
  waiting player.

### 4. The action button (Decision 41, D7)

- The last branch of the action button ("Your answer / Your choice is on the battlefield") draws
  nothing; Cancel where legal is unchanged (the `cancel` branch above it).

## Scope

The game screen and the worker's/server's subject facts only. Not here (later Standard 4 specs): gem
numbers and the choosing look, Done/one-click/decline/Cancel rules, take-back, damage by clicking,
wrong-click shake and reason, Enter/Esc, ordering, and "attackers shown only once sent". Trays, the
opening hand and the old question bar do not point and are unchanged.

## Rules and boundaries

- AGENTS UI-012 (new) with its gate. UI-009 (layers), UI-010 (colours) and UI-011 (words) unchanged
  and green: the ring and line use `--layer-*` and `--c-*` names; no new layer or colour meaning
  (gold = the card the window is about, a thing you act on).
- Hidden information (HID-001, HID-005): `about.seen` is set only for public objects; the reader's
  page names and rings only what its own board shows face up. The asker's `about.card` for a hand
  card still goes to the asker only.
- Phase 10: no card transform or `layout()` change; the lifted hand card uses the existing rise.
  Phase 11: nothing new per snapshot (`resolving` and `about.seen` ride on the question; `subject`
  on `MATCH_ASKING`); redraw measured against the 1.91.1 baseline.

## Acceptance tests

- **F-0173-A** (the table): 13 window families × 8 places (hand, middle, edge, right end, stack,
  cast, trigger → stack, no card) through `windowAsk` + `placeWindow`: every cell that can happen
  points at the right card (or the middle spot with no notch), covers nothing kept, stays on the
  table. The action pop-up in the right-end column stays on the table and points at its card.
- **F-0173-B** (crowded): a full table, step 3 over your lands before the other player's; step 4 only
  when nothing else fits, with the ring and the line.
- **F-0173-C** (equal gap): the notch tip to the card is `NOTCH_GAP` on all four sides, measured.
- **F-0173-D** (waiting line): `doingLine` names the subject, never the stack top; a face-down or
  missing subject is not named; the server's `subject` per reader; the worker's `seen` and
  `resolving`.
- **F-0173-E** (action button): no "Your choice is on the battlefield".
- **F-0173-F** (the gate): source scan -- every pointing window's `Bubble` takes the one `anchor`,
  and nothing outside `pointing.ts` places a bubble.

## As built

Built on `p12-clicks` 2026-12-10 (not pushed, not released). *(2026-12-17, a documentation check: released in 1.96.0.)*

- **One rule** -- `frontend/src/battlefield/pointing.ts`: `placeWindow` (steps 1-4 and the middle
  spot), `windowAsk` (keep lists and step-3 lists), `subjectOf` (resolving entry, `about.card` in the
  hand or on the battlefield, the casting card, none), `handSubjectId` (the hand card to lift),
  `stackKeep` (stack cards, the caption and the badges). `NOTCH_DEPTH` = 8 x root 2 (the 16 px
  square turned 45 degrees, centred on the window's outer edge), `NOTCH_GAP` = 8 px on every side,
  `NOTCH_END` = 22 px from a window corner. The table is the play area less a 12 px margin (40 px on
  the left, clear of the game chat's tab, both scaled with the height); the far spot's right edge is
  left of the stack column and its bottom one margin above the action button's top (`ACT_TOP_OF_900`,
  the `.gs-act` top in the rail's 900 units; the same box for every card, checked in F-0173-B); the middle spot is centred
  left of the stack column. Tapped cards are kept by their drawn box (the tilt is 5 degrees).
- **The windows** -- `Bubble` (every family: question, choice, number, name, choose-one, modes,
  dice, sector, sprocket, crank, dungeon, yes/no, copies) measures its own height before paint
  (`useMeasuredHeight`; 240 px only until laid out) and places itself; its notch is keyed on
  `data-side` (`game.css`), slid by `--gs-notch`; `data-step` says which step placed it. Step 4
  draws `FarMarks`: a gold ring (`.gs-asking-ring.gs-far-ring`) and a dashed gold line
  (`.gs-far-line`), both at the decision layer. `ActionPopup` takes `anchor` + `geometry`, is placed
  by the same rule with a notch, keeps only its card, the stack and the casting card clear (it holds
  the choice itself), and never leaves the table. `askingCardAnchor`, `castingWindowAnchor`,
  `anchorByCard`, `bubbleSpot`, `bubbleBox` and `BUBBLE_H` are gone. `Board` lifts the subject hand
  card (`liftHand`, the existing rise).
- **The waiting line and ring** -- worker `GameHost`: `about.seen` ("card:N" for a face-up
  battlefield card, "casting" for the face-up spell not yet an entry), `resolving()` ("stack:N" for
  the resolving top entry when the question names nothing or is that entry's), and `about.card`
  also for the asker's own spell cast from the hand and not yet an entry (Abrade's "Choose one"); the modes question (`chooseModeForAbility`) now offers its subject.
  `WorkerMain` sends `resolving` in both question frames. Server: `DecisionRequest.resolving`,
  `subjectWord()` (`AskingWords.kt`: the resolving entry, else `seen`, only those shapes),
  `askingMessage(seat, doing, subject)` to players, spectators and on reconnect. Page:
  `asking.subject`; `stops.ts` `doingLine` names the subject from the reader's own board via
  `subjectNamed` (never the stack's top; a face-down or unknown card unnamed; the other player's
  spell still rising as its back, cast from the hand, unnamed: "Choosing a target"); the ring
  `.gs-asking-ring.gs-their-ring` at the table light layer on the other player's screen.
  *(2026-12-21, a documentation check: that ring is no longer gold. Spec 0189 (Decision 57) drew it
  in their colour, with none on a card already shown on the stack or on the card being cast, and spec
  0192 made their colour dark red. The asker's own far-spot ring stays gold.)*
- **The action button** -- the "Your answer / Your choice is on the battlefield" branch draws
  nothing; Cancel where legal is unchanged.
- **Gate** -- `frontend/src/battlefield/pointing.test.ts` (AGENTS UI-012): F-0173-A (13 families x 8
  places, no wrong cell; Bonesplitter in the right-end column; Chandra's pop-up on the table; a
  resolving card under another stack card goes to the far spot), F-0173-B (crowded: your lands
  first, then theirs, then the far spot with its line), F-0173-C (the gap on all four sides, and the
  CSS notch geometry), F-0173-E and F-0173-F (source scans). F-0173-D: `stops.test.ts`,
  `AskingWordsTest`, `WorkerFramesTest`, `Subject0173Test`. Older tests moved to the new rule:
  `fixes0057`, `fixes0061`, `fixes0068`, `fixes0112screen`, `wording0113b`.
- **Found while building** -- the stack card itself rarely has room: its left holds its badges and
  the wider caption, its right is the table's edge. A window fits above a lone stack card if it is
  shorter than about 400 px; under another stack card, or taller, it takes the far spot (ring and
  line), as the rule says. A trigger whose source has left and is not yet on the stack (Forge
  chooses a trigger's target before it goes on the stack) has no card to point at: the middle spot.
- **Checked in a real page** (review 2026-12-11) -- Chandra's "Choose a card to play" is a card tray
  (out of scope: trays do not point), not a step-4 window. Step 4 on stack B: Boggart Shenanigans'
  "Deal 1 damage?" resolving with a second stack entry under it (the entry added to the host's board
  in the relay, the question Forge's own) -- the far spot above the action button, the gold ring on
  the stack card and the dashed gold line from the window's measured edge to it.
