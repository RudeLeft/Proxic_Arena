# 0193 — The sigils in the owner's tile style

**Status:** **Approved by the owner 2026-12-11 (by prompt, Canvas 20 v2: "Pair 1", "Build it")**,
Phase 12 Decision 65. **Released in 1.99.0.**
**Follows:** specs 0178 (sigils on cards), 0182 (the "+" given corner), 0185 (player sigils), 0186
(the states as sigils), 0187 (the close-up). Supersedes the sigil look of Decision 50; the groups,
meanings, order and hover words stay.
**Canvas:** Canvas 20 v2 (`local/notes/phase-12/canvases/canvas-20-v2-sigil-style.html`, picture
*(2026-12-21, a documentation check: the player sigils this spec left round were answered by spec 0250 (Decision 115): every player mark is a row on the plate in the same cut-corner tile, and `PlayerSigils.tsx` and the tray key are gone. The "+N" fold named under "Unchanged" is a "…" mark since spec 0257 (Decision 124; built after 1.116.0).)*
`canvas-20-v2.png`).

## What the player sees (plain English)

- **Every sigil is a small metal tile.** A cut-corner tile with a silver frame and a dark face,
  the picture raised in ivory in the middle. There is no ring round the picture any more, so the
  picture is bigger.
- **The frame's light says the group**, as the rim did: ice for protection, orange for attack and
  combat, the dark violet of "something you lose" for can't / must, bone for the rest. The
  blocking sigil stays blue (blue means block), tapped grey. Nothing is gold (gold means "you can
  choose") and nothing is the other player's colour.
- **On cards** (23 px at 1920 x 1080) the tile is the simple one: no scratches, the picture 80% of
  the sigil.
- **Drawn large** -- the close-up's "Sigils on this card" (now 40 px, was the bare picture at 28)
  and the note when you point at a sigil -- the full tile: bevel, faint scratches, the rim light,
  the drawn picture about 70% of the face (its 24-unit box 90% of the face, since the shapes fill
  15-20 of their 24 units). At 40 px the canvas's thin rim lines drew under a pixel, so the full
  tile's rim light is 4 units on the frame and 2.4 round the face, with a stronger glow.
  Protection's mana symbol is drawn over the embossed shield, outside the emboss filter, so it
  keeps its own colour (under the filter it read as a dull brown dot).
- **Protection from a colour** is the ivory shield holding that colour's mana symbol, the game's
  own mana picture; two or more colours share the round in upright bands.
- **Hexproof** is a hexagon with a crossed-out aim mark (H1); **ward** a dome barrier with a coin
  (W1). Neither looks like the protection shield.
- **Unchanged:** which sigils a card wears, their order, groups, names and lines, the "+" corner
  on a given ability, the number on ward and "more abilities", the "+N" fold, the sizes (23 px,
  never under 20), the middle strip and haste.

## Calls I made

- **Player sigils (spec 0185) are kept as they are.** They are a separate component
  (`PlayerSigils.tsx`, round plate sigils with their own pictures), not the card sigil, so the
  plate icons and the tray list's key (the only sigil "key" in the game; it lists player sigils)
  are unchanged. Restyling them is a question for the owner.
- **Cheap on cards.** The card tile uses gradients and plain strokes only: its glow is a soft wide
  stroke and its picture is raised by a dark copy under it, not by a blur. The canvas's blur glow
  and emboss filter are used only on the full tile (the close-up and the note, a handful at a
  time). Nothing animates.
- **The gradients are written once per document** (`ensureSigilDefs`, a sizeless svg at the end of
  the page), as the colour list is; a tile drawn without them falls back to flat list colours.
- **Prevent damage** keeps its count, now dark on the ivory shield; a prepared spell's picture fills
  the tile's face, cut to its shape. The phased sigil's ice glow and the paired sigil's white glow
  are now the tile's own glow, widened, not a square shadow.
- **The rim light a little bolder on cards.** At 23 px the canvas's 3-unit rim light and its
  blurred glow read as a hairline, and the groups looked alike in the real game's screenshot; the
  card tile draws the rim light at 5 units (about 1 px) with a wider soft glow (9 units, 45%), no
  blur. The full tile keeps the canvas's widths.
- The lose group is drawn with the lose token (`--c-lose`), never a literal, so spec 0192's violet
  reaches it.

## How it is built

- `frontend/src/battlefield/sigilEmblems.tsx` (new): the canvas's emblems, lifted from its `G`
  table (hexproof = H1, ward = W1), as ink classes (`s f d k kf kd kx`).
- `frontend/src/battlefield/SigilTile.tsx` (new): `SigilTile` ("card" and "full", the canvas's
  `simple` and `full`), `oct`, `EMBLEM` (80% / 70%), `sigilDefsMarkup` and `ensureSigilDefs`.
- `frontend/src/battlefield/sigils.tsx`: the old outline pictures removed; `sigilBody`,
  `SigilPicture` (the bare emblem, the riser's) and protection with the mana pictures.
- `SigilParts.tsx` (`Sigil` draws the card tile, `SigilNote` the full tile), `CloseUpSections.tsx`
  (the full tile at 40 px with its rim class), `CardBadges.tsx` (prevent damage's tile).
- `battlefield.css` (`.bf-tile*`, `.bf-gl` inks; the square's background, border and shadow
  removed), `game.css` (`.gs-cu-sigil-pic` 40 px), `colours.ts` (the tile's list colours).

## Checks

- `fixes0193.test.tsx` F-0193-A..G: every sigil a card tile with its group's rim token; no gold or
  theirs in the tile's rules or colours; hexproof H1 and ward W1, neither the shield; the emblem
  80% on a card (at least 75%), the drawn hexagon, shield and dome 65-80% of the face in full; no
  ring; the full rim light at least 1.2 px at 40 px, the face's rim lit by the group, the glow
  strong; protection's mana symbol outside the emboss; the note and the close-up draw
  the full tile, 40 px, protection holding the red mana. Mutation checks, each caught: the rim
  light gold, the lose rim theirs, the ice rim bone, gold in the metal, hexproof back to the
  shield, ward without its coin, the card emblem at 72%, a ring put back, the note drawing the card
  tile, the close-up at 28 px, the close-up without its rim class; then the full emblem back at
  its first 45%, the full emblem too big, the full rim back to 1.7, a faint inner rim, a faint
  glow, the mana symbol under the emboss.
- Updated for the new markup: `fixes0076` (the ring's two rounds in the emblem), `fixes0085`
  (protection's red mana picture), `fixes0178` (the emblem's ink class).
- `e2e/match-sigil-tiles.spec.ts` (a real game, 1920 x 1080): every sigil on the table a tile, its
  rim light's computed colour its group's token and never gold or theirs, the emblem at least 75%
  of the sigil measured on screen, the gradients in use, no ring; the note and the close-up at
  40 px full tiles; in the close-up (Guardian: ice; Raider: orange) each tile's rim light is its
  group's token and at least 1.2 px, its drawn emblem 62-85% of the face (measured 71-83%), the
  mana symbol unfiltered; a lose sigil drawn large (the Sentinel's "can't block" note) has the
  violet rim; the tray key unchanged. The close-up lists keyword sigils only (a card's states
  are its own lines there), so the violet group is checked on the note. Pictures in `local/notes/phase-12/shots/0193/`.
- Speed, `/dev/bench` scenes on stack B at 1920 x 1080 (`e2e/bench-scenes.spec.ts` F-0090-A, three
  plays each): "flyers" (20 flying sigils on the table) and "army" (a Compact table, 6 sigils
  shown), before (main) and after. Frames p50 / p95 16.7 / 16.8 ms both, no long tasks, budgets
  met; main-thread work per second flyers 40-104 before, 41-73 after (1x), 155-292 before, 152-163
  after (4x CPU); army 41-85 before, 51-68 after (1x), 173-236 before, 159-181 after (4x). No
  regression.
- The e2e specs the markup touches, on stack B: `match-sigils`, `match-closeup`, `match-states`,
  `match-given`, `battlefield`.
