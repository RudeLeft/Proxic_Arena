# Phase 12 inventory: layers and input on the game screen

*A snapshot of 2026-12-09 (1.91.1), kept as it was written; the game screen has changed since. Today's rules are `../PHASE_12_APPROVED_STANDARDS.md` Standard 1; how each finding ended is `../register/FINDINGS_CLOSURE.md`. (2026-12-22, a documentation check.)*

Gate 2, read-only. Made 2026-12-09 on branch `p12` (main 76621859, 1.91.1). Nothing in the game was
changed. The machine-readable copy is `layers-and-input.json` beside this file.

Labels (AGENTS EVID-001): **RUN** = run here; **SOURCE** = read in the code; **THINK** = my reading,
not proven. "Layer number" below means CSS `z-index`. A "layer box" is what CSS calls a stacking
context: a number only competes with the other numbers inside the same box.

Scope read: `frontend/src/battlefield/**` (Board.tsx, GameScreen.tsx, AimPointer.tsx, Arrows.tsx,
GameWindow.tsx, FanCards.tsx, replay.tsx, GameChat.tsx, StatusTray.tsx, layout.ts, effects.ts,
motion.ts, pileFan.ts), `battlefield.css`, `game.css`, and the game-screen rules in
`shell/app.css`, `shell/base.css`, `styles.css`, `report.css`.

## Short answer

1. **Nearly the whole game screen is one flat list.** `.gs-screen` is the only real layer box.
   `.bf-board`, `.bf-rail` and `.bf-cards` are positioned but create no box, so every card slot,
   the arrows, the hand, the stack, the casting card, every window and the chat compete in the
   same list with numbers from 3 to 45000. (SOURCE; RUN on a skeleton page.)
2. **The settled arrows are one SVG at 4800, in the middle of the card families.** Battlefield
   cards are below it; stack cards, pile-fan cards, hand cards, the enlarged hand card and the
   casting card are above it. So an arrow is over a card in one zone and under the same card in
   another. (SOURCE + RUN skeleton.)
3. **There is a second arrow renderer at 26000** for the beam while you aim. The same beam drops
   from 26000 to 4800 at the click. (SOURCE + RUN skeleton.)
4. **The rail (player plates) is a sealed box at the bottom.** Arrows are over it, and so are all
   cards, so lists that open out of the rail (status list, this-turn list, known cards, watching
   list) are under the cards and arrows whatever number they carry. One patch lifts the whole rail
   to 9000 while a dungeon map steps; for that time the plates are over the arrows.
   (RUN skeleton + SOURCE.)

These four are the mechanisms behind "combat arrows appear above a component in some situations
and underneath it in others". The eight concrete cases are in "The arrow question".

## Counts

| What | Count | Evidence |
|---|---|---|
| Style rules that set a layer number on the game screen (battlefield.css + game.css) | 81 rules, 34 different numbers | RUN (script over the style sheets) |
| Same, other pages (app.css, base.css, report.css) | 16 rules | RUN |
| Dev page only (`.bf-dev-note`) | 1 rule | RUN |
| Different numbers in the whole frontend | 38 (matches Finding 1) | RUN |
| Inline `zIndex` in the TSX | about 50 mentions, all in the battlefield folder (Board.tsx 46, AimPointer.tsx 2, FanCards.tsx 2); grouped below into 40 families | RUN (search) |
| Layer boxes listed | 17 | SOURCE |
| `pointer-events` rules on the game screen | 167 (151 none, 15 auto, 1 inert) | RUN |
| Arrow cases | 8 | |
| Findings | 15 | |

## 1. Every layer number that can apply on the game screen

### 1a. Style rules that compete in the game screen's flat list

| Selector | Value | File |
|---|---|---|
| `.gs-turn-sweep` | 3 | game.css |
| `.bf-return-back` | 5 | battlefield.css |
| `.bf-peek` | 6 | battlefield.css |
| `.gs-screen` | 20 | game.css |
| `.gs-nothing-note` | 40 | game.css |
| `.bf-tethers` | 4400 | battlefield.css |
| `.bf-wash` | 4400 | battlefield.css |
| `.bf-sweep` | 4500 | battlefield.css |
| `.gs-roll` | 4500 | game.css |
| `.bf-rail:has(.gs-map-stepping)` | 9000 | game.css |
| `.bf-fan-float` | 9800 | battlefield.css |
| `.gs-balls` | 14000 | game.css |
| `.gs-flights` | 14000 | game.css |
| `.bf-top` | 15000 | game.css |
| `.gs-corner` | 16000 | game.css |
| `.gs-banner` | 16000 | game.css |
| `.gs-question` | 16000 | game.css |
| `.gs-opening` | 17000 | game.css |
| `.gs-cast` | 25000 | game.css |
| `.gs-hand-num` | 26000 | game.css |
| `.gs-replay` | 28000 | game.css |
| `.gs-reveal` | 29000 | game.css |
| `.gs-popup` | 30000 | game.css |
| `.gs-win` | 30000 | game.css |
| `.gs-away-front` | 30001 | game.css |
| `.gs-dock-anchor` | 31000 | game.css |
| `.gs-chat` | 35000 | game.css |
| `.gs-cw-zone` | 35000 | game.css |
| `.gs-cw-floating` | 35001 | game.css |
| `.gs-backdrop` | 40000 | game.css |
| `.gs-log-peek` | 40000 | game.css |
| `.gs-loading-ready` | 45000 | game.css |

`.bf-return-back` (5) and `.bf-peek` (6) are replaced by inline numbers (9000 and 4799, table 1d); `.gs-banner` has no user in the TSX (RUN: search). `.gs-screen` (20) is the box itself, against the page.

### 1b. Style rules inside the rail (they order things inside the rail only)

| Selector | Value |
|---|---|
| `.gs-life.gs-choosable:not(.gs-targeted)::before, .gs-life.gs-choosable:not(.gs-targeted)::after` | -2 |
| `.gs-seat-deciding::before, .gs-seat-deciding::after` | -1 |
| `.gs-life-shield` | -1 |
| `.gs-gem` | 1 |
| `.gs-poison` | 2 |
| `.gs-prevent` | 2 |
| `.gs-unpoison` | 2 |
| `.gs-libtop` | 3 |
| `.bf-breath.bf-breath-libtop` | 3 |
| `.gs-holder` | 3 |
| `.gs-seat-dropsign` | 4 |
| `.gs-count-pill` | 5 |
| `.gs-curse-tabs` | 6 |
| `.gs-control` | 8 |
| `.gs-map-stepping` | 30 |
| `.gs-known` | 70 |
| `.gs-thisturn-list` | 86 |
| `.gs-status-list` | 40000 |
| `.gs-watching-list` | 40000 |

### 1c. Style rules that only order things inside one card, window or the chat

| Selector | Value | Competes |
|---|---|---|
| `.bf-read-cost` | 2 | inside the reading card (.bf-read) |
| `.bf-size-float` | 8 | inside one card slot (.bf-slot) |
| `.bf-tag:hover, .bf-tag:focus-visible` | 99 !important | inside one card slot (.bf-slot) |
| `.bf-stack-owe` | 2 | inside one card slot (.bf-slot) |
| `.bf-sight` | 2 | inside one card slot (.bf-slot) |
| `.bf-copy-on-stack` | 3 | inside one card slot (.bf-slot) |
| `.bf-spell-mark` | 3 | inside one card slot (.bf-slot) |
| `.bf-stack-rest` | 5 | inside one card slot (.bf-slot) |
| `.bf-split-ring` | 4 | inside one card slot (.bf-slot) |
| `.bf-room-bar` | 2 | inside one card slot (.bf-slot) |
| `.bf-room-door` | 3 | inside one card slot (.bf-slot) |
| `.bf-room-light` | 2 | inside one card slot (.bf-slot) |
| `.bf-room-key` | 5 | inside one card slot (.bf-slot) |
| `.bf-room-glow` | 6 | inside one card slot (.bf-slot) |
| `.bf-fan-sign` | 4 | inside a pile-fan card |
| `.bf-fan-square` | 3 | inside a pile-fan card |
| `.bf-fan-time` | 5 | inside a pile-fan card |
| `.bf-card.bf-lifted` | 3 | inside one card slot (.bf-slot) |
| `.bf-xmed` | 4 | inside one card slot (.bf-slot) |
| `.gs-cast-xmed` | 4 | inside the casting card (.gs-cast) |
| `.bf-modes` | 2 | inside one card slot (.bf-slot) |
| `.bf-marked-n` | 3 | inside one card slot (.bf-slot) |
| `.bf-pay-sign` | 3 | inside one card slot (.bf-slot) |
| `.gs-cw-resize` | 6 | inside the chat window |
| `.gs-log-head` | 2 | inside the chat window |
| `.gs-log-jump` | 5 | inside the chat window |
| `.gs-win-tile-many` | 2 | inside a game window |
| `.gs-win-tile-num` | 2 | inside a game window |
| `.gs-opening-leaving` | 2 | inside a game window |
| `.gs-cast-copy-mark` | 3 | inside the casting card (.gs-cast) |

