# 0189 — The ring while they choose, the stack's words and threads, the clicked-card words, the life shield's glow

**Status:** **Approved by the owner 2026-12-11 (by prompt)**, Phase 12 Decisions 57, 58, 59, 60 and 61
(Canvas 15 "A: magenta, none on stack", Canvas 16 "A: say why on their move", Canvas 17 "A's pace with
B's breathing"), plus one plain fix (the close-up picture's shape). **Released in 1.99.0.**
**Follows:** spec 0173 (Decision 39, the ring on the waiting screen), spec 0181 (theirs magenta on the
stack, the strip's words), spec 0176 (Decision 40, the wrong-click note), spec 0090 (the breathing
glow's paint rule), specs 0028 / 0066 / 0181c (the source thread, now removed).
**Canvases:** `local/notes/phase-12/canvases/canvas-15-their-choice-ring.html`,
`canvas-16-nothing-note.html`, `canvas-17-life-shield-glow.html`.
*(2026-12-21, a documentation check: "magenta" below is dark red since spec 0192 (Decision 64, released with this spec in 1.99.0): the class and the colour name `--c-theirs` are unchanged, its value is not. The plaque named under Decision 58 was removed by spec 0256; whose a stack card is is said by its edge and by the Next label under the act button.)*

## Decision 57 — the ring while the other player chooses

- While the other player answers a question about a card, the waiting player's screen rings that card
  in **magenta**, their colour (gold means "you can click this"), with a magenta glow.
- **No ring** on a card shown on the stack: it already wears its magenta outline (spec 0181). That is
  the stack item itself, a copy on its way, and a spell's own card. A trigger's or an ability's source
  on the table keeps its ring.
- **No ring on the card being cast** (owner, from a 1.98.0 screenshot: a still gold frame sat behind
  their floating, bobbing casting card and looked like a second card). It already shows big in front
  of everyone.
- Spectators: spec 0181's rule. Watching from the other seat, magenta; watching from the asker's
  seat, gold, as that spectator sees the asker's stack edge gold.
- Not changed: the asker's own gold far-spot ring (`.gs-far-ring`). It is drawn at a card's still box,
  so on a casting card it would stand still behind the swaying card too. It only appears when a window
  can't fit beside its card (step 4), which a casting card at the stack's spot hasn't been seen to
  reach. Noted, not changed.

## Decision 58 — no "yours trigger" / "RudeLeft's trigger" line

- The line under a stack card's name that only said whose it is and its kind ("yours trigger",
  "Pat's trigger", "yours") is gone. No line and no empty band are drawn. The gold or magenta outline
  and the plaque ("Next: Pat's trigger") still say whose it is.
- A line that says what it aims at stays as it was ("yours → Raging Goblin", "Pat's → you").

## Decision 59 — the words when a clicked card can't do anything

- When the game gives no reason of its own, "Nothing to do with this card right now" is replaced:
  - on the other player's move (nothing is asked of you, the act button says "Bob's move"):
    **"Wait for your turn to act"**;
  - on your own move: **"This card can't do anything right now"**.
- A reason the game gives (Decision 40) still shows instead.
- One source for the words: `choosing.ts` `nothingWords`, used by the wrong-click note and the
  nothing-to-do note (`NothingNote` takes its text; nothing is hard-coded).

## Decision 60 — attack the player: the life shield glows in its own shape

- When the other player's life shield can be chosen (choosing what attackers attack, or a target),
  the square gold box is gone. A gold glow follows the shield picture's own outline, about twice as
  bright at its peak as a card's bright half.
