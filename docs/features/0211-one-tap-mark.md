# 0211 — One tap mark, top-left, never over another mark

**Status:** **Approved by the owner 2026-12-15 (by prompt, Canvas 34 option A: "Option A works but
let's make sure it doesn't cover other sigils or icons"; Phase 12 Decision 85).** **Built (on
main), not released.** *(2026-12-17, a documentation check: released in 1.104.0.)*
**Follows:** the owner's tap-mark question, researched in
`local/notes/phase-12/gate-9/tap-mark-research.md` and asked on Canvas 34
(`local/notes/phase-12/canvases/canvas-34-tap-mark/`); spec 0178 (the tapped state sigil in the
middle strip, Decision 51 D8a, Standard 6 item 8), spec 0193 (its grey rim, Decision 65), spec
0070 Amendment 1 and spec 0183 (the gold TAP pay sign, Decision 54), spec 0175 (the gold gem,
Decision 36), specs 0210 and 0210b (no gem on mana and Convoke payments, Decision 84).

## Why

A land paying mana showed two tap signs at once: the grey tapped sigil in the middle of the card
and the gold TAP badge on its top-right corner. A tapped creature that was also targeted showed a
third mark, the numbered gem. The owner chose one tap sign, always in the same place.

## What the player sees

RudeLeft casts Hill Giant and clicks three Mountains and a Forest. Each land tips over as before
and wears **one grey tap sign on its top-left corner**, half over the felt. Nothing sits in the
middle of the land and no gold badge stands on its top-right corner. While the payment is asked,
the gold edge round each land says it is in the payment; **clicking the land, or its tap sign,
takes it back**, as before (spec 0183). Once paid, the three Mountains pile with their "×3" just
under the tap sign.

The same grey sign is on every tapped card, however it was tapped: an attacking Grizzly Bears
(the orange sword alone in its middle strip now), a creature tapped by Frost Breath, a Prodigal
Sorcerer that used its ability, a creature tapped for Convoke, and a creature picked to pay a
"tap an untapped creature you control" cost (it leans as before and wears the sign while it is
picked).

When a tapped card is also picked (Frost Breath aimed at two tapped attackers), the numbered gem
keeps the corner and the tap sign stands **just to the gem's right**. The card's name starts after
the tap sign, so the sign never covers the name; nothing else on the card moves.

The numbered gem stays only where order or count matters: targets, sacrifice, discard and "tap an
untapped creature" cost picks, attackers and blockers being chosen, ordering and damage.

## Scope

In: every tapped permanent on the table, both players' screens, every card size from 1920x1080
Compact to 3840x2160 Normal; a card picked to tap and leaning (not tapped yet) on the payer's
screen. The gold TAP sign on a table card is removed; the other pay signs (sacrifice flame,
exile, to hand, discard, reveal, untap) are unchanged.

Out: the hand (a card in a hand is never tapped); the windows and trays that draw a pay sign of
their own (`PaySign` tone `tap` is still drawn there, unchanged); the close-up's sigil list
(it still lists "Tapped" with the other state sigils, spec 0187).

## Rules and boundaries

- **Where the fact lives.** Tapped is the game's `tapped` flag on the card, as before; a pick
  that leans is the pay mark's `lean` (spec 0070 item 2). Nothing guessed (UI-001), nothing new
  sent (HID-001), no server, worker or Forge change.
- **One sigil, moved.** The tap sign is spec 0178's `tapped` sigil with its grey rim (Decision
  65): same picture, same 20 px floor, same note when pointed at. No new look, colour, layer or
  word.
