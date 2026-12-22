# 0216 — Four small looks: no see-through cards, a violet library warning, combat colours, the seen eye on its tile

**Status:** **Approved by the owner 2026-12-17 (by prompt, Canvas 38, all four as recommended;
Phase 12 Decision 91).** **Built (on main), not released.** *(2026-12-17, a documentation check: released in 1.106.0.)*
**Follows:** the Gate 9 close's four small look questions, researched in
`local/notes/phase-12/gate-9/look-questions-research.md` and asked on Canvas 38
(`local/notes/phase-12/canvases/canvas-38-looks/`); spec 0209 (the six fades its
`ci/check-stack-fades.mjs` found and listed as PENDING, Decision 80), spec 0045 (the library
warning), spec 0034 (the red combat button), spec 0070 Amendment 1 (the seen eye), Standard 2
(Decisions 24-27, 64: one colour, one meaning), Standard 5 (Decisions 45-48: one card, one
journey) and Standard 6 (Decisions 49-52, 65: the sigil tile).

## Why

Four things on the game screen still spoke the old language after Standards 2, 5 and 6:

1. Six times a casting or stack card went see-through: a stack card faded in, a hidden stack
   card eased its opacity, the big casting card faded in where it waited or rose out of the hand
   at 60%, and a spell that resolved before it was shown faded away where it stood (spec 0209's
   PENDING list).
2. A nearly empty library glowed gold, and gold means "you can click this" (Decision 26); the
   library tile can't be clicked.
3. The attack and block button and its coin were red, and red now means the other player's
   (Decision 64).
4. The "seen" eye on a hand card was a round sign with a white ring, while every other card mark
   is a cut-corner tile with no ring (Decision 65).

## What the player sees

**No card goes see-through (Q1).** Pat reconnects while Alice's Lightning Bolt is on the stack:
the Bolt slides in from the right, solid (F1). Alice casts Shock: the stack card under the flying
Shock switches on at once, never easing (F2). Alice flashbacks Think Twice from her graveyard: the
card rises out of her Graveyard tile, solid the whole way (F3); a card cast from her hand rises
out of the hand solid too, no longer starting at 60% (F4). Alice casts Giant Growth and nobody
can answer, so it resolves before her screen ever showed it on the stack: the big card glides,
solid, onto her Graveyard tile and shrinks there, as every finished spell does (F5); on Pat's
screen Alice's card turns face up and glides, solid, onto her Graveyard tile at the top of the
table (F6). A card that went to exile instead glides to the Exile tile; a card the board puts on
neither tile is gone at once, never faded.

**A nearly empty library is light violet (Q2).** With 3 or fewer cards left, the Library tile
wears a thin light violet edge and a light violet number; empty, it is today's full violet with
its words. No gold. The Graveyard and Exile tiles still glow gold when a card can be played from
them (that gold means "you can click this", and is right).

**Combat is orange and blue (Q3).** Choosing attackers, the act button has an orange edge and an
orange coin with the dark sword ("Attack with two"); choosing blockers, a blue edge and a blue
coin with the light shield ("Block with one"). No red.

**The seen eye is a mark tile (Q4).** A card in your hand that Pat has seen wears the eye on the
cut-corner mark tile with a bone rim and no ring, on its top-left corner, at least 20 px; the
card's top bar (its cost and name) starts after it. A card of Pat's revealed to you wears it on
its bottom-left (the top of their hand is off the screen), its bottom bar starting after it. The
reading card above the fan wears it the same way. When a card in your hand is picked (a discard
with its numbered gem at the top middle), the eye stays left of the gem.

## Scope