### 1d. Inline numbers set by the code

| Component | Value | File | Competes in | Note |
|---|---|---|---|---|
| SlotView .bf-slot (battlefield card) | box.z = 10 + (line*100 + place)*4  (about 10 to 2,400) | Board.tsx + layout.ts (Z_BATTLEFIELD) | the game screen (.gs-screen) |  |
| SlotView .bf-slot (card selected to attack or block) | Z_MARKED = 4400 | Board.tsx (zOf) + effects.ts | the game screen (.gs-screen) | state: selection raises the whole slot |
| SlotView .bf-slot (hand card, both hands) | Z_HAND + i = 10000 + i | Board.tsx + layout.ts | the game screen (.gs-screen) |  |
| FanCardView / FanMoreView (pile-fan card) | Z_FAN + i = 9000 + i | FanCards.tsx + pileFan.ts | the game screen (.gs-screen) |  |
| ReadingCardView .bf-read (hand card pointed at, enlarged) | hand z + 2000 = 12000 + i | Board.tsx + motion.ts (handReadBox) | the game screen (.gs-screen) |  |
| PeekCard .bf-peek (pile card a spell aims at) | Z_LINES - 201 = 4799 | Board.tsx | the game screen (.gs-screen) |  |
| svg.bf-lines (all settled arrows, crossed swords) | Z_LINES - 200 = 4800 | Board.tsx | the game screen (.gs-screen) |  |
| .bf-stack-slot (stack card i) | Z_LINES - 100 - i = 4900 - i | Board.tsx | the game screen (.gs-screen) |  |
| .bf-stack-slot (stack card pointed at, not the front one) | Z_LINES - 99 = 4901 | Board.tsx | the game screen (.gs-screen) | state: pointer or keyboard focus |
| .bf-stack-slot.bf-stack-waiting (copies on their way) | Z_LINES - 98 = 4902 | Board.tsx | the game screen (.gs-screen) |  |
| .bf-stack-slot.bf-stack-paying ("Still to pay" on an empty stack) | Z_LINES - 100 = 4900 | Board.tsx | the game screen (.gs-screen) |  |
| .bf-stack-caption | Z_LINES - 99 = 4901 | Board.tsx | the game screen (.gs-screen) |  |
| .bf-split ("Change split" button) | Z_LINES - 90 = 4910 | Board.tsx | the game screen (.gs-screen) |  |
| .bf-attacked-life (glow and "N attacking" on a life shield) | Z_LINES - 1 = 4999 | Board.tsx | the game screen (.gs-screen) |  |
| .bf-effects (damage numbers, sparks, fight marks) | Z_EFFECTS = 6000 | Board.tsx + effects.ts | the game screen (.gs-screen) |  |
| FightMarkView kind "dim" (.bf-fight-dim) | Z_FIGHT_DIM = 4550 | Board.tsx | the game screen (.gs-screen) |  |
| slot of a fighting card (Web Animations, for the fight only) | Z_FIGHT = 4600 | Board.tsx | the game screen (.gs-screen) | state: an animation applies z-index for a time |
| ghost of a card leaving during a fight | Z_FIGHT + 1 = 4601 (three places) | Board.tsx | the game screen (.gs-screen) |  |
| merge host slot (host.style.zIndex, put back from data-z) | Z_MERGE + 1 = 4601 | Board.tsx | the game screen (.gs-screen) | state: set and restored by script |
| merge ghosts (old face / partner) | Z_MERGE = 4600 / Z_MERGE - 1 = 4599 (two places) | Board.tsx | the game screen (.gs-screen) |  |
| .bf-merge-dim | Z_MERGE_DIM = 4550 | Board.tsx | the game screen (.gs-screen) |  |
| .bf-merge-burst | Z_MERGE_FX = 4700 | Board.tsx | the game screen (.gs-screen) |  |
| GhostCard .bf-slot.bf-ghost (default: any card leaving) | box.z + 2000 (table card: about 2,010 to 4,400; hand card: 12,000+) | Board.tsx | the game screen (.gs-screen) |  |
| ghost: old face flipping away | box.z + 1 | Board.tsx | the game screen (.gs-screen) |  |
| ghost: copy peeling onto the stack | Z_LINES - 97 = 4903 and Z_LINES - 98 = 4902 | Board.tsx | the game screen (.gs-screen) |  |
| ghost: stack card flipping / resolving / chained onto a tab | Z_LINES - 50 = 4950 (four places) | Board.tsx | the game screen (.gs-screen) |  |
| ghost: copy ghost | Z_LINES - 49 = 4951 | Board.tsx | the game screen (.gs-screen) |  |
| ghost: countered or fizzling spell | Z_LINES - 51 - (its place) = 4949 and lower (two places) | Board.tsx | the game screen (.gs-screen) |  |
| ghost: card shown from a pile / flicker / graveyard swept to exile | Z_RETURN_MARK - 10 (+ i) = 8990+ (three places) | Board.tsx | the game screen (.gs-screen) |  |
| ghost: discard | Z_RETURN_MARK - 20 = 8980 | Board.tsx | the game screen (.gs-screen) |  |
| ReturnMarkView .bf-return-back | Z_RETURN_MARK = 9000 | Board.tsx | the game screen (.gs-screen) | replaces the CSS value 5 |
| StrikeView .bf-strike | Z_LINES - 40 = 4960 | Board.tsx | the game screen (.gs-screen) |  |
| FizzleView .bf-fizzle | Z_EFFECTS + 5 = 6005 | Board.tsx | the game screen (.gs-screen) |  |
| fight mark: umbra tab / shield | Z_LINES + 4 = 5004 | Board.tsx | inside the effects layer (.bf-effects) | no effect outside the effects layer, which is at 6000 |
| fight mark: green wave number | Z_LINES + 5 = 5005 | Board.tsx | inside the effects layer (.bf-effects) | same |
| fight mark: opening-hand count number | Z_LINES + 6 = 5006 | Board.tsx | inside the effects layer (.bf-effects) | same |
| .bf-tags > .bf-tag (attached card tabs) | count - index (1, 2, 3 ...) | Board.tsx (tableCard) | inside one card slot (.bf-slot) |  |
| .bf-tag.bf-tag-held (held card tabs) | count - j | Board.tsx (tableCard) | inside one card slot (.bf-slot) |  |
| AimPointer svg.bf-pointer (the beam while you choose a target) | 26000 | AimPointer.tsx | the game screen (.gs-screen) |  |
| AimPointer .bf-tab-preview (Aura / Equipment tab preview) | 26000 | AimPointer.tsx | the game screen (.gs-screen) |  |

Named constants and where they live: `Z_MARKED` 4400, `Z_LINES` 5000, `Z_EFFECTS` 6000 (effects.ts);
`Z_FIGHT_DIM` 4550, `Z_FIGHT` 4600, `Z_MERGE_DIM` 4550, `Z_MERGE` 4600, `Z_MERGE_FX` 4700,
`Z_RETURN_MARK` 9000 (Board.tsx); `Z_BATTLEFIELD` 10, `Z_HAND` 10000 (layout.ts); `Z_FAN` 9000
(pileFan.ts). Nothing is actually drawn at 5000: the arrows are `Z_LINES - 200`. (SOURCE)

### 1e. Not the game screen (other pages and the dev page)