- **Never over another mark.** The sign sits at the card's top-left, at least 20 px, rising at
  most 0.068 card heights above the card (clear of the target pointer, of the card above in a
  crowded row, and, tilted 5°, of that card's bottom bar). With a gem there, it starts 0.02 card
  heights right of the gem. The name bar is padded so the name starts after the sign. On a card
  under about 100 px the 20 px sign reaches down to the left column's top, so the column's roof
  is lowered on a tapped card and folds one sigil sooner into "+N" (the column already folds).
  *(2026-12-21, a documentation check: since spec 0257 (Decision 124) the fold is a "…" mark with
  no count, its note "Also on this card" naming each folded sigil: `CardBadges.tsx`.)*
- AGENTS UI-014 amended in the same edit: the middle strip is attacking and blocking only; tapped
  is the one tap mark on the top-left corner; its gate lists `fixes0211.test.tsx` and
  `check-sigils.mjs`'s `checkTapMark`.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0211-A | The style sheets say what `tapPlace` says: the tap mark, the name padding, and every mark it is measured against (gem, pile, zZz, haste, pay sign, seal, target pointer and its share) | `frontend/src/battlefield/fixes0211.test.tsx` |
| F-0211-B | Box by box, the tap mark never meets another mark: 12 combinations (alone; land with mana symbol and "×N"; land with column; gem with target pointer; gem, pointer and damage share; strip and column; strip, haste and column; zZz and column; pile and column; gem with sacrifice sign; gem, strip and "✓ N" seal; everything) at 8 card heights (1920x947, 1920x1080, 2560x1440, 3840x2160, Normal and Compact); at least 20 px; right of the gem; the name after it; tilted 5° clear of the card above's bottom bar; the column's roof on a small tapped card | the same |
| F-0211-C | On the board: every tapped card wears `.bf-tap` with `tapPlace`'s place, nothing tapped in the middle strip, the gem moves it right; paying: gold edge, no TAP sign, the sacrifice sign kept, a click on the tap mark takes the card back; a leaning pick wears it, a sacrifice pick does not; the hand wears none | the same |
| F-0211-D | The tap mark is the grey `tapped` sigil, never gold, at least 20 px, with its note when pointed at | the same |
| F-0211-T | On the real game screen while paying: the land's gold edge and tap mark, no pay sign; clicking the card or its tap mark answers the take-back | `frontend/src/battlefield/fixes0183screen.test.tsx` |
| Gate | `checkTapMark`: the middle strip filters tapped out, the table draws `<TapMark`, no TAP `PaySign` on the table, the `.bf-tap` rule places by `--tap-left` / `--tap-top` (self-tested) | `ci/check-sigils.mjs` |

Updated for the new place: `Board.test.tsx`, `fixes0070.test.tsx`, `fixes0076.test.tsx`,
`fixes0178.test.tsx`, `wording0113b.test.tsx`; the catalog's `sigil-state-strip`,
`sigil-tap-mark`, `sigil-tap-mark-gem`, `marks-pay-signs` and `marks-pay-on-card` entries and the
compliance matrix.

## As built (2026-12-15) -- what was built, not a change to the spec

- **Frontend.** `SigilParts.tsx`: `tapPlace` (left 0.03h, or after the gem at
  -0.12 + 0.34 + 0.02 = 0.24h; top `max(0.132 - s, -0.068)` for a sigil `s` card heights tall)
  and `TapMark` (the sigil in `.bf-tap`, beside the card as the gem is, its click and right-click
  the card's). `marks.tsx` `middleSigils` (attacking, blocking). `Board.tsx`: the strip from
  `middleSigils`, the tap mark on a tapped or leaning card, `--tap-clear` for the name, no TAP
  `PaySign`. `CardBadges.tsx` `tapRoof`. `battlefield.css` `.bf-tap` and the name padding.
- **Things that moved besides the tap mark.** (1) The name on a tapped card starts after the
  sign (0.22h, or 0.43h beside a gem), because the sign sits in the name bar's band. (2) The left
  column's roof on a tapped card under about 100 px tall (1920x947 Compact, 89.7 px), because a
  20 px sign reaches to 2 px under the name bar there; at 91 px three sigils fold to "+2" when
  tapped. (3) The gold TAP sign is gone from table cards.
- **Bite (TEST-004).** Each fault planted in turn, the tests run: the tapped sigil back in the
  strip (4 failed); the TAP sign back (4); the gem ignored (9); no name padding (1); the sign
  rising 0.09 (3); its click not forwarded (2); `tapRoof` unused (1); `TapMark` not drawn (9);
  a leaning pick left without it (1).
  `check-sigils.mjs --self-test` plants six faults of its own. Restored, all pass.
- **Real clicks (stack E, 8084, rebuilt from this branch).** A scratch spec (kept out of the
  repository) played three scenes by real clicks at 1920x1080 and 2560x1440, both seats shot at
  each moment, and measured every tap mark's box on the page against every other mark on its
  card (gem, pay sign, seal, target pointer and share, name, pile, zZz, haste, middle strip,
  left column, mana symbol) and the marks of the cards round it: **168 tap marks measured, no
  overlap**, none in a middle strip, no TAP sign. (1) Hill Giant paid with three Mountains and a
  Forest clicked one by one, the first taken back by a real click on its tap mark. (2)
  Battlegrowth on Grizzly Bears, an attack with Bears, Savannah Lions and Serra Angel, then
  Frost Breath aimed at the two tapped attackers (gems 1 and 2 with the tap mark to their right,
  the pointer above, the +1/+1 counter in the column) and paid with lands. (3) Venerated Loxodon
  convoked with Benalish Hero and Thraben Inspector (leaning, each wearing the tap mark) and paid
  with three Plains ("×3" under the mark). Shots read, in `local/notes/phase-12/shots/0211/`
  (each with `.tapN.png` crops and a `--measures.json` per scene):
  `1920x1080-combat--target-2-of-2--seat1.png` and `2560x1440-...` (gems beside tap marks),
  `1920x1080-convoke--convoke-2--seat1.png` (leaning picks), `1920x1080-lands--pay-4-paid--seat2.png`
  and `2560x1440-lands--pay-1-tapped--seat1.png` (lands with mana symbol and "×N"),
  `2560x1440-combat--combat-after--seat2.png` (attackers with counters and the doesn't-untap
  sigil, a crowded land row).
