# 0168 — One size standard for player pictures and deck icons

**Status:** **Approved by the owner 2026-12-07 (by prompt)**, Q1 "80", Q2 A, Q3 A, Q4 A, Q5 A, on the
canvas `local/canvases/icon-size-standard.html` (real screenshots of stack B at 1920x1080, before
and after for every place, and the five questions). Amendment 1 2026-12-07 (owner, by prompt): the
stack's "cast by" face S 40, and every edge outside the picture. Not part of a phase.
**Built:** 2026-12-07, on branch `p0168` (from main 231d8033, 1.90.0); not pushed, not released. *(2026-12-07, a documentation check: released in 1.91.0; tag v1.91.0, 21d045c0.)*
**Follows:** spec 0020 (`0020-picture-sizes-and-admin-health.md`: the lobby's two sizes, F-0020-A),
spec 0011 (the Hall's rank rings), spec 0158 (the chat's 28 px faces), spec 0140 item 7 (Account's
picture inside its ring).
**Rule:** AGENTS.md UI-008.

## What the player sees

Pat is second on the Hall of Champions. Until now, wherever Pat's face appeared with the silver ring
it was smaller than everybody else's: 34 px among the 40s in the Players list, 24 among the 28s in
the chat, and the Belt holder's face was 48 inside a 56 ring. Now Pat's face is exactly as big as
everyone's, and the silver ring sits around it. The rest of the Arena follows one rule too: a chat
face is always 28, a face in any list 40, a featured face 56, a picker 80, the profile picture and
the open deck's icon 120.

## Owner decisions (2026-12-07, by prompt)

"Every player picture and deck icon uses one of five sizes, measured as the picture itself (rings,
borders and rank badges go outside it)" (owner, by prompt):

| Size | Where |
| --- | --- |
| **XS 28** | chat faces, report-window rows |
| **S 40** | the stack's "cast by" face (Amendment 1); every list (Players list, room cards, games in progress, Voice Chat, Hall podium, leaderboard, records, rival and badges, Admin, share chips, Account's Discord face); the Hall leaderboard's favourite-deck icon; the room's deck select |
| **M 56** | featured faces: belt holders (Lobby and Hall), Your Room seats, battlefield seat plates, the pause, away and report-acting windows; Deck Depot's list-row deck icons (52 -> 56) |
| **L 80** | the Account avatar picker (64 -> 80) and Deck Depot's deck icon picker (82.4 stretched -> 80) |
| **XL 120** | the Account profile picture (the picture itself 120); the open deck's header icon (already 120) |

- **Q1, L = 80** (owner, by prompt): "80" (recommended; 72 cost the same row of faces as 80).
- **Q2 = A** (owner, by prompt): the Hall's rank rings (gold, silver, bronze, last) go OUTSIDE the
  face, so a ranked face is the same size as an unranked one. Rows and names do not move; the ring
  may reach 2-4 px past the face's box.
- **Q3 = A** (owner, by prompt): the battlefield seat plate's face is exactly 56 (it was 57.6).
- **Q4 = A** (owner, by prompt): the Account profile picture itself is 120, 126 with its border
  (it was a 120 box holding a 114 picture).