| Selector | Value | File |
|---|---|---|
| `.bf-dev-note` | 100000 | battlefield.css |
| `.pa-card-qty` | 1 | shell/app.css |
| `.pa-zoom-backdrop` | 50 | shell/app.css |
| `.pa-dialog-backdrop` | 40 | shell/app.css |
| `.pa-rank::before` | -1 | shell/app.css |
| `.pa-chat-tools` | 2 | shell/app.css |
| `.pa-react-row` | 3 | shell/app.css |
| `.pa-admin-menu` | 20 | shell/app.css |
| `.pa-notes-page` | 40 | shell/app.css |
| `.pa-hp-table th` | 1 | shell/app.css |
| `.pa-hp-chip:hover, .pa-hp-chip:focus-visible` | 3 | shell/app.css |
| `.pa-hp-chip-tip` | 4 | shell/app.css |
| `.pa-hp-help-tip` | 1000 | shell/app.css |
| `.pa-hp-face:hover, .pa-hp-face:focus-visible` | 3 | shell/app.css |
| `.pa-hp-face-tip` | 2 | shell/app.css |
| `.pa-app:has(main.pa-frame) > .pa-header` | 30 | shell/base.css |
| `.pa-report-backdrop` | 60000 | report.css |

`.pa-report-backdrop` is the exception: the Report dialog opens from the game's gear menu, inside
`.gs-dock-anchor` (see F-LAY-09).

## 2. Layer boxes (stacking contexts) and how they nest

| Id | Element | Made a layer box by | Number in parent | Parent | Holds |
|---|---|---|---|---|---|
| SC-00 | `page root` | root element | - | - | the site header (.pa-app > .pa-header, not positioned on the game page) and .gs-screen |
| SC-01 | `.gs-screen` | position: fixed + z-index | 20 | SC-00 | EVERYTHING on the game screen. .bf-board, .bf-rail and .bf-cards have position but no z-index, transform or other trigger, so they are NOT layer boxes: their children compete here directly. **This is the one flat list that decides nearly all order.** |
| SC-02 | `.gs-rail (inside aside.bf-rail)` | transform: scale(var(--rail-scale)) | auto (painted at level 0) | SC-01 | player plates, life shields, zone tiles, turn ladder, act button, status trays, and every pop-out they open: .gs-status-list (z 40000), .gs-watching-list (40000), .gs-thisturn-list (86), .gs-known (70), the dungeon map (.gs-map-stepping 30), .gs-control (8), .gs-curse-tabs (6), .gs-holder (3), .gs-libtop (3) **The numbers inside only order things inside the rail. The whole rail sits under every card and arrow.** |
| SC-02b | `aside.bf-rail, only while a dungeon map is stepping` | position + z-index from .bf-rail:has(.gs-map-stepping) | 9000 | SC-01 | the whole rail (SC-02) for as long as the map steps **State-dependent: the rail jumps from level 0 to 9000.** |
| SC-03 | `.gs-life (each life shield)` | isolation: isolate | auto | SC-02 | .gs-life-shield (-1), breathing glow (-2) |
| SC-04 | `.bf-top` | position + z-index | 15000 | SC-01 | turn flash (.gs-turning), pause dim (.gs-pause-dim), table notices (.pa-notes-table), the pause window (.gs-win.gs-pause-win, local 30000), the result banner (.gs-over) |
| SC-05 | `each .bf-slot (battlefield card, hand card, stack card, ghost)` | inline transform (translate3d + scale; the cards scale with --bf-table-scale inside) + inline z-index; also filter when dimmed (.gs-report-pointing) | see the z-index tables | SC-01 | the card face, attached and held tabs (.bf-tag), badges and counters (.bf-badges, .bf-size-float 8), sight corners (.bf-sight 2), attack/block seal (.bf-marked-n 3), pay sign (.bf-pay-sign 3), breathing highlight, lifted face (.bf-card.bf-lifted 3), X medallion, mode lines, split-second ring, rest ring, order tag **Nothing on a card can rise above another slot or the arrows; a hovered tab uses z-index 99 !important inside its own slot only.** |
| SC-06 | `svg.bf-lines` | position + inline z-index (an SVG root is its own painting box) | 4800 | SC-01 | attack blades, block bars, target beams and ripples, source threads, crossed swords, fading copies of lines that just went. Inside, order is DOM order: lines, then swords, then fading lines. |
| SC-07 | `svg.bf-pointer and .bf-tab-preview (AimPointer)` | position + inline z-index | 26000 | SC-01 | the beam and ripple that follow the pointer while a target is chosen |
| SC-08 | `.bf-effects` | position + inline z-index; will-change: transform | 6000 | SC-01 | damage numbers, sparks, every fight mark except the dim |
| SC-09 | `.bf-read (reading card)` | inline transform + z-index | 12000 + i | SC-01 | the enlarged hand card and its cost |
| SC-10 | `pile-fan cards (.bf-fan-card) and .bf-fan-float` | inline transform + z-index | 9000 + i; 9800 | SC-01 | fan card face, its zone sign, square and time counter |
| SC-11 | `single table marks placed straight into .bf-cards` | position + z-index (some with transform) | .bf-peek 4799, .bf-split 4910, .bf-stack-caption 4901, .bf-attacked-life 4999, .bf-fight-dim 4550, .bf-merge-dim 4550, .bf-merge-burst 4700, .bf-tethers 4400, .bf-sweep 4500, .bf-strike 4960, .bf-fizzle 6005, .bf-return-back 9000, .bf-wash 4400 (child of .bf-board) | SC-01 | one mark each |
| SC-12 | `overlay parts handed in by GameScreen (rendered inside .bf-cards)` | position + z-index (fixed for two) | .gs-turn-sweep 3, .gs-nothing-note 40, .gs-roll 4500 (+filter), .gs-flights 14000 (fixed), .gs-balls 14000 (fixed), .gs-opening 17000, .gs-cast 25000, .gs-hand-num 26000, .gs-replay 28000 (+clip-path), .gs-reveal 29000 (+transform), .gs-win 30000, .gs-popup 30000, .gs-away-front 30001 | SC-01 | dice, flying player marks, mana balls, opening hand, casting card and casting flights, hand numbers, replay, report and missed windows, every question window (bubble or tray), the action pop-up, the away window |
| SC-13 | `.gs-replay` | position + z-index + clip-path | 28000 | SC-01 | a complete second Board (its own cards, arrows at its own 4800, hand at 10000 ...), all trapped at 28000 on the live screen |
| SC-14 | `top-level children of .gs-screen` | position + z-index | .gs-corner 16000, .gs-question 16000 (+transform), .gs-dock-anchor 31000, .gs-chat 35000 (+transform while closed), .gs-cw-floating 35001, .gs-cw-zone 35000, .gs-backdrop 40000 (stack close-up, zone viewer, card close-up), .gs-log-peek 40000 (fixed), .gs-loading-ready 45000 | SC-01 | spectating chip, question bar, gear menu and Report button (the Report dialog, .pa-report-backdrop z 60000, is inside .gs-dock-anchor so it counts as 31000), chat and play log, the three full-screen close-ups, the loading burst |
| SC-15 | `chat popped out` | createPortal into a separate browser window (window.open) | - | - | the chat window when popped: outside the page, takes no part in the order |

The tree, in short:

