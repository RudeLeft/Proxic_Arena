# 0212 — The plaque beside the stack, the pointer inside its target, the game screen grown for 4K

**Status:** **Approved by the owner 2026-12-15 (by prompt, Canvas 35: option A for F-A, F-B and
F-D, F-C kept as it is; Phase 12 Decision 86).** **Built (on main), not released.** *(2026-12-17, a documentation check: released in 1.104.0.)*
*(2026-12-21, a documentation check: F-A's plaque is gone since spec 0256 (Decision 123, 1.116.0):
what comes next is the "Next" label under the act button (`NextLabel.tsx`), and `stackPlaqueBox`,
`PLAQUE_H` and `PLAQUE_GAP` were removed with it. The pointer (F-B) and the scale (F-D) stand as
built; the left column's "+N" fold is a "…" mark since spec 0257.)*
*(2026-12-22, a documentation check: `PlayerSigils.tsx`, named in the As built list, was removed by
spec 0250 (the player plate, 1.112.0).)*
**Follows:** the Gate 9 closure layout findings F-A..F-D, researched in
`local/notes/phase-12/gate-9/layout-findings-research.md` and drawn on Canvas 35
(`local/notes/phase-12/canvases/canvas-35-layout/`); spec 0181b (the plaque's fixed height,
`PLAQUE_H`), spec 0190 (the target pointer, Decision 62), spec 0202 (the plaque says who is
choosing), spec 0211 (the one tap mark, Decision 85).

## Why

The Gate 9 closure shots found four places where the layout got in the way. The plaque under the
stack covered your bottom-right permanent (F-A). The target pointer above a table card stood over
the card in the row above (F-B). The report window over the lands (F-C) the owner kept. On a 4K
screen the board grew but the windows, plaques, words and corner buttons stayed at their 1080
sizes, so they looked half as big as everything round them (F-D).

## What the player sees

RudeLeft casts Shock at Pat's Grizzly Bears, then Giant Growth at Serra Angel; Pat answers with a
Giant Growth. The plaque, "Next: Pat's Giant Growth, at Craw Wurm / Your turn to respond", now
stands **to the left of the stack, its foot level with the bottom stack card's foot**. RudeLeft's
Leyline of Sanctity in the bottom-right corner is never under it, nor are the stack cards, their
numbers, the big card being cast with its cost under it, or the rail.

The small glowing arrow on what a spell aims at now stands **inside the target, just under its
name**, within the card's outline: Grizzly Bears wears it on its art, not over the card above
it. It never covers the card's own marks: the tap mark, the numbered gem, zZz, haste, the pile's
"×N", the attack seal, another cost's sign or the left column's sigils (the column folds into
"+N" one sigil sooner on a small card while the arrow is there). A share of divided damage
("2") stands to the arrow's right. A spell aimed at another spell on the stack still wears the
arrow above it (Decision 66).

On a 3840x2160 screen at 100% the whole game screen is the 1920x1080 screen **exactly twice as
big**: windows, plaques, words, the gear, the bug button and "List choices" grow with the board.
On 2560x1440 everything is 4/3 of its 1080 size.

The report window keeps its place (F-C kept).

## Scope

In: the game screen at every supported size (UI-006), both players. Out: the pages outside the
game (lobby, Hall, Deck Depot, Account, Admin); the report window's place.

## Rules and boundaries

- **The plaque** (F-A): `effects.ts` `stackPlaqueBox` -- `PLAQUE_H` tall, its foot on the front
  stack card's foot, its right edge `PLAQUE_GAP` left of the stack and of the casting card's
  place (`castCardH`), and left of the front card's number badge when they meet. When the big
  card being answered with would come down over the plaque, it is lifted above it with its pay
  row (`stepAside.ts` `castingStackBox`, `UNDER`). Windows pointing at the table keep clear of it
  as before (`pointing.ts` `stackKeep`).
- **The pointer** (F-B): `TargetPointer.tsx` `pointerBoxes`, `pointerTop` -- left 0.31 card
  heights (right of the zZz), top under the name bar or the tap mark's foot, whichever is lower;
  at most 160 px tall's worth (`POINTER_CAP_PX`); the share below the attack seal's foot.
  `CardBadges.tsx` `pointerRoof` lowers the left column's roof while it is there.
- **The scale** (F-D): the root cause was that the board is laid out from the window (card height
  a fraction of its height) while windows, plaques, words and buttons are fixed pixels from the
  16 px root and fixed widths (440 px reports, 380 px chat). The fix is one scale on the game
  screen: `uiScale.ts` `uiScaleFor` = height / 1080, never under 1; `GameScreen.tsx` lays the
  screen out 1080 tall and draws it at that `zoom` (`uiScaleStyle`, `data-ui-scale`). Code that
  mixes window pixels with the screen's own divides by `screenZoom` (`unzoomRect`); the game's
  style sheets divide each viewport unit by `--ui-scale`.
- **Below 1080 tall** the scale is 1: windows, plaques, words and buttons keep today's sizes, and
  the board follows its own rule as before (laid out for the window, so it shrinks with it).
- Nothing guessed, nothing new sent; no server, worker or Forge change; no new colour, layer,
  word or sigil.
- AGENTS amended in the same edit: **UI-006** (the game screen grows as one, height / 1080, gate
  F-0212-C) and **UI-013** (the plaque beside the stack's foot; the target pointer inside a table
  card; gate list adds `fixes0212.test.tsx`). UI-008's icon sizes are unchanged: the icons are
  drawn at their standard sizes in the 1080 layout and the whole screen is scaled.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0212-A | At 1920x1080, 2560x1440 and 3840x2160 (laid out as drawn and at the screen's own size), both stack sizes, 1 to 8 stack cards, a table with 3 and 8 lands: the plaque's foot is the front card's foot, it is `PLAQUE_H` tall, left of the stack, on the table, never under the rail, and meets none of your permanents (the bottom-right one named), the stack cards, their badges, or the casting card's place with its pay row; Board draws it at `stackPlaqueBox` | `frontend/src/battlefield/fixes0212.test.tsx` |
| F-0212-B | At every card height the supported screens draw (8 heights, Normal and Compact), with and without a gem and a share: the arrow and share stay within the card's outline, below the name bar, and meet none of the card's marks; the column folds under the pointer; the style sheet draws `pointerBoxes`' numbers; on the board a table card's pointer is inside at `pointerTop`, a stack card's above | the same |
| F-0212-C | `uiScaleFor` is 1 at 1080 and below, 2 at 2160, 4/3 at 1440; 3840x2160 lays out as 1920x1080; the game screen applies `uiScaleStyle` and `data-ui-scale`; `screenZoom` and `unzoomRect`; no viewport unit in `game.css`, `battlefield.css` or `report.css` left undivided | the same |

Updated for the new places (gates amended, said here): `pointing.test.ts` (UI-012: a tall lifted
window may now take step 3 and the dungeon beside Bonesplitter step 4, as the plaque holds table
room left of the stack), `fixes0211.test.tsx` (UI-014: the pointer and share boxes are
`pointerBoxes`, inside the card); the catalog's `target-pointer` and `stack-plaque` entries.

## As built (2026-12-16) -- what was built, not a change to the spec

- **Frontend.** `effects.ts` (`stackPlaqueBox`, `castCardH`, `PLAQUE_GAP`), `stepAside.ts`,
  `pointing.ts`, `Board.tsx`, `TargetPointer.tsx`, `CardBadges.tsx`, `battlefield.css`;
  `uiScale.ts` (new), `GameScreen.tsx`, `game.css`, `report.css`; window-pixel conversions in
  `AimPointer.tsx`, `PopOut.tsx`, `SigilParts.tsx` (`SigilNote`), `PlayerSigils.tsx`,
  `GameWindow.tsx`, `OpeningHand.tsx`, `flights.tsx`, `GameChat.tsx`.
- **Things that moved besides the three asked.** (1) The big card being answered with is lifted
  above the plaque when it would come down over it. (2) A tall window lifted from the hand or a
  dungeon beside the far stack spot may take a later step of the pointing ladder (UI-012's gate
  amended). (3) On a very full board the plaque, beside the stack, may stand over the other
  player's right-hand cards in the middle band; it never stands over yours (the owner's "catch"
  on Canvas 35 A).
