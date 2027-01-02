# 0322 — A new reading font

**Status:** **Approved by the owner 2027-01-01 (by prompt)**: Canvas 126. Built; released in 1.164.0.
**Owner decision:** Decision 209.

## What the player sees
- Everything you read, count or type is in Source Serif 4, a book font like the rules text on a card. Names and titles stay Beleren.
- Nothing moves: a line is as tall as before, and digits have equal widths.
- Emails ask for the same font; a mail program without it shows Georgia.

## Rules
- The small-text files, drawn at 102.2%: the look the owner chose. `docs/development/FONTS.md` has the standard.
- The everyday letters load first in small files (about 25 KB each); a whole file only for a letter outside them.
- A sign the font lacks is drawn (`Sign.tsx`): the empty ring of the Ring's steps.

## Tasks
| # | Task | Done when |
|---|---|---|
| 1 | The files, the styles, the letter widths of the act button | Page tests; the act button's words all still fit |
| 2 | No cut or moved word on any page or in a game | Every page, a game and the window catalog measured beside the old font |
| 3 | The emails | Mail tests; a mail seen in a mail program after the release |
