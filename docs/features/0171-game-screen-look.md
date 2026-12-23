# 0171 — Phase 12 Standard 2: the look of the game screen

**Status:** **Approved by the owner 2026-12-10 (by prompt)**, Phase 12 Gate 3, Canvas 6 v1 answer A
(`local/notes/phase-12/canvases/canvas-6-look.html`) and Canvas 7 v1 "Magenta"
(`local/notes/phase-12/canvases/canvas-7-their-aim.html`), Decisions 24-27
(`docs/history/phases/phase-12/PHASE_12_DECISIONS.md`). The approved standard is
`docs/standards/PHASE_12_APPROVED_STANDARDS.md` Standard 2; the inventory it came from is
`docs/history/phases/phase-12/inventory/look.md`. Part of Phase 12 (Battlefield Standardization; Decision 13:
standard by standard).
**Built:** 2026-12-10, on branch `p12-look` (from main 7da2dea2, after spec 0170); not pushed, not
released. *(2026-12-17, a documentation check: released in 1.94.0.)*
**Follows:** spec 0170 (the layer list, whose `ci/check-layers.mjs` this check copies), 0168 (the
picture sizes, UI-008, kept), 0069 and 0070 (the arrows' looks), 0100 item 7 (their aim's own
colour, now magenta), 0078 (the size numbers), 0090 and 0095 (the soft glows), 0132 (the pages'
one style, which the game screen does not take).
**Rule:** AGENTS.md UI-010 (one colour list, one colour one meaning; gate `ci/check-colours.mjs`).

## What the player sees

