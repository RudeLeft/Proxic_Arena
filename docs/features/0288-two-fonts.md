# 0288 — Two fonts, eight sizes

**Status:** Built, released in 1.132.0 (2026-12-25). Approved (Decision 165, 2026-12-25). The canvas is `local/notes/canvases/canvas-88-fonts/index.html`.
The standard is `docs/standards/FONTS.md` (AGENTS UI-021).

*(2026-12-26, a documentation check: button words follow spec 0290's capitals since 1.135.0.)*

## What players see

Every page and the game use two fonts. Beleren, the letters on a Magic card, names things: a page, a window, a player,
a deck, the top menu, the gold button. Inter is everything else: what you read, count and type.

- A life total is bigger (48), on a shield a quarter bigger. A total of three characters ("100", "-12") is a little
  smaller, as before.
- "Bigger text" in the game menu makes power, toughness and counters larger; a life total is already larger than it made it.
- Buttons read "Look at board", no longer "LOOK AT BOARD". Only small labels are capitals.
- The letters are the same on every computer, because both fonts come with the app.

## How it works

- `styles.css`: the two faces, eight sizes (`--pa-size-*`), one label spacing (`--pa-track-label`). `--pa-display`,
  `--pa-mono`, the sizes 13, 21, 24, 32 and 34 and the ten Barlow files are gone; four Inter files (github.com/rsms/inter
  4.1, SIL Open Font License) come in, two of them asked for at once by `index.html`.
- `Sign.tsx`: the small signs neither font has, drawn (a folding arrow, a bin, a pencil).
- The plate's head is 68 high, not 55, and its shield 58 wide, not 47: `plate.ts` and `game.css` say the same, and
  `LIFE_R` follows, so an arrow still stops at the shield's edge.
- With your Sideboard there are four piles, each as wide as its name asks (`FOUR_PILES`).
- `actFit.ts`: the act button's line widths, now of the fonts players really get, so no spare for an unknown one.
- The sleeping z's are a little smaller: Inter's z is wider than Barlow's and they would have met.
- The emails ask for Inter; their eight sizes are four.

## Tests

`typeScale.test.ts` (fonts, sizes, weights, capitals), `look.test.ts`, `oneStyle0132.test.ts`, `plate0250.test.tsx`,
`fixes0255act.test.tsx`; in the browser the page and game specs that measure lines and windows.