```text
page root
└─ .gs-screen  (fixed, 20)                      <- the one flat list
   ├─ .bf-board            NOT a box (position only; overflow: clip)
   │  ├─ .bf-felt-edge, .bf-wash (4400), .bf-divider
   │  ├─ aside.bf-rail     NOT a box, except 9000 while a dungeon map steps
   │  │  └─ .gs-rail       BOX at level 0: transform: scale(--rail-scale)
   │  │       plates, life shields (.gs-life: isolate), tiles, ladder, act button,
   │  │       status list 40000, watching list 40000, this-turn list 86, known cards 70 ...
   │  ├─ .bf-top           BOX at 15000: turn flash, pause dim, notices, pause window, game end
   │  └─ .bf-cards         NOT a box (pointer-events: none; carries --bf-table-scale, --card-h)
   │       ├─ .bf-slot × n          BOX each: battlefield 10..2400, marked 4400, hand 10000+
   │       ├─ .bf-read              BOX 12000+     reading card
   │       ├─ fan cards             BOX 9000+
   │       ├─ .bf-split 4910, stack slots 4900-i, caption 4901, attacked-life 4999, peek 4799
   │       ├─ svg.bf-lines          BOX 4800       ALL settled arrows
   │       ├─ overlay from GameScreen: dice 4500, flights 14000, turn sweep 3, mana balls 14000,
   │       │     svg.bf-pointer 26000 (aiming arrow), .gs-cast 25000, casting flights,
   │       │     .gs-replay 28000 (a second Board inside), .gs-reveal 29000, .gs-win 30000,
   │       │     .gs-away-front 30001, .gs-hand-num 26000, .gs-nothing-note 40, .gs-popup 30000
   │       ├─ fight dim 4550, .bf-effects BOX 6000, tethers 4400, sweep 4500, merge 4550/4700
   │       └─ ghosts (BOX each), return marks 9000, fizzles 6005, strikes 4960
   ├─ loading ring (auto; burst 45000)
   ├─ .gs-corner 16000, .gs-dock-anchor 31000 (gear, Report dialog inside), .gs-question 16000
   ├─ .gs-backdrop 40000 × 3 (stack close-up, zone viewer, card close-up)
   └─ chat: .gs-chat 35000 / .gs-cw-floating 35001 (popped: another browser window)
```

Other triggers looked for and what was found (RUN, script over both style sheets):

- `transform`: `.gs-rail` (the rail scaling), every `.bf-slot` and fan card (inline), `.gs-question`,
  `.gs-reveal`, `.gs-chat` (while closed), `.gs-hand-num`, `.gs-known`, `.gs-nothing-note`,
  `.bf-attacked-life`, `.bf-split`, `.bf-stack-tag`, small marks. Bubbles placed above their card
  get an inline `translateY(-100%)`.
- `filter`: `.gs-roll`, `.gs-holder`, `.gs-seat-lost`, `.gs-life.gs-targeted`, `.bf-card.bf-unpayable`,
  dimmed slots (`.gs-report-pointing .bf-cards > .bf-slot:not(.gs-lit)`), the hand under split
  second, phased-out cards, several fight marks. All are already boxes or sit inside one, so none
  changes the order by turning on. (THINK: checked by reading, not on screen.)
- `opacity` below 1: `.gs-pause-dim`, `.gs-cast.gs-cast-see`, `.gs-win-peek`, many small marks; same
  remark.
- `will-change`: `.bf-effects` (transform), `.gs-ball`, `.gs-flight`, `.gs-flight-copy`.
- `isolation`: `.gs-life` only. `mix-blend-mode`: `.bf-fight-glow`, `.bf-wash-tint`.
  `perspective`: `.bf-room-half`, `.gs-die`. `clip-path`: `.gs-replay` (inline), small marks.
- `contain`, container queries: none. `position: sticky`: `.gs-log-head` (inside the chat).
  `position: fixed`: `.gs-screen`, `.gs-flights`, `.gs-balls`, `.gs-log-peek`, `.gs-cw-popped`.
- `--bf-table-scale` is a variable on `.bf-cards`, read by sizes inside the cards; it does not
  itself transform `.bf-cards`, so the cards layer is not a box. `--rail-scale` IS used in a
  transform, on `.gs-rail`, and that is what seals the rail.

## 3. What draws: DOM, SVG, canvas, portals

| Thing | Technology | Where it mounts |
|---|---|---|
| Cards, hand, stack, fans, ghosts, marks, badges, windows, rail, notices, chat | DOM | see the tree above |
| Settled arrows: attack blade, block bar, target beam and ripple, source thread, crossed swords | one SVG, `svg.bf-lines` (Board.tsx; looks in Arrows.tsx) | inside `.bf-cards`, 4800 |
| Aiming beam and ripple | a second SVG, `svg.bf-pointer` (AimPointer.tsx) | inside `.bf-cards` (overlay), 26000 |
| Steal tether | SVG `svg.bf-tethers` | inside `.bf-cards`, 4400 |
| Strike and fizzle lines, stack countdown ring, rest ring, coins, badges, map, shields | small SVGs | inside their own piece |
| Embers on the casting card | `<canvas>` (`.gs-cast-embers`, CastingCard.tsx) | inside `.gs-cast`, decoration only |
| Loading vortex | `<canvas>` (`.gs-vortex-canvas`, LoadingRing.tsx) | in `.gs-loading`, before the table is drawn |
| Chat when popped out | `createPortal` into a window opened with `window.open` (GameChat.tsx) | another browser window; no part in the order |
| Replay | the real `Board` a second time (replay.tsx) | inside `.gs-replay`, 28000, `inert` |

No other portal is used on the game screen (RUN: search for createPortal). No WebGL or PixiJS on
the game screen (BATTLEFIELD_RENDERING.md keeps PixiJS as a contingency only).

## 4. The effective order, bottom to top

One list for the whole screen. "Layer box" refers to section 2.

| # | Family | Number | Layer box | Depends on state |
|---|---|---|---|---|
| 1 | Screen background, felt, felt edge, middle divider | auto | SC-01 (.bf-board background; .bf-felt-edge, .bf-divider) |  |
| 2 | Rail: player plates, life shields, zone tiles, turn ladder, act button, status trays AND their pop-outs (status list, this-turn list, known cards, watching list, dungeon map) | auto (level 0) | SC-02 inside SC-01 | Jumps to 9000 (between entries 19 and 20) while a dungeon map steps. |
| 3 | Loading ring while the table is coming | auto | SC-01 | Its burst uses 45000 (top entry). |
| 4 | Turn sweep (band of light when the turn becomes yours) | 3 | SC-12 |  |
| 5 | Battlefield cards, each with everything on it: attached and held cards (tabs), counters, badges, marks, highlights, sight corners, seals, pay signs | 10 to about 2,400 (line, then place; a later card overlaps the one before) | SC-05 slots in SC-01 | A card selected to attack or block moves to 4400. |
| 6 | "Nothing to do" note over a selected card | 40 | SC-12 | Under every battlefield card whose own number is above 40, which is most of them. |
| 7 | Cards leaving the table (ghosts), default | own z + 2000 (about 2,010 to 4,400) | SC-05 |  |
| 8 | Day/night wash; cards selected to attack or block; steal tether | 4400 (tie: DOM order wash, slot, tether) | SC-11 / SC-05 |  |
| 9 | Dice on the table; board-wipe sweep | 4500 | SC-12 / SC-11 |  |
| 10 | Fight dim and merge dim (darken the table) | 4550 | SC-11 |  |
| 11 | Fighting cards (for the fight only), merging cards, cards dying in a fight | 4599 to 4601 | SC-05 | Applied by animation or script, then put back. |
| 12 | Merge burst | 4700 | SC-11 |  |
| 13 | Pile card a spell aims at, peeking out of its tile | 4799 | SC-11 |  |
| 14 | ARROWS, settled: attack blades, block bars, target beams and their ripples, source threads, crossed swords; lines fading out | 4800 | SC-06 |  |
| 15 | Stack cards (front card highest), stack caption, copies arriving, "Change split" button | 4900 - i; 4901; 4902 to 4903; 4910 | SC-05 / SC-11 | A stack card pointed at rises to 4901. |
| 16 | Stack cards leaving (resolving, countered, fizzling), strike line | 4949 to 4951; 4960 | SC-05 / SC-11 |  |
| 17 | Glow and "N attacking" on an attacked life shield | 4999 | SC-11 |  |
| 18 | Effects: damage numbers, sparks, fight slashes, shields, floats; fizzle | 6000; 6005 | SC-08 / SC-11 |  |
| 19 | Cards flying to or from piles (discard, flicker, shown from a pile, graveyard swept), return mark | 8980 to 9000 | SC-05 / SC-11 |  |
| 20 | Pile-fan cards beside the plates; fan float | 9000 + i; 9800 | SC-10 | Tie at 9000 with the rail-while-stepping: the rail is earlier in the DOM, so fan cards win. |
| 21 | Hand cards, yours and theirs | 10000 + i | SC-05 |  |
| 22 | Reading card (hand card pointed at, enlarged); cards leaving a hand | 12000 + i | SC-09 / SC-05 | Exists only while a hand card is pointed at. |
| 23 | Flights of player marks (crown, emblems, energy ...) and mana balls | 14000 (tie: DOM order) | SC-12 |  |
| 24 | Top layer: turn flash, pause dim, table notices, the pause window, the game-end banner | 15000 (inside: DOM order) | SC-04 |  |
| 25 | Spectating chip; question bar | 16000 (tie: DOM order, bar on top) | SC-14 |  |
| 26 | Opening hand window | 17000 | SC-12 |  |
| 27 | Casting card / played-card preview and its flights | 25000 | SC-12 |  |
| 28 | ARROW while aiming (beam following the pointer), Aura tab preview; hand numbers | 26000 (tie: DOM order, hand numbers on top) | SC-07 / SC-12 | Exists only while a target is being chosen; the same beam, once chosen, is drawn at entry 14. |
| 29 | Replay layer (a second whole table) | 28000 | SC-13 |  |
| 30 | Report window, missed-moves window | 29000 | SC-12 |  |
| 31 | Question windows (bubbles and trays), then the action pop-up | 30000 (tie: DOM order, pop-up on top) | SC-12 |  |
| 32 | Away window | 30001 | SC-12 |  |
| 33 | Gear menu, Report button and the Report dialog | 31000 | SC-14 |  |
| 34 | Chat and play log (docked 35000, floating 35001) | 35000 to 35001 | SC-14 |  |
| 35 | Close-ups: stack close-up, zone viewer, card close-up (later one on top); play-log card peek | 40000 (tie: DOM order) | SC-14 |  |
| 36 | Loading burst as the table arrives | 45000 | SC-14 |  |