- Every game window is the same green window: the question, report, reveal, close-up, game menu,
  status lists, the log peek, the spectator's result and, on the game screen, the Report dialog.
  The "who" line is the same small gold capitals in all of them (the report's blue went); titles
  are in the card face at one size.
- One button set: a gold main button, an outlined gold second button (CLOSE is one), and one grey
  "unavailable" look. Choice chips use the same set.
- One colour, one meaning (Decision 26): gold = you can click or choose it; orange = attack and
  damage (the ATTACKING tag turns orange, damage and "down" numbers too); blue = block; magenta =
  the other player's aim (their beams and the corners on what they picked, Decision 25); crimson
  = something you lose (picked to discard or sacrifice, the Discard act, an empty library),
  darker than before; green = gains and growth; ice = protection; a white ring with a dark halo =
  keyboard focus only.
- Paying from your hand shows teal, not the block blue. Hover no longer turns things gold.
- Every count is one light bubble with dark figures.
- Close is drawn one way: the same × as the cancel coin, everywhere on the game screen.
- The Tab key shows one white ring on whatever it reaches; a mouse click never shows it.

## The colour list (Standard 2 item 5)

`frontend/src/battlefield/colours.ts`, `COLOUR`, written once per page as `--c-<name>` and
`--c-<name>-rgb` (channels, for `rgb(var(--c-x-rgb) / N%)`) by `ensureColourStyles()` (Board and
the Report dialog call it at load). Code uses `COLOUR.x` and `tint(colour, alpha)`.

| Name | Value | Meaning |
|---|---|---|
| `gold` / `goldLine` / `goldEdge` | `#f2c46a` / `#d9b26a` / `#e0a44a` | You can click or choose it; the WHO line; your TARGET tag |
| `mainTop` / `mainBottom` / `mainEdge` / `mainInk` | `#e6c27a` / `#c89a4c` / `#f0d49a` / `#1a1206` | The main button |
| `attack` / `attackGlow` / `attackInk` | `#ff6a2a` / `#ff5a1f` / `#1a0a02` | Attack and damage; the ATTACKING tag |
| `block` / `blockTag` / `blockInk` | `#3aa8ff` / `#2f6fae` / `#eaf4ff` | Block; the BLOCKING tag |
| `theirs` / `theirsCore` / `theirsRing` | `#ff4fb3` / `#ffe3f3` / `#ff9fd4` | The other player's aim |
| `lose` / `loseText` | `#b8283c` / `#e0566c` | Something you lose (`loseText` for words on the window, 4.8:1) |
| `gain` | `#7be08a` | Gains and growth |
| `ice` | `#bfe3ff` | Protection |
| `focus` / `focusHalo` | `#ffffff` / `#000000` | Keyboard focus only |
| `bubble` / `bubbleInk` / `bubbleRing` | `#e9eee8` / `#101512` / `#0e1512` | The one number bubble |
| `hover` | `#c6cfca` | Hover (off gold) |
| `window` … `windowRaised` | `#121a17`, edge `#3a4a42`, ink `#e3e8e4`, title `#f1efe6`, body `#c6cfca`, muted `#8d9a92`, raised `#1b2420` | The window family |
| `offInk` / `offEdge` | `#6f7a74` / `#2e3a34` | Unavailable |
| `payHand` | `#4fc9c0` | Paying from the hand |

*(2026-12-21, a documentation check: spec 0192 (Decision 64) changed two meanings' colours. Their
colour is dark red, not magenta (`theirs` `#a81c1c`, `theirsCore` `#ffd9d4`, `theirsRing` `#e8605a`,
and a new `theirsText` `#f47870` for words), and "something you lose" is dark violet, not crimson
(`lose` `#6a2aa8`, `loseText` `#b48ae6`, a new `loseInk`). Where this spec says magenta or crimson
below, read those. The list has grown with later specs.)*

Then the palette: every other colour the game screen draws, named by family and lightness
(`gold82b`, `slate7`, `moss30`...), near-duplicates (less than 3 apart in CIELAB) under one name,
the merged values in a comment; the card-type frames (`landFrame`...), the mana colours and the
loading ring's lights keep their looks under names. 362 names in all.

## Decided here (not by the owner)

1. **Close drawn one way** = one SVG × (`CloseMark.tsx`, the cancel coin's path) on every close
   button that showed a letter (the chat, the zone tray, notices, the Report dialog and its card
   chip). The word CLOSE at a window's foot stays a second button.
2. **Paying from the hand** = teal `#4fc9c0` (Standard 2 only said "not the block blue");
   owner approved on Canvas 8 (Decision 28).
3. **Paying by sacrifice or discard** = crimson (something you lose), the corner sign in the
   readable `loseText`; exile pay stays ice. Owner approved on Canvas 8 (Decision 28).
4. **Power/toughness down and damage numbers** = attack orange (was a coral red).
5. **Crimson words** on the dark window use `loseText #e0566c` (4.8:1); `#b8283c` on the window is
   only 2.9:1, so it fills shapes (white on it is 6.2:1).
6. **The slim question bar's title** stays one step smaller (lg) than window titles: it is a bar,
   not a window.
7. **Corners:** 2, 4, 8, 12 px, a pill (999px), a circle (50%), or a size that grows with its card
   (`calc(var(--card-h) * n)`, `em`, `%`). 3 and 5 px became 4; 6, 7, 9 px became 8; 10 and 11 px
   became 12 on windows, art and opening cards, else 8; 14 px and up became pills.
8. **Typing boxes:** a click into a box counts as `:focus-visible` in browsers, so their ring waits
   for the Tab key (`html[data-focus-by]`, set by `useFocusBy` in `keys.ts`).
9. The Report dialog and notices are shared with other pages: only the game screen's copy changes
   (`.gs-screen` scope); the × in them changed everywhere (same glyph, drawn).

## Scope

The game screen only: `frontend/src/battlefield/**`, the Report dialog on the game screen
(`ReportDialog.tsx`, `report.css`), the notices' close mark, `Hourglass.tsx`. Kept as they were:
the medallions, PEEK and "or hold Space", the bubble pointer, the act pill and its coin, the
picture sizes (UI-008), the card-type frame colours, counters' colour plus symbol, the word tags,
animations, match speed and reduced motion; every layer number (UI-009). Not here: icons (Gate
7), where windows point (Gate 6), the pages outside the game.

## Rules and boundaries

- AGENTS UI-010 (new, with its gate). UI-009 unchanged and green.
- No player-visible words changed.

## Acceptance tests

- **F-0171-A** (the list, `look.test.ts`): names unique, every value a six-digit hex, the style
  block writes `--c-` and `-rgb`, once per document; every `--c-` name the sheets use exists.
- **F-0171-B** (meanings): the meaning values; ATTACKING orange, TARGET gold, BLOCKING blue;
  their beam, strike and corners magenta and no periwinkle left; discard act, empty library, pay
  sacrifice and discard crimson; hand pay not block blue; damage and down orange, up green; no
  hover rule sets a gold.
- **F-0171-C** (one window family): one rule frames all twelve window classes, none draws its
  own frame; the Report dialog joins it on the game screen; one gold WHO rule, the report's
  blue rule gone; titles in the card face at xl.
- **F-0171-D** (one button set): main gradient, second outlined gold, disabled the off look
  without opacity; no `.gs-win-btn-quiet` rule; no page buttons in the game; CLOSE is second.
- **F-0171-E** (one focus look): the white ring with the dark halo on `:focus-visible`; no other
  rule styles focus or removes the outline.
- **F-0171-F** (common fixes): one bubble rule for every count; the one close path and no × or ✕
  letter in a close button; corners from the list; no "Inter".
- **F-0171-G** (the gates): `node ci/check-colours.mjs --self-test` (12 planted cases) and the
  repository clean, in CI's checks job; `typeScale.test.ts` reads `battlefield.css` and every
  `font:` shorthand, multi-line ones included.

Amended to the new names and values (the standard changed what is right): `CastingCard.test.ts`
(sparks merged into the list's names), `fixes0074` and `fixes0100` (their strike and beam
magenta), `fixes0078` (down and damage orange, the list's grey), `fixes0085`, `fixes0100screen`,
`motion.test.ts` (the list's gold), `fixes0090`, `fixes0095` (the same glows, named),
`fixes0169screen` (the result window's second button).

## As built (2026-12-10, branch p12-look) -- what was built, not a change to the spec

Checked on the real app, stack B (port 8081) built from the branch, in three two-seat games and the
dev board, at 1920x1080. Screenshots in `local/notes/phase-12/shots/0171/` (before shots of the
same moments in `local/notes/phase-12/shots/`, `shots/0169/` and `shots/0170/`). Measured with
`getComputedStyle`:

- Question bubble, report window, close-up, game menu and (on the game screen) the Report
  dialog: background `rgb(18, 26, 23)`, edge `rgb(58, 74, 66)`, 12 px corners, the one shadow
  with the thin gold inner line; WHO line `rgb(217, 178, 106)` 12 px in both the question and the
  report; titles in the card face at 24 px, `rgb(241, 239, 230)`.
- ATTACKING tag `rgb(255, 106, 42)` with dark ink, on both seats; BLOCKING `rgb(47, 111, 174)`
  (dev board: a real game's defender was never asked to block in three tries).
- Your beam `#f4c25e`; the other seat sees it `#ff4fb3`, with magenta corners on the target.
- Discard act: crimson edge `#b8283c`, words `#e0566c`; the picked card ringed crimson.
- Count bubble: `rgb(233, 238, 232)` with `rgb(16, 21, 18)` figures.
- The Tab key: a card and a window button get `2px solid #ffffff`, offset 2 px, and the dark
  5 px halo, `:focus-visible` true, `data-focus-by="key"`; after a mouse click the focused button
  is not `:focus-visible` and draws no outline (`data-focus-by="pointer"`).
- The result window's buttons: the main gold gradient and the outlined second.
- e2e on stack B, unchanged: `match-report` (the Report dialog in the game), `match-concede`
  (two: the result window's buttons, the chat's close), `match-card-trays` and `match-numbers`
  (the second buttons' old `gs-win-btn-quiet` hook, kept on the elements), `match-ability-menu`
  (a Close by its name): 6 passed. No e2e assertion needed changing: none read a game-screen
  colour.
- Speed, `ci/measure.mjs touched` (redraw bench and game, repaint, busy board; 3 runs each)
  against `local/notes/phase-12/baseline/1.91.1-stack-b`: no number more than 10% worse; the
  moves past 10% are all lower (style time, GC, worst frame), within run-to-run spread.