- **Q5 = A** (owner, by prompt): the game screen's faces (seat plates, the stack's "cast by", S 40
  since Amendment 1) are the standard size at 1920x1080 and keep growing with the table on taller screens (the game screen
  scales with the screen's height, x1.6 at 1440). Windows on the game screen (pause, away, report)
  are not scaled: 56, and 28 for report rows.
- **Standard rules** (owner, by prompt): "Lets get some standard rules in place for this so if the
  images pop up anywhere else due to a new build the standards are respected." Hence AGENTS UI-008
  and its gate.

**Decided here (not by the owner).**

- **One place for the numbers.** `frontend/src/pictureSizes.ts` names them (`PICTURE_XS` ...
  `PICTURE_XL`, `PictureSize`), re-exported from `lobbyView.ts`, whose old names stay
  (`CHAT_FACE` = XS, `ICON` = S, `SEAT_AVATAR` = M). `styles.css` has the same five as
  `--pa-picture-xs` ... `--pa-picture-xl`, for the stylesheets.
- **Types hold the calls.** `Avatar`'s `size` is `PictureSize | RailSize` and `DeckIcon`'s is
  `PictureSize`, both required (Avatar's default was 32, DeckIcon's 40): a number that is not one of
  the five does not type-check. `whoOf(seat, size)` in the game's windows takes a `PictureSize`.
- **The game column's units.** The right-hand column is drawn 900 px high and scaled by
  `--rail-scale` (height / 900, 1.2 at 1080). `inRail(PICTURE_M)` is 56 / 1.2 = 46.67 of its units,
  so the seat plate's face reads 56 at 1080 and grows with the column. The stack's "cast by" face is
  in the stack's tag, drawn at 1.5 times its own size whatever the card's scale; it is
  `--pa-picture-s` (Amendment 1) times `--bf-table-scale` (the table's height / 1080, set on the cards' layer) over
  1.5. The stack's number badge beside it keeps its size (it is not a picture).
- **The ring outside.** The rank wrap keeps the picture's own size and no padding; the ring is its
  `::before`, `--pa-ring` (8% of the size, at least 2: 2 px at 28, 3 at 40, 4 at 56) outside the face,
  behind it (`isolation: isolate`). The medal and the presence badge stay where they were on the face's
  box.
- **The stack face's 2 px dark edge** is outside its 40 since Amendment 1: a ring drawn as a
  shadow (`0 0 0 calc(2px * table scale / 1.5)`), which takes no room. A border there would snap to a
  whole CSS pixel inside the tag's 1.5 times scale and show 1.5 px, not 2.
- **Not covered: the empty-seat circle** (`.pa-room-seat-empty`, a dashed 40 px circle in a room's
  open seat). It is a stand-in, not a picture: its size is `--pa-picture-s`, and its 1 px dashed edge
  stays inside it (Amendment 1's edge rule leaves it alone, as asked).

## Scope

In: `frontend/src` -- `pictureSizes.ts` (new), `lobbyView.ts`, `avatars.tsx`, `deckIcons.tsx`,
`DeckIconPicker.tsx`, `DecksPage.tsx`, `AccountPage.tsx`, `battlefield/GameScreen.tsx`,
`battlefield/Board.tsx`, `battlefield/QuestionWindows.tsx`, `battlefield/RevealTray.tsx`,
`styles.css`, `shell/app.css`, `battlefield/battlefield.css`; the gate `avatarSizes.test.ts`.
Out: the server; pictures that are not players' faces or deck icons (card art, mana symbols, the
Hall's trophies and badges, dice).

## Rules and boundaries

UI-008 (new). UI-006: measured at 1920x1080 and 2560x1440. No text size changes (typeScale.test.ts
untouched); sizes are px, so CI Linux's wider fallback font does not change them.

## Acceptance tests

- **F-0168-A** (unit, the gate of UI-008, `frontend/src/avatarSizes.test.ts`): reads every `.ts`,
  `.tsx` and `.css` file under `frontend/src` (tests left out) and fails when an `<Avatar>` or
  `<DeckIcon>` is sized by anything but a standard name (or `inRail(...)` of one, or a value typed
  `PictureSize`), when a `whoOf(seat, size)` call or `size: number` near an avatar is not a standard
  size, when another face or deck-icon `<img>` has width/height numbers or a class not sized by
  `--pa-picture-*`, or when a stylesheet rule whose last selector is a picture (avatar, deck icon,
  stack "cast by", face, seat stand-in) sizes it with anything but `--pa-picture-*`, 100% or auto,
  or (Amendment 1) has an edge inside its size: `box-sizing: border-box` with a border or padding, or
  (every box being border-box here) a border or padding beside a width or height that does not add
  the edge (`calc(var(--pa-picture-xl) + 6px)`); content-box, a shadow ring, or no size of its own
  pass; the empty-seat circle and a die's face are not pictures. It
  also pins the five numbers in TypeScript and CSS, the lobby's three names, `inRail` at 1080, and the
  `size` types of `Avatar` and `DeckIcon`.
- **F-0168-B** (unit `champions.test.tsx`, "keeps its size N"; browser `e2e/pages0140.spec.ts`
  F-0140-F): a ranked Avatar at 28, 40 and 56 is that size with no padding and its ring 2, 3 and 4 px
  outside it; the Account picture is 120 x 120 and fills its ring's inside.
- **F-0168-C** (real app, stack B, by hand with Playwright; numbers below): every face and deck icon
  on the Lobby, the Hall, Deck Depot, Account and a real game is 28 / 40 / 56 / 80 / 120 at
  1920x1080, the game's faces x4/3 at 2560x1440; ranked and unranked rows' names at the same place.

## As built (2026-12-07, branch p0168) -- what was built, not a change to the spec

"RUN" = run here on this tree; "SOURCE" = read from the code (EVID-001). Screenshots in the
session's scratchpad `p0168-shots/` (not committed).

**Measured (RUN, stack B rebuilt from this branch, Chromium, 1920x1080 unless said).**
`getBoundingClientRect` of the picture itself:

| Place | Before (canvas, 1.90.0) | After |
| --- | --- | --- |
| Lobby Players list, unranked / ranked (RudeLeft 1st, Pat 2nd) | 40 / 34 | 40 / 40 (ring 46 outside) |
| Lobby chat faces (ranked) | 24 | 28 (ring 32) |
| Lobby belt holder | 48 in a 56 ring | 56 (ring 64) |
| Hall Belt panel | 56 | 56 |
| Hall podium (ranked) | 34 | 40 (ring 46) |
| Hall leaderboard face / favourite-deck icon | 40 / 40 | 40 / 40 |
| Deck Depot list-row icon | 52 | 56 (row 78 -> 82 px) |
| Deck Depot open deck header | 120 | 120 |
| Deck Depot icon picker | 82.4 (stretched) | 80 |
| Account profile picture | 114 (in a 120 box) | 120 (126 with the border) |
| Account avatar picker | 64, 7 a row | 80, 6 a row |
| Seat plates, 1920x1080 (real game) | 57.6 | 55.99 |
| Seat plates, 2560x1440 (real game) | 76.8 | 74.65 (56 x 4/3) |
| Pause window face (real game, the guest's tab closed) | 48 | 56 |
| Stack "cast by", `/dev/board?script=combat&change=9`, 1920x1080 | 30.7 box: a 24.7 picture inside a 3 px edge | 39.98 picture, 1.97 edge outside, 43.93 in all (Amendment 1) |
| Stack "cast by", same, 2560x1440 | 40.9 (the old rule: 0.15 x 1.5 x the 181.95 px card) | 53.32 picture (40 x 4/3), 2.63 edge, 58.59 in all |

The away window uses the pause window's face (SOURCE: both `size={PICTURE_M}` in GameScreen, the
same `.gs-away-face`); the report window's acting player (44 -> 56) and gathered rows (32 -> 28) are
SOURCE only (`actingAs`, `whoOf(..., PICTURE_XS)`), no report was raised in the real game. Room
cards, Your Room seats, games in progress, Voice Chat, share chips, Admin and Account's Discord face
were already S / M in the code and change only where a ranked face's ring moved outside.

**Nothing moved (RUN).** In the Lobby's Players list every row's name starts 60 px from its row,
ranked or not, every face's box is 40 and every row 60.03 px tall. The seat plates' names are at the
same x on both plates. The Account page is 1,905 x 1,080 at 1920x1080 (fits), with the 126 px ring in
its 126 px column.

**The gate bites (TEST-004, RUN).** A new file `src/P0168Probe.tsx` with `<Avatar avatar={null}
size={44} />` failed F-0168-A ("P0168Probe.tsx: <Avatar avatar={null} size={44} />"); a new sheet
`src/p0168probe.css` with `.pa-new-avatar { width: 44px; }` failed it; a new `<img
className="pa-new" src={c.caster} width={44} />` failed it twice (numbers, and a class not sized by
`--pa-picture-*`); each passed again once removed. Amendment 1's edge rule: a new sheet with
`.pa-new-avatar { box-sizing: border-box; border: 2px solid #000; }` failed it (".pa-new-avatar:
box-sizing: border-box with an edge inside"), and one with `width: var(--pa-picture-m); border: 3px
solid #000;` failed it (".pa-new-avatar: width var(--pa-picture-m) holds its own edge"); both passed
once removed. The first version of this build's stack face (`border-box` with a 2 px border) is the
first case. On its first run the gate also found two places
the old list missed: the chat face's 28 px column (`.pa-chat-face`) and a report row's `whoOf(...,
32)` in `RevealTray.tsx`, both now standard.

**Tests (RUN).** Frontend vitest: 185 files, 2,435 tests passed (2,441 after Amendment 1); `tsc -b`, `eslint .` and
prettier clean. Browser specs on stack B (Edge): `account`, `page-frame`, `pages0140`,
`belt-records` 21 passed (with the warm-up); `lobby`, `decks` 31 passed, 2 skipped; `pages0140`
again with F-0168-B's 120 x 120 check, passed. `scripts/check-doc-refs.py` and
`scripts/check-wording.py --source` clean. After Amendment 1, on stack B rebuilt: `lobby`,
`account`, `page-frame`, `pages0140` 39 passed (with the warm-up).

**The stack face, Amendment 1 (RUN).** On `/dev/board?script=combat&change=9` (three on the stack):
the face is 6 px from its number badge's left (4 px from its edge's outside), the badge 12 px from
the card; it covers nothing (not the card, its name, the number badge, the next face or the arrow)
and nothing is cut off; the faces are 82 px apart at 1080, so 38 px stand between them. Options XS
28, S 40 and M 56 with the edge outside were shown to the owner first (screenshots
`stack-opt-*.png`; M 56 was twice the badge's height).

### Not done, or open

- Firefox and WebKit not run (CI's other-engines job covers none of these places).
- The report window's two sizes were not seen in a real game (SOURCE only, above).
- A taller stack than the dev board's three draws its faces closer; not measured.

## Amendments

**Amendment 1 (2026-12-07, owner, by prompt), after seeing the built stack face.** The stack's
"cast by" face was too small, the size of a chat face: it is **S 40** (owner, by prompt, from the
three options XS 28, S 40 and M 56 drawn on the real board). And "the edge should always be on the
outside" (owner, by prompt): every edge, border or ring of a player picture or deck icon is outside
its standard size, everywhere; UI-008 and its gate say so. The only picture that had its edge
inside was the stack face (a 2 px border inside its 28, so about 22 of picture); it is now a 40
picture with its 2 px edge outside.