Where the order depends on state:

- **Selecting an attacker or blocker** moves its whole slot to 4400 (`zOf` in Board.tsx): over its
  neighbours, still under the arrows.
- **Pointing at a stack card** that is not the front one raises it to 4901.
- **Pointing at a hand card** adds the reading card at 12000+; it takes no clicks.
- **A fight** raises the fighting slots to 4600 through a Web Animation for the fight's length;
  a merge sets the host's number by script and puts it back from `data-z`.
- **A dungeon map stepping** raises the whole rail from level 0 to 9000.
- **Choosing a target** adds the aiming beam at 26000; the chosen beam is then drawn at 4800.
- **Hovering an attached-card tab** gives it 99 !important inside its card only.
- **Equal numbers** fall back to the order the pieces are written in (see F-LAY-10).
- **Lifted cards** (`.bf-card.bf-lifted`, picked, marked) move with `translate` / `scale` inside their
  slot; the slot's number does not change.

### Proof run (not the real app)

RUN: headless Chromium with the real `battlefield.css` and `game.css`, on a skeleton of the tree
above (same class names, same inline numbers), every piece laid over one point, order read back
with `elementsFromPoint`. Top to bottom:

```text
closeup-backdrop > chat-docked > gear-dock > away-window > action-popup > question-window > report-window > hand-number > ARROW-aiming > casting-card > question-bar > corner > pause-window > result-banner > table-notices > mana-balls > reading-card > hand-card > pile-fan-card > ghost-discard > effects-numbers > attacked-life-glow > ghost-stack-resolving > stack-caption > stack-card > ARROWS-settled > peek-card > ghost-leaving-in-fight > fight-dim > dice-roll > marked-attacker > ghost-leaving-table > battlefield-card > nothing-note > turn-sweep > status-list > thisturn-list > life-shield-plate > gs-rail > bf-rail > felt-edge
```

With `.gs-map-stepping` inside the rail the rail block moves up to just under the pile-fan card:

```text
closeup-backdrop > chat-docked > gear-dock > away-window > action-popup > question-window > report-window > hand-number > ARROW-aiming > casting-card > question-bar > corner > pause-window > result-banner > table-notices > mana-balls > reading-card > hand-card > pile-fan-card > status-list > thisturn-list > life-shield-plate > gs-rail > bf-rail > ghost-discard > effects-numbers > attacked-life-glow > ghost-stack-resolving > stack-caption > stack-card > ARROWS-settled > peek-card > ghost-leaving-in-fight > fight-dim > dice-roll > marked-attacker > ghost-leaving-table > battlefield-card > nothing-note > turn-sweep > felt-edge
```

Clicks in the same skeleton: with everything present the click goes to `closeup-backdrop`; with the
windows and scrims removed it goes to `hand-card` (straight through the casting card, the
aiming beam, the reading card, mana balls and notices holder, all `pointer-events: none`); with the
hand, fan and stack cards removed it goes to `marked-attacker` (through the arrows, effects and
ghosts). The real-screen proof is still to be done separately.

## 5. The arrow question

### AC-01: A card is under the arrow on the battlefield and over it everywhere else

- **Mechanism:** All settled arrows are one SVG at 4800 in the flat game-screen list. Battlefield cards are 10 to 2,400 (below it); stack cards 4900, pile-fan cards 9000, hand cards 10000, the reading card 12000 and the casting card 25000 are above it. Target beams are routed round the stack (a "clear" box given to the route), but attack blades and block bars are not.
- **Arrow is above:** battlefield cards, cards selected to attack (4400), fighting cards (4600)
- **Arrow is under:** stack cards and their caption, pile-fan cards, hand cards, reading card, casting card
- **To show it on screen:** Put two or three things on the stack during combat (attack with a creature on the right of your line, then cast an instant, or use an attack trigger). Point at the unblocked attacker: its blade runs over the battlefield cards it crosses and under the stack cards on its way to the other player's life shield. Then point at a card in your hand: the enlarged card covers the same blade.
- **Evidence:** SOURCE for the numbers and the routes; RUN on a skeleton page (real style sheets) for the order; THINK that the blade's path crosses the stack column at a real table size

### AC-02: The same beam is above everything while you aim and under most things once you click

- **Mechanism:** Two renderers. While a target is chosen the beam is AimPointer's own SVG at 26000. Once chosen, the beam is drawn again inside svg.bf-lines at 4800.
- **Arrow is above:** while aiming: hand cards, stack cards, the casting card, pile fans, table notices, the question bar, the pause window, the game-end banner
- **Arrow is under:** after the click: all of those. In both states: question windows (30000), report window (29000)
- **To show it on screen:** Cast a spell with a target from your hand (any "target creature" instant). Sweep the pointer across your own hand and across the stack: the beam is drawn over those cards. Click the target: the beam now runs under the stack cards and under a hand card you point at.
- **Evidence:** SOURCE; RUN on the skeleton page

### AC-03: Arrows are over the player plates, except while a dungeon map steps

- **Mechanism:** The rail has no layer number of its own, so it is under every arrow. One rule, added for the dungeon map (spec 0086), gives the whole rail 9000 while a map is stepping; for that time the plates, life shields and pile tiles cover the arrow ends, the life-shield ripple and the "N attacking" glow (4999).
- **Arrow is above:** plates, life shields, graveyard / exile / library tiles (normal state)
- **Arrow is under:** the same, while .gs-map-stepping is in the rail
- **To show it on screen:** Have a spell that targets a player (or an evoked creature, or an attacker being pointed at) showing its arrow to a life shield or pile tile, and venture into the dungeon (or take the initiative) so the map steps at the same time.
- **Evidence:** RUN on the skeleton page (order with and without the class); SOURCE for the rule

### AC-04: The ring on a targeted card shows on a battlefield card and is hidden on a pile-fan card

- **Mechanism:** A beam ends with a ripple drawn on the target's picture, inside svg.bf-lines (4800). A battlefield card is below 4800, so the ripple is on it. A card standing in a pile fan is at 9000, so the ripple and the beam's last stretch are behind it. For a stack card the code avoids the problem by putting the ripple beside the card.
- **Arrow is above:** targeted battlefield card; targeted pile card peeking from its tile (4799)
- **Arrow is under:** targeted card in a pile fan (a flashback, escape or similar card you may still cast)
- **To show it on screen:** Have a card in a graveyard that shows in the fan beside the plate (a flashback card). Cast something that targets that card in the graveyard. Compare with the same kind of spell aimed at a creature.
- **Evidence:** SOURCE; THINK for what shows on screen (the fan card has its own corner marks, which do show)

### AC-05: A card that leaves flies under the arrows or over them, depending on where it leaves from