- A breath every 1.8 s (A's pace). The shield swells about 8% and back with each breath (B), round its
  centre: the number stays centred and the plate doesn't move.
- Paint cost (spec 0090): each glow layer is the shield's picture with a still drop shadow, under the
  shield. Only opacity and transform animate. The longhand animation properties are used because the
  CSS minifier turns a nameless shorthand into "animation: none" (spec 0130 step 8a).
- Reduced motion: the bright glow, still, no swell, no box.
- Cards that breathe gold, the zone tray and a targeted life total are unchanged.

## Decision 61 — no dotted thread to a stack card's source; the source lights in its owner's colour

- The faint dotted thread from a stack card back to the permanent it came from (specs 0028, 0066,
  0181c) is removed. Its drawing, its `sourceThread` route, `SOURCE_AT` and the line theme are gone.
- Pointing at a stack card still lights its source, now in the item's owner's colour: **magenta for
  theirs**, gold for yours. It follows spec 0181's rule, spectators included. The targets it aims at
  still lift gold, and aiming arrows are unchanged.

## Fix: close-up picture shape

- The owner's 1.98.0 screenshot of Orc Army Token's close-up showed the picture with its sides cut
  off. `.gs-inspect` is a flex row, so a long text column stretched the picture's box taller than a
  card. The picture now keeps its own card shape (`align-self: flex-start`). The fix is commit
  62ccbb5c, cherry-picked.

## How it is built

- `frontend/src/battlefield/theirRing.ts`: which card the waiting ring is on and whose colour it
  wears, or none. `GameScreen.tsx` draws it.
- `game.css`: `.gs-their-ring` magenta (`--c-theirs`), `.gs-their-ring-mine` gold. The life shield's
  glow is `.gs-life.gs-choosable:not(.gs-targeted)::before/::after` with `gs-shield-dim`,
  `gs-shield-bright` and `gs-shield-swell`. `.gs-inspect-art` has `align-self: flex-start`.
- `stackRead.ts` `stripSaid`: no words when nothing is aimed at. `Board.tsx` draws no strip for an
  empty line.
- `choosing.ts`: `nothingWords`, `NOTHING_NOW`, `WAIT_YOUR_TURN`. In `GameScreen.tsx`, it is the
  other player's move when you have no question and your own turn isn't passing for you.
- `Board.tsx`: the source-thread loop is removed. `liftedTheirs` adds `bf-lifted-theirs` and
  `data-lifted-tone="theirs"`, and `battlefield.css` draws it in magenta.

## Checks

- `fixes0189screen.test.tsx` (the real game screen with spec 0112's Lab frames):
  - F-0189-A: magenta ring on a battlefield card.
  - F-0189-B: no ring on their stack item, on the spell's card, on a copy on its way or on the card
    being cast.
  - F-0189-C: spectators.
  - F-0189-E: the three word cases, plus a real click on each move.
  - F-0189-F: no rectangle round the shield, the glow's shape and brightness, 1.8 s with an 8% swell,
    only opacity and transform moving, reduced motion.
- `fixes0181.test.tsx` F-0189-D: a trigger aimed at nothing has no strip (either seat), and an aimed
  one keeps its line.
- `fixes0066.test.tsx`: no source thread for a stack item whose source is on the table.
- `fixes0100.test.tsx`: their trigger's source lights magenta, yours gold, and a spectator follows
  0181. The sheet's colours are checked too.
- Updated: `fixes0058`, `fixes0176screen` (the new words). `fixes0181c.test.ts` is removed: its only
  subject was the thread.
- Mutation checks, each caught:
  - Decision 57: the ring back to gold; the stack check removed; the stack-item id ignored; always
    the gold class; the casting rule removed; the casting ring drawn at its still box again.
  - Decision 58: the whose-only line back; the empty strip drawn; aimed lines dropped.
  - Decision 59: the two word cases swapped; the game's reason not winning; their move never
    detected (twice).
  - Decision 60: the box back; a box-shadow ring on the glow; no swell; the swell kept under reduced
    motion; a filter animated instead of opacity.
  - Decision 61: never magenta; always magenta; the thread drawn again.
- e2e on stack B:
  - `match-choosing.spec.ts`: the waiting ring's colour is checked in the real page.
  - `match-closeup.spec.ts`: the picture's width to height is 0.69-0.74. It fails with the fix
    reverted.
  - `match-stack-leave.spec.ts`: no frame draws a source thread.
- Shots in `local/notes/phase-12/shots/0189/`.