In: the casting card and the stack's cards on both seats; the Library tile on both plates; the
combat act button and its coin; the seen eye on your hand, their revealed hand cards and the
reading cards. Out: the pay signs on cards and in windows (round, coloured, as before, the
reveal cost's eye included); the "Attack with everything" button (gold, as every "click to go
on" choice); the countered card's ash, the embers, the cost line and the turning flash (parts
round the card, spec 0209's named exceptions); the other player's cancelled back gliding into a
pile (spec 0072, not one of the six); the see-through over a card you can choose (spec 0068,
UI-013's named exception).

## Rules and boundaries

- **Presentation only.** No choice, timing, cost, target, zone, reversal or hidden-information
  outcome changes; nothing new sent (HID-001); no server, worker or Forge change. Where a gone
  spell's card went is read from the board the server already sends (`graveyard`, `exile`,
  `moves`), never guessed (UI-001, ARCH-003); with neither, the card is gone at once.
- **Motion (Phase 10, P10-R1; UI-013).** Every replacement moves the card at full strength, with
  transform only, on the existing flights (`CastingCard`'s rise and journey, `CastingFlight`, the
  stack slot's `bf-stack-in`); no timing is longer than before, and none delays priority, the
  countdown or the stack rests.
- **Colours (UI-010).** Only list names: `lose` / `loseText` (violet, something you lose),
  `attack` / `attackInk` with `orange42`, `block` / `blockInk` with `blue43`; no new colour, no
  meaning moved.
- **Sigils (UI-014).** The seen eye is a new state sigil, `seen`, with a bone rim (owner's
  approval: Decision 91 Q4 A on Canvas 38), drawn by the one tile (`SigilTile`), its emblem the
  eye with no ring; it stands on hand and reading cards only (never in the left column), and never
  over another mark: a hand card is never tapped and never wears the target pointer; the pay signs
  take that corner only instead of it; its right edge stays short of the hand's pick gem.
- AGENTS UI-013 and UI-014 amended in the same edit; the gates: `check-stack-fades.mjs`'s PENDING
  list empty and its self-test planting each of the six as it was; `check-sigils.mjs`'s
  `checkSeenMark` and the `seen` sigil's bone rim.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0216-A | Q1: `bf-stack-in` and `gs-cast-in` move and never fade; the stack slot transitions transform only; the rise from a hand or a tile is solid; a gone spell glides solid to its owner's graveyard tile (yours and, turned over, theirs), and with no tile is gone at once; `castGoneTile` reads the graveyard, the exile and the moves, and a cancelled cast goes to neither; the gate's PENDING list is empty | `frontend/src/battlefield/fixes0216.test.tsx` |
| F-0216-B | Q2: 3 or fewer is the light violet edge and number, empty the full violet, no gold; the playable gold on graveyard and exile stays | the same |
| F-0216-C | Q3: attackers orange with the dark sword, blockers blue with the light shield, no combat rule reads red or theirs | the same |
| F-0216-D | Q4: the `seen` sigil's bone rim, the ringless `.bf-seen` rule, at least 20 px and clear of the hand's gem at every supported card height, top-left in your hand and bottom-left in theirs with the bar after it, no pay sign, no tap mark, no pointer | the same |
| Catalog | `act-combat` (attack, then blockers), `plate-zones` (3 left, then empty) and `marks-seen-sign` drawn by the real code; `sigil-seen` | the same; `catalog0198.test.tsx`, `catalogGaps.test.tsx` |
| Gates | `check-stack-fades.mjs --self-test` (the six planted as they were, each caught; PENDING empty) and `check-sigils.mjs --self-test` (`checkSeenMark`: the round seen sign back, no `<SeenMark`, `PaySign` taking `seen`, a ring on `.bf-seen`, the eye on another rim) | `ci/` |

Updated for the new looks: `fixes0070.test.tsx` (the eye is the mark tile), `fixes0083screen.test.tsx`
(the pile rise is solid), `fixes0184.test.tsx` (one transition delay, transform only),
`catalog/catalogGaps.test.tsx` (`marks-seen-sign`); the catalog's `marks-seen-sign`,
`plate-zones` and new `act-combat` entries, and the compliance matrix (`plate-zones` and the
player plate now "yes").

## As built (2026-12-16)

- **Q1.** `battlefield.css`: `bf-stack-in` moves only (`translate: 24px 0`), the stack slot
  transitions `transform` only (`Board.tsx` keeps one `RESOLVE_MS` delay); `game.css`:
  `gs-cast-in` rises with `transform`; `CastingCard.tsx`: the rise frames are solid, and
  `CastingCard`'s leave and `CastingFlight` take a `gone` box (`GameScreen.tsx` `castGoneTile`,
  from the board's `graveyard`, `exile` and `moves`) and glide there solid like a landing, or end
  at once with none. `ci/check-stack-fades.mjs`: `PENDING` empty; its self-test plants F1-F6 as
  they were (24 cases).
- **Q2.** `game.css` `.gs-zone-low`: `--c-lose-text` edge and number, `--c-lose-rgb` inner glow;
  `.gs-zone-empty` unchanged; `.gs-zone-playable` gold unchanged.
- **Q3.** `GameScreen.tsx` `combatTone`; `game.css` `.gs-act-combat.gs-act-attack` (`attack`,
  `orange42`, `attackInk`) and `.gs-act-block` (`block`, `blue43`, `blockInk`).
  *(2026-12-21, a documentation check: since spec 0254 item 9 (Decision 121) the act button's coin is
  a dark coin holding the owner's picture, its ring in the button's colour: `game.css`
  `.gs-act.gs-act-attack` and `.gs-act.gs-act-block` now set the edge and `--coin-ring` only, and a
  pass that wears the sword or the shield takes them too (spec 0253). The words are digits since
  spec 0232: "Attack with 2".)*
- **Q4.** `sigils.tsx` `seen` (state, bone rim), `sigilEmblems.tsx` its eye; `SigilParts.tsx`
  `SeenMark` and `seenPlace` (left of the hand's pick gem by `TAP_GAP`, floored at 20 px by
  `sigilH`); `Board.tsx` draws it on your hand (top-left), their hand (bottom-left) and the
  reading card, with `data-seen-mark` and `--seen-clear` pushing the bar after it; `PaySign` lost
  `seen`. `ci/check-sigils.mjs` `checkSeenMark` (50 self-test cases).
- **Catalog.** `act-combat` (new), `plate-zones` ("yes", with "empty"), `marks-seen-sign` (a hand
  of three, the middle one seen), `sigil-seen`; matrix 205 entries, 205 yes.
- **Bite check** (each change put back as it was, tests and gates run, then restored): F1, F2,
  F3 fail `fixes0216` and `check-stack-fades`; F4 fails `fixes0216`, `fixes0083screen` and the
  gate; the gone glide ignored (cast card and flight) and a blind `castGoneTile` fail `fixes0216`;
  the library gold, one combat tone and the red combat colours fail `fixes0216`; the round seen
  sign back on the hand fails `fixes0216`, `fixes0070` and `catalogGaps` (`check-sigils` catches
  the `seen` prop and a missing `<SeenMark`, by its self-test); the eye ignoring the gem fails 13
  `fixes0216` cases; no bar clearance fails `fixes0216`.
- **Shots** (stack D, `/dev/catalog`, 1920x1080, signed in as the e2e account), in
  `local/notes/phase-12/shots/0216/`: `catalog-act-combat.png`, `catalog-plate-zones.png`,
  `catalog-marks-seen-sign.png` (+ `.crop.png`, 4x), `catalog-sigil-seen.png`; motion with every
  animation slowed 20x, five frames each and a strip: `motion-stack-card-*` and
  `motion-stack-casting-card-*` (frame 1 is the page before the entry is drawn). Sampled every
  animation frame while they moved, the drawn opacity (the element's and every ancestor's) never
  fell below 1 (498 and 254 samples).
- **Fix after CI (2026-12-17).** `gs-cast-in` animating transform overrode the casting card's
  rise (a CSS animation made in the same frame wins over a Web Animation on the same property): a
  library cast (Panglacial Wurm) was first drawn 826 px from the Library tile
  (`match-last-jumps.spec.ts`). A card that rises from a place now wears `gs-cast-rise`, which
  turns the CSS animation off; the CSS rise stays only for a card with nothing to rise from
  (`fixes0216.test.tsx`, "F3 fix"). The same run's `match-states.spec.ts` failure was not 0216:
  its fight's creatures were made from the random dealt hand, and two of one name (A1 and A2 both
  Plains) stack once the fight is over, so A2 had no card of its own; they now have names of their
  own.
- **e2e.** No browser spec asserted the old looks (`.gs-act-combat` is used as a locator only;
  no spec read the seen sign, the library gold or the casting card's opacity): none changed.