- **Mechanism:** Each leaving card (ghost) gets its own number: from the table its own z + 2000 (under 4800), in a fight 4601 (under); from the stack 4949 to 4951 (over); a discard 8980, a flicker or a card shown from a pile 8990 (over); from a hand 12000 (over).
- **Arrow is above:** a creature dying or bouncing from the table
- **Arrow is under:** a spell resolving or being countered, a discarded card, a flickered card, a card leaving a hand
- **To show it on screen:** With two spells on the stack that both show arrows (point at the lower one so its beam shows), let the top one, a removal spell, resolve: the spell's card flies over the remaining arrow, the dying creature goes under it.
- **Evidence:** SOURCE

### AC-06: What is ON a card is always under the arrows; the same kind of mark placed beside the card is over them

- **Mechanism:** Counters, badges, attached-card tabs, the ATTACKING tag, sight corners and highlights are inside their card's own slot, so they share the card's place (under the arrows on the battlefield, over them on the stack). Marks drawn as separate pieces are not: "N attacking" on a life shield is 4999 (over), damage numbers and fight marks 6000 (over), the fight dim 4550 (under, so arrows and crossed swords stay bright while the table dims).
- **Arrow is above:** a card's counters, badges, tabs, corner marks, highlight (battlefield)
- **Arrow is under:** "N attacking", damage numbers, slashes and shields, a stack card's order number and badges
- **To show it on screen:** Block an attacker that carries counters and an Aura with a creature that is not opposite it (so a block bar is drawn): the bar crosses over the tabs and counters; at damage the numbers and slashes appear over the bar.
- **Evidence:** SOURCE

### AC-07: Arrows are under every window except the ones opened from the rail

- **Mechanism:** Question windows (30000), report windows (29000), the question bar (16000) and the pause window (15000) are above 4800. The status list, the this-turn list, the known-cards strip and the watching list are written with big numbers (up to 40000) but live inside the rail, which is at level 0: they are under the arrows, under the stack and under every card they reach across.
- **Arrow is above:** status list, this-turn list, known-cards strip, watching list (they open leftwards over the table)
- **Arrow is under:** all other windows
- **To show it on screen:** With the stack holding a few cards (it stands at the right edge, beside the rail) and a beam showing, open a player's status list from their plate, or point at the "this turn" marks, or at your Library tile when you know its top cards.
- **Evidence:** RUN on the skeleton page; SOURCE for where each is mounted; real screen still to be seen

### AC-08: During a replay the table has two sets of arrows on two levels

- **Mechanism:** The replay is a second whole table inside one box at 28000. Its arrows are above the live casting card, hand numbers and aiming beam; the live arrows are under all of the replay.
- **Arrow is above:** everything of the live table
- **Arrow is under:** report window (29000), question windows
- **To show it on screen:** After a combat or a targeted spell, open its report and press R (or click the medallion).
- **Evidence:** SOURCE

### Scenarios to reproduce on the real screen (short list)

1. Attack with a creature at the right end of your line while two or three things are on the
   stack; point at the attacker (AC-01).
2. Cast a targeted instant from hand; move the pointer over your hand and the stack before
   clicking the target; then point at a hand card after clicking (AC-02).
3. Venture into the dungeon while a beam or blade to a life shield is showing (AC-03).
4. Target a flashback card standing in a graveyard fan, and a creature, with the same kind of
   spell (AC-04).
5. Two targeted spells on the stack, the top one a removal spell; point at the lower one and let
   the top resolve (AC-05).
6. Block with a creature not opposite its attacker; the attacker carries counters and an Aura
   (AC-06).
7. Open a status list from a plate (or point at the this-turn marks, or at your Library tile with
   known top cards) while the stack holds cards (AC-07).
8. Replay a combat report with R (AC-08).

Seats: check each as the acting player, as the other player and as a spectator; the numbers are
the same for all three (SOURCE), but the aiming beam exists only for the player choosing.

## 6. Pointer and input

### Rules

`.bf-cards` is `pointer-events: none` and each `.bf-slot` turns it back on, so the gaps between cards
click through to nothing and every overlay inside `.bf-cards` must say for itself whether it takes
the pointer. 151 rules say `none`; these say `auto` (or more):

| Selector | Value | File |
|---|---|---|
| `.bf-slot` | auto | battlefield.css |
| `.bf-tag` | auto | battlefield.css |
| `.bf-badge-at` | auto | battlefield.css |
| `.bf-fan-card` | auto | battlefield.css |
| `.bf-split` | auto | battlefield.css |
| `.gs-corner > *` | auto | game.css |
| `.gs-popup` | auto | game.css |
| `.gs-over` | auto | game.css |
| `.gs-win` | auto | game.css |
| `.gs-reveal` | auto | game.css |
| `.gs-spectator-over` | auto | game.css |
| `.gs-opening` | auto | game.css |
| `.gs-holder` | auto | game.css |
| `.pa-note` | auto | shell/app.css |
| `.pa-notes-more` | auto | shell/app.css |
| `.gs-replay (attribute inert)` | inert: no pointer, no focus | replay.tsx |

Elements with no rule take the pointer by default: `.gs-question` (question bar), `.gs-backdrop`
(close-ups), `.gs-chat`, `.gs-cw-floating`, `.gs-dock-anchor`, everything in the rail. (SOURCE)

All `none` rules (RUN): `.bf-felt-edge`, `.bf-divider`, `.bf-cards`, `.bf-ghost`, `.bf-read`, `.bf-read *`, `.bf-fate-flash`, `.bf-fate-cracks`, `.bf-motes`, `.bf-tethers`, `.bf-sweep`, `.bf-merge`, `.bf-size-float`, `.bf-art`, `.bf-crop`, `.bf-opp-back`, `.bf-state, .bf-pile`, `.bf-attacked-life`, `.bf-tags`, `.bf-lines`, `.bf-pointer`, `.bf-tab-preview`, `.bf-stack-stud`, `.bf-stack-whole`, `.bf-stack-tag`, `.bf-stack-clock`, `.bf-stack-caption`, `.bf-sight`, `.bf-effects`, `.bf-fight-dim`, `.bf-fight-caption`, `.bf-fight-hit`, `.bf-fight-slash`, `.bf-fight-number, .bf-fight-gain`, `.bf-fight-poison`, `.bf-fight-crack`, `.bf-fight-hitflash`, `.bf-fight-splitring`, `.bf-fight-glow`, `.bf-fight-edge`, `.bf-fight-plate`, `.bf-makes`, `.bf-badges`, `.bf-fly-shadow`, `.bf-zz`, `.bf-return-back`, `.bf-return-riffle`, `.bf-token-spark`, `.bf-strike`, `.bf-copy-on-stack`, `.bf-held`, `.bf-slot:has(> .bf-held)`, `.bf-fizzle`, `.bf-card[data-phased="true"]`, `.bf-card[data-phased="true"]::after`, `.bf-fight-ward`, `.bf-fight-dome`, `.bf-fight-spark`, `.bf-fight-shieldbreak`, `.bf-spell-mark`, `.bf-stack-rest`, `.bf-split-ring`, `.bf-room-art img`, `.bf-room-door`, `.bf-room-light`, `.bf-room-key`, `.bf-room-glow`, `.bf-wash`, `.bf-fight-coin`, `.bf-fight-alivering`, `.bf-fight-mote`, `.bf-fight-ptfloat`, `.bf-fight-riser`, `.bf-fight-heldtab`, `.bf-fight-umbratab`, `.bf-fight-umbrashield`, `.bf-fight-shard`, `.bf-fight-regenshield`, `.bf-fight-silvershield`, `.bf-fight-wardring`, `.bf-fan-leaving`, `.bf-fan-sign`, `.bf-fan-square`, `.bf-fan-time`, `.bf-fan-float`, `.bf-xmed`, `.gs-cast-xmed`, `.bf-modes`, `.bf-peek`, `.gs-loading-ready`, `.gs-seat-deciding::before, .gs-seat-deciding::after`, `.gs-life-shield`, `.gs-seat-flare`, `.gs-over-enter`, `.gs-over-entering .gs-over, .gs-over-entering .gs-spectator-over`, `.gs-poison svg`, `.gs-poison-n`, `.gs-prevent svg`, `.gs-prevent-n`, `.gs-libtop-back`, `.gs-libtop-leaving`, `.gs-zone-art`, `.bf-top`, `.gs-gem`, `.gs-corner`, `.bf-breath`, `.bf-breath::before, .bf-breath::after, .gs-life.gs-choosable:not(.gs-targeted)::before, .gs-life.gs-choosable:not(.gs-targeted)::after, .gs-ztray-card.gs-nameable::before, .gs-ztray-card.gs-castable::before, .gs-ztray-card.gs-nameable::after, .gs-ztray-card.gs-castable::after`, `.gs-act-held`, `.gs-nothing-note`, `.bf-marked-n`, `.bf-pay-sign`, `.gs-cw-zone`, `.gs-log-peek`, `.gs-away-front`, `.gs-life-target`, `.gs-hand-num`, `.gs-cast`, `.gs-balls`, `.gs-ball`, `.gs-balls-anchor`, `.gs-cast-flash`, `.gs-turning`, `.gs-opening-cardback`, `.gs-opening-leaving`, `.gs-roll`, `.gs-cast-copy-mark`, `.gs-count svg`, `.gs-count-n`, `.gs-count-pill`, `.gs-map-marker`, `.gs-seat-run`, `.gs-turn-sweep`, `.gs-flights`, `.gs-flight`, `.gs-flight-copy`, `.gs-leaving`, `.gs-curse-tabs`, `.gs-curse-thread`, `.gs-control`, `.gs-reveal-drain`, `.gs-thisturn-list`, `.gs-known`, `.gs-reveal-ring`, `.gs-replay`, `.gs-replay *` (none !important), `.gs-catchup-ring`, `.gs-catchup-bar`, `.gs-pause-dim`, `.pa-notes-table`, `.pa-note-through`, `.bf-stack-slot.bf-stack-paying (inline style)`.

### What can swallow a click meant for a card or a legal target

| Overlay | Takes clicks? | Note |
|---|---|---|
| Settled arrows `svg.bf-lines`, aiming beam `svg.bf-pointer`, tethers | no | full-board SVGs, all `none`: an arrow can never take a click (KEEP) |
| Effects, fight marks, fight dim, sweep, wash, merge, ghosts, flights, mana balls, dice, turn sweep | no | |
| Casting card `.gs-cast`, reading card `.bf-read`, hand numbers | no | solid to the eye, clicks go to what is hidden under them (F-LAY-11) |
| Replay layer | no (`inert`, and `.gs-replay *` none !important) | clicks reach the live table under it |
| Question windows, trays, report window, action pop-up, opening hand, away window, pause window | yes, over their own rectangle only | the rest of the table stays clickable by design ("clicking away answers nothing") |
| A window faded by Peek (Space, or the Peek button): `.gs-win-peek`, 6% visible | yes | you can see the table through it but not click it (F-LAY-11) |
| Question bar `.gs-question` | yes | |
| Close-ups `.gs-backdrop` (card, stack card, zone viewer) | yes, the whole screen | 70% dark scrim; a click on it closes; covers the rail, gear and chat |
| `.bf-top` and `.gs-away-front` holders | no (their windows yes) | |
| "Change split" button, hovered tab, fan cards, stack cards | yes | they are the targets |
| A stack card hidden under its flight (inline `opacity: 0`) | yes | invisible but still a button (F-LAY-11) |
| Hand cards over the land line | yes | hand is 10000, lands under it where they overlap (by the layout contract) |
| Chat (docked or floating) | yes | above every question window (F-LAY-15) |

### Keyboard and focus

| Key or behaviour | Where | Note |
|---|---|---|
| Space held: fade every window (Peek) | GameWindow.tsx `usePeek`, window-level listener | not while typing; lets go on blur |
| Space: resolve now, during the response countdown | GameScreen.tsx, document-level | takes Space first when counting |
| Esc: unselect attackers / blockers | GameScreen.tsx, document-level | |
| Esc: cancel a target, payment or ability choice | GameScreen.tsx, document-level | off while the action pop-up, a close-up or the zone viewer is open |
| Esc: close status list | StatusTray.tsx, window-level | also closes on any pointer-down outside |
| Esc: close gear menu | GameScreen.tsx (GameMenu), document-level | |
| Esc: close a close-up | `onKeyDown` on the dialog | only when focus is inside it |
| R: replay the report | GameScreen.tsx, document-level | not while typing |
| Any key or pointer-down: hurry what is moving | Board.tsx, document-level, capture | |
| Pointer-down on the screen while catching up: skip to now | GameScreen.tsx, capture | |
| Click outside a lit report: table light back | RevealTray.tsx | |

No listener calls `preventDefault` or stops the others for Escape (SOURCE), so the order between
them is whatever each one checks for itself (F-LAY-12). No window traps focus. The three close-ups
set `aria-modal="true"` and focus their close button; bubbles, trays, the opening hand and the
result banner are `role="dialog"` with `aria-modal="false"` or none. Only the replay layer is `inert`.

### What blocks the board while a window is open

Nothing global. A question window blocks only the rectangle it covers; the table, hand and rail
stay live (on purpose: many questions are answered on the table). Only the three close-ups and
the Report dialog put a full-screen scrim up, and they block the pointer, not the keyboard.

## 7. Lifecycle risks seen in the code

| Risk | How it is kept alive | Evidence |
|---|---|---|
| Settled arrows | drawn from the board every time (combat, stack, what is pointed at): no timer. KEEP | SOURCE |
| Attack arrow and swords dimming after the attacker left under the pointer | the "pointed at" value clears only on pointer-leave or blur (F-LAY-13) | SOURCE; THINK on screen |
| Fading copies of lines | cloned outside React into `.bf-lines-leaving`, removed by a 160 ms script timer; the fade itself runs on the style sheet's pace | SOURCE |
| Tethers, sweep, merge, wash | removed when their animation ends (`onAnimationEnd`) | SOURCE |
| "Nothing to do" note | removed by its own `onDone` | SOURCE (not opened further) |
| Ghosts, fight marks, fizzles, strikes, return marks | removed when their Web Animation finishes (`onfinish`); with reduced motion, at once | SOURCE |
| Fight level (4600) and merge level (4601) | animation / script, put back after | SOURCE |
| Table notices | NoticeStack keeps them on a timer (one `setTimeout`) | SOURCE (not opened further) |
| Report window drain, response countdown | timers by design (the countdown is a 100 ms interval) | SOURCE |
| Reading card | cleared when its card leaves the hand (explicit clean-up) KEEP | SOURCE |
| Board timers | one list, all cleared when the board unmounts KEEP | SOURCE |

## 8. Findings

| Id | What was seen | Evidence | Who it affects | Severity | Points to |
|---|---|---|---|---|---|
| F-LAY-01 | There is no one list of layers. On the game screen 81 style rules (34 different numbers) and 50 inline settings set z-index; the names that exist are spread over five files (effects.ts: Z_MARKED, Z_LINES, Z_EFFECTS; Board.tsx: Z_FIGHT, Z_FIGHT_DIM, Z_MERGE, Z_MERGE_DIM, Z_MERGE_FX, Z_RETURN_MARK; layout.ts: Z_BATTLEFIELD, Z_HAND; pileFan.ts: Z_FAN; AimPointer.tsx: 26000 written twice), and about twenty places are written as sums from Z_LINES (from -201 to +6). | RUN (counts by script over the style sheets and a search of the TSX) | every overlay on the game screen | High: it is the root of every case below: nobody can see the whole order in one place | one named list of layers that both the style sheets and the code read |
| F-LAY-02 | Almost everything on the game screen competes in ONE flat list (.gs-screen): .bf-board, .bf-rail and .bf-cards are not layers of their own. The settled arrows sit at one fixed place in the middle of it (4800), with card families on both sides (AC-01, AC-04, AC-05, AC-06). | SOURCE + RUN on a skeleton page with the real style sheets | both players and spectators, any time an arrow crosses the stack, a pile fan, a hand or a leaving card | High: this is the owner's report: the same arrow is above a card in one zone and under it in another | a decided place for arrows relative to each family, written once |
| F-LAY-03 | Arrows are drawn by two separate pieces on two levels: the aiming beam at 26000, the settled beam at 4800 (AC-02). | SOURCE + RUN (skeleton) | the player choosing a target | High: the same arrow visibly changes level at the click | one arrow layer, or two with a stated reason |
| F-LAY-04 | The rail is a sealed box at the bottom of the order. Pop-outs opened from it (status list 40000, watching list 40000, this-turn list 86, known cards 70) cannot rise above any card, the stack or the arrows, whatever number they carry. The dungeon map had the same problem and was fixed alone by lifting the whole rail to 9000 while it steps, which in turn puts the plates over the arrows for that time (AC-03, AC-07). | RUN (skeleton: status list and this-turn list come out under the battlefield card) + SOURCE; real screen not yet seen | anyone opening a status list or pointing at the rail's marks while cards or the stack are near the right edge | High: a window can be partly hidden behind cards; and the one existing patch creates an arrow flip | pop-outs that leave the rail's box, or a rail with a stated layer |
| F-LAY-05 | The top layer (.bf-top, 15000) holds the pause window, the table notices and the game-end banner, but question windows are 30000 and the casting card 25000. The pause window carries the window class (30000) yet counts as 15000; the away window was moved to its own 30001 layer for exactly this reason (spec 0128), the pause window was not. | SOURCE + RUN (skeleton) | a player with a question window or a spell being cast when the other player drops, a notice arrives or the game ends | Medium: notices, the pause window and the result can be covered by a window or the casting card | the layer list decides where notices, pause and game-end sit against windows |
| F-LAY-06 | Layer order is worked round by geometry in some arrows and not others: target beams are routed round the stack and its caption and their ripple is put beside a stack card; attack blades, block bars and attacks at planeswalkers get no such route. | SOURCE (the route helper is given a "clear" box only for stack beams) | combat while the stack is not empty | Medium: two arrow kinds behave differently against the same stack card | one rule for arrows meeting the stack |
| F-LAY-07 | Two overlay parts still carry small numbers from before the table used thousands: the "nothing to do" note (40) and the turn sweep (3). Both come out under most battlefield cards. | RUN (skeleton) + SOURCE | the player who clicks a card that can do nothing; every turn change | Medium: a message meant for the player can be hidden behind the neighbouring cards | give them a place in the layer list |
| F-LAY-08 | Numbers that do nothing or mislead: three fight marks set 5004 to 5006 inside the effects layer (already 6000); .bf-peek (6) and .bf-return-back (5) are replaced by inline values; .gs-banner (16000) has no user in the TSX; a hovered tab uses 99 !important. | SOURCE + RUN (search) | whoever changes layers next | Low: they suggest an order that is not the real one | remove or rename when the list is built |
| F-LAY-09 | The Report dialog is written as the top of everything (60000, full screen) but opens inside the gear's box (31000), so the chat (35000, floating 35001) is drawn over it. | SOURCE; on screen THINK | a player reporting a problem with the chat open | Low: a full-screen dialog partly covered by the chat | place the dialog by the layer list |
| F-LAY-10 | Ties are settled by which piece happens to be written later: 16000 (chip, question bar), 26000 (aiming beam, tab preview, hand numbers), 30000 (windows, action pop-up), 40000 (three close-ups, log peek), 14000 (flights, mana balls), 9000 (rail while stepping, fan cards, return mark), 4400, 4500, 4550. | SOURCE + RUN (skeleton shows the tie results) | rare overlaps | Low: order changes if someone reorders the code | no two families on the same number unless stated |
| F-LAY-11 | What you see and what takes the click do not always match. A window faded by Peek (6% visible) still takes clicks; a stack card hidden under its flight (invisible) is still a button; the reading card, the casting card and the replay layer are solid to the eye but let clicks through to cards hidden beneath them. | SOURCE; RUN on skeleton for the click going to the card under pointer-events:none layers; on screen THINK | any player clicking near a preview, a faded window or during a replay | Medium: a click can land on something the player cannot see, or be swallowed by something they cannot see | input priority written per layer, separate from visual order (master prompt section 4) |
| F-LAY-12 | Keyboard: no window traps focus or makes the table inert (the three close-ups say aria-modal="true" but Tab still reaches the cards behind them; question windows are plain dialogs). Escape is listened for by several independent listeners (unselect attackers, cancel the spell, close the status list, close the gear menu, each close-up) with hand-written exceptions only for the action pop-up and the close-ups, so one press can both close the status list or gear menu and cancel the spell. Space is shared by Peek and "resolve now". | SOURCE | keyboard users; anyone pressing Esc with a list open while choosing a target | Medium: one key press can do two things; focus can sit on something behind a full-screen window | one place that decides who gets a key |
| F-LAY-13 | The "attacker pointed at" state is cleared only when the pointer leaves or focus moves. If the card goes away under the pointer it stays set: every crossed-swords mark is then drawn dimmed, and that card's attack arrow shows by itself the next time it attacks, until the pointer enters and leaves an attacker. The hand's equivalent state has a clean-up; this one has none. The stack's "pointed at" state is the same shape. | SOURCE; THINK for the on-screen result | both players, after an attacker dies or leaves while pointed at | Medium: an arrow or a dimming that outlives its cause | derive it from what is on the table, as the lines themselves are |
| F-LAY-14 | Some overlay lifetimes are on script timers beside animation clocks: fading line copies are removed by a 160 ms timer while their fade runs on the style sheet's pace (three times faster while catching up); fighting cards get their level from an animation and merging cards from a script that puts the old value back; tethers, the sweep, merges and the wash remove themselves when their animation ends (never, if the animation does not run). | SOURCE | rare: a hurried or hidden tab, catch-up | Low: a mark could stay if its animation never ends | lifetimes tied to state, with the animation only for looks |
| F-LAY-15 | The floating or docked chat (35000 / 35001) is above every question window (30000), the away window and the gear; only the close-ups are above it. | SOURCE + RUN (skeleton) | a player with the chat open over a prompt | Low: whether chat may cover a prompt is a design decision nobody wrote down | decide in the layer list |

## 9. What already works and should be kept

- **Arrows and effects never take a click.** Every full-board overlay is `pointer-events: none`
  (BATTLEFIELD_RENDERING.md decision 5). The proof run shows the click reaching the card through
  all of them.
- **Arrows are drawn from the game's state**, not from timers; they fade out over 160 ms instead of
  vanishing (spec 0063).
- **One renderer.** DOM for cards, SVG for lines; the two canvases are decoration only.
- **`.bf-cards` passes clicks through its gaps**; each card slot opts in.
- **The base order is sound and readable to a player:** table, then hand, then the casting card,
  then windows, then the gear, then close-ups. The gear is kept above wide trays on purpose
  (Phase 9 W-00 rule 5); the away window is in front of a player's own windows on purpose
  (spec 0128).
- **A selected attacker rises over its neighbours but stays under the arrows** (Z_MARKED, with a
  comment that says why).
- **The stack is over the arrows on purpose** (spec 0066 comment at `svg.bf-lines`), and target
  beams are routed round it. This is a decision to carry into the layer list, not a bug by itself.
- **Three named constants already exist** in effects.ts (Z_MARKED, Z_LINES, Z_EFFECTS) and most of
  Board.tsx is written relative to them: a start for one list.
- **Peek is one switch for every window** (Space or the Peek button).
- **A click or key hurries movement** rather than waiting (Phase 10 A-00).
- **`.bf-board` uses `overflow: clip`**, which keeps focus from scrolling the table.
- **The replay layer is `inert`** and clipped to the table, so the plates stay live.

## 10. Not covered

- Nothing here was seen on the real game screen: no server was started. Every "on screen" effect
  is RUN on the skeleton or THINK until the real-screen pass.
- Inside the windows (CardTrays, QuestionWindows, TriggerWindows, DiceWindows, OpeningHand,
  RevealTray): only their outer frame and class were read, not every inner piece.
- Inside the rail: the order between plates, tiles and marks was listed from the style rules, not
  walked component by component.
- Touch input, Firefox and WebKit differences (`:has`, `will-change`), and the WatchPage's small
  differences were not examined.
- Whether an attack blade's path really crosses the stack column at 1920x1080 and above was not
  measured (AC-01 is THINK on that point).
- The site header stays in the page behind the game screen; whether Tab can reach it was not
  checked.
- Dev pages (`/dev/bench`, `/dev/board`) were left out.
