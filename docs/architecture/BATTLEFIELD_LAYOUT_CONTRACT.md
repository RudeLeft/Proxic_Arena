# Battlefield Layout Contract

**Status:** ACCEPTED — its open questions were answered by the owner 2026-10-15
(Phase 7 §7.51); resolved values below. Placement within a zone is
centre-out (`BATTLEFIELD_RENDERING.md` §4, owner decision 2026-10-19),
except lands, which grow leftward from a fixed spot beside the hand since
spec 0093 (§7d; they started at the left edge of their line from spec 0040),
and, since spec 0150, the other (noncreature) permanents, which stand
right-aligned at the right end of their line (§7f).
**Supersedes:** `designer-blueprint.json` as a source of coordinates
**Preserves:** every proportion the owner tuned in that file
**Date:** 2026-10-14
**Amended by:** spec 0040 (`docs/features/0040-flexible-lines.md`, owner
2026-10-30). The six fixed rectangles a side (§2) and the overflow ladder
(§3) are replaced: each side is the band its three rows covered, holding
LINES across the whole play width, one kind to a line (creatures nearest
the middle, then everything else, then lands at the player's edge); a
crowded kind takes a spare line; each card shows at least half of itself
before a side shrinks, in steps of 90, 80, 75 and 70%; the sliver (33%)
stays the least ever shown. The card size, the band, the rail and the
mirror are unchanged. Where §2–§3 disagree with spec 0040, the spec wins.
**Amended by** spec 0059 (`docs/features/0059-arrows-sharing-lands.md`,
owner 2026-11-07): before a side shrinks for want of lines, kinds share a
line (§7b); and the land line sits nearer the hand, 4 px above its resting
top at 1920×1080, mirrored (§7c). The card size and the lines from the
middle are unchanged.
**Amended by** spec 0093 (`docs/features/0093-lands-that-stay-put.md`,
owner 2026-11-16): land rows grow left from a fixed spot and keep their
places when a land taps (§7d).
**Amended by** spec 0150 (`docs/features/0150-battlefield-placement-regions.md`,
owner 2026-12-04): the other (noncreature) permanents no longer take a
line of their own under the creatures -- they stand at the land row's right
end, the rest at the middle line's right end; creature rows fill one at a
time; a side's cards are 100% or 75%, nothing between (§7f). Where the
paragraphs above and §7b-§7d disagree with §7f, §7f wins.
**Amended by** spec 0163 (`docs/features/0163-lands-never-move-in-combat.md`,
owner 2026-12-07): with no middle line in combat, the noncreatures keep the
front line's right end and no land moves (§7f).
**Amended by** spec 0164 (`docs/features/0164-stay-home-creatures-step-aside.md`,
owner 2026-12-07): in combat the lands keep the lines they have out of it;
creatures that stay home with no line left stand at the front line's
right end (§7b, §7f).
**Amended by** spec 0256 (`docs/features/0256-battlefield-check.md`, owner
2026-12-21): tapping lands moves only lands, and a pile keeps its place when
one of its cards changes (§7g).
**As built:** the board is `frontend/src/battlefield/board/layout.ts` (React DOM
+ SVG, `BATTLEFIELD_RENDERING.md`). What §3 and §6 say about the Phase 0A
spike -- `layout.mjs`, `BUILD_STATUS.md`, its pinned geometry -- describes
that spike as it was on 2026-10-14, the reasoning for this contract; none
of it is in use.

---

## 1. Why this document exists

The PixiJS spike stores the battlefield as `designer-blueprint.json`: 3,640
lines holding three hand-authored resolutions, twelve zone rectangles each,
and ninety card instances at absolute pixel positions.

That file cannot describe a real game, for one reason that measurement
makes unarguable:

```text
zone                        width   capacity   cards in fixture
BOB — CREATURES / FRONT     1425.0     14            14
BOB — LANDS — REAR           816.0      8             8
BOB — ARTIFACTS — REAR       813.8      8             8
BOB — ARTIFACTS — FRONT      408.8      4             4
BOB — LANDS — FRONT          309.0      3             3
```

**Every zone is filled to exactly its capacity.** There is no headroom
anywhere. A ninth land has nowhere to go. A Commander game with 23 lands
needs 2,332px of a zone that is 816px wide — 2.9× overflow.

The fixture is a photograph of a board that happens to fit. The moment the
engine supplies a real board, the stored coordinates stop being able to
express it.

This document replaces the stored coordinates with the rules that generate
them, so that the same design works at any card count and any viewport.

---

## 2. The owner's tuning is fully preserved

This is not a redesign. The three locked layouts were measured and found to
be **numerically identical once normalized** — every zone, every resolution,
agreeing to four decimal places:

| zone | x | y | w | h |
| --- | --- | --- | --- | --- |
| LANDS — REAR | 0.0000 | 0.0964 | 0.4250 | 0.1333 |
| ARTIFACTS — REAR | 0.4293 | 0.0964 | 0.4238 | 0.1333 |
| LANDS — FRONT | 0.0000 | 0.2302 | 0.1609 | 0.1333 |
| CREATURES — REAR | 0.1883 | 0.2302 | 0.4246 | 0.1333 |
| ARTIFACTS — FRONT | 0.6400 | 0.2302 | 0.2129 | 0.1333 |
| CREATURES — FRONT | 0.0000 | 0.3642 | 0.7422 | 0.1333 |

Those six rectangles are the opponent's half. The player's half is their
**exact mirror** about `y = 0.5` — verified to within 0.01px on all six
pairs, with identical `x` and `w`. So the design is six rectangles and a
mirror rule, not twelve independent ones.

The rest of the design is a handful of constants:

```text
divider                 y = 0.5000
top boundary            y = 0.0907
hand baseline           y = 0.9167
zone height             h = 0.1333   (2/15 of board height)
card aspect             w/h = 0.7143 (5:7 — correct MTG proportion)
card height             = 0.9479 × zone height
card inset / min gap    = 0.00347 × board height  (3.75px @ 1080)
```

Twenty numbers, resolution-independent. Nothing the owner tuned is
discarded by this change.

### Verification

This is not asserted, it is measured. The six fractional rectangles plus
the mirror rule were used to regenerate all **36 zone rectangles** (12
zones × 3 resolutions) and compared against the blueprint:

```text
[RUN] Max error reproducing all 36 zone rects:  0.150 px
      Worst case: 3840x2160  artifacts-front.x
                  predicted 2457.60   actual 2457.75

[RUN] Card geometry regenerated from card-aspect + card-height constants:
      1920x1080   predicted  97.5 x 136.5   actual  97.5 x 136.5
      2560x1440   predicted 130.0 x 182.0   actual 130   x 182
      3840x2160   predicted 195.0 x 273.0   actual 195   x 273
```

A 0.15px worst case is rounding in the owner's export, not a design
difference. The constants are therefore a lossless description of the
locked geometry, and the blueprint's 3,640 lines carry no information
that these twenty numbers do not.

---

## 3. What was missing: the overflow ladder

The blueprint fixes card pitch at a constant (101.25px @ 1080). That is
correct *until a zone is full*, and the fixture never goes past full, so
the behaviour beyond it was never defined.

This contract defines it. When a zone's contents exceed its width, apply
these steps **in order**, stopping as soon as the contents fit:

1. **Spread** — if there is spare width, keep cards at full size and
   distribute the surplus as larger gaps, up to the fixture pitch. Never
   exceed it; a two-land board must not show two enormous cards.
2. **Compress the gap** — reduce the inter-card gap down to the minimum
   (`0.00347` of board height). Card size is untouched.
3. **Overlap** — allow cards to overlap horizontally, keeping a minimum
   exposed sliver of each card's left edge so every card stays
   individually identifiable and clickable. Minimum sliver is an owner
   decision; a fan of lands is the normal case this serves. A card with
   tabs (Aura, Equipment, held cards: spec 0085 4 A) is never overlapped:
   the card after it starts past its tabs, and the line's other gaps
   squeeze further to make that room (added with spec 0150, 2026-12-04).
4. **Scale down** — shrink cards uniformly toward a floor: **75% of the
   reference card size** (owner decision 2026-10-15); below that, pile.
5. **Pile** — group identical, non-distinct permanents into a counted
   stack. The existing `PILE` constants in `layout.mjs`
   (`clearance: 5.5, overhang: 14, hoverVertical: 3`) already describe
   this and should be reused.

Rules 1 and 2 are pure arithmetic. Rules 3–5 are where the design
judgement lives and should be reviewed on screen, at a real board, before
being locked.

`layout.mjs` in the spike already implements most of this ladder —
density gaps, pile clearance budgets, scale-to-fit, and stack-collision
avoidance. **It is currently marked inactive legacy in `BUILD_STATUS.md`
while the fixed-coordinate renderer is active. That should be reversed.**

---

## 4. Zone membership is not yet defined, and must be

*(2026-12-22: this section is the question as asked on 2026-10-14. The
owner answered it on 2026-10-15 (§7): enchantments, planeswalkers and
battles are noncreatures, which stand at the land row's right end (the
rest at the middle line's) since spec 0150 (§7f); a permanent that changes type moves at once;
face-down permanents are laid out per viewer.)*

The blueprint has exactly three zone kinds: `land`, `artifact`, `creature`.

Across all seven phase documents, "planeswalker" appears **0 times** and
"enchantment" appears **0 times**. The Mechanics Lab corpus contains Karn
Liberated. There is currently nowhere to draw him.

Worse, permanent type is not stable in Magic, so a layout keyed on type
needs defined behaviour for all of these:

| situation | example in the Mechanics Lab corpus |
| --- | --- |
| land that is also a creature | Dryad Arbor pattern |
| creature that becomes an artifact / vice versa | Gemrazer, Arcbound Ravager |
| permanent with no visible type | a face-down morph |
| type changed by another permanent | Mind Bend, Blood Moon |
| permanent that is two types at once | any artifact creature |

The old project shipped this exact bug: the client guessed land-ness from
a hardcoded list of basic-land names, so every nonbasic land was laid out
in the wrong row, and it only looked correct because the test deck's lands
were all Mountains.

**Required decisions before implementation:**

- Which zone owns an artifact creature — and is that stable if its type
  changes mid-turn, or does the card physically move rows?
- Where do enchantments, planeswalkers and battles go? (A fourth and fifth
  band, or a shared "other permanents" row?)
- Where does a face-down permanent go, given its type is hidden from the
  opponent and known to its controller? **The two players may need it in
  different rows, which the mirror rule currently forbids.**
- Is `front` / `rear` a player-controlled arrangement, or engine-derived?
  Magic has no such concept, so this is presentation-only and someone must
  own the rule.

Until these are answered, no amount of coordinate tuning will converge,
because the set of things being positioned is not yet defined.

---

## 5. Required properties of the implementation

```text
layout(gameState, viewport) -> positions
```

- **Pure function.** Same state and viewport always produce the same
  positions. No stored coordinates, no hidden accumulated state.
- **No game decisions.** The layout engine must not infer legality, card
  behaviour, or available actions. It positions what it is given. This is
  Phase 6 §6.50 applied to presentation.
- **Resolution-independent.** Driven by the fractional constants in §2, not
  by a lookup of three known screen sizes. Phase 1 §1.19 requires
  1366×768, which the blueprint has no layout for at all. *(Since
  2026-10-30 the supported screens are 1920×1080 and above, AGENTS
  UI-006; smaller is best effort and untested.)*
- **Identity-stable.** A card's on-screen box is keyed by its engine object
  id, so it can be animated between positions rather than disappearing and
  reappearing. This is what makes Phase 6 §6.47 usable visually.
- **Verifiable without a human.** Every property in §3 is machine-checkable:
  no two cards overlap beyond the allowed sliver, nothing escapes its zone,
  nothing collides with the stack dock, mirror symmetry holds. These become
  Playwright assertions, not screenshot opinions.

---

## 6. Why the locked geometry should be unlocked

`BUILD_STATUS.md` states that geometry files are SHA-256 pinned and that
"no geometry changes of any type" are permitted without owner approval.

The same file states:

```text
npm install --offline: FAILED (ENOTCACHED pixi.js); no local live bundle/render.
Production Vite build / PixiJS screenshots / Windows browser checks: NOT VERIFIED.
```

The geometry is therefore locked but has never been observed rendering in
a browser. That is the same failure the old project hit when a layout test
looped over three window sizes while silently rendering only one — caught
by a human screenshot, not by the suite that passed.

**Recommendation:** keep the *proportions* in §2 locked, since those encode
real design judgement and are now expressed in twenty reviewable numbers.
Unlock the generated pixel coordinates, which are an output, not an input.

---

## 7. Open questions for the owner — ANSWERED 2026-10-15 (Phase 7 §7.51)

Sliver 33% of card width; floor 75% (as built: 70% until spec 0150, 75% since -- `SIZE_STEPS` in `layout.ts`, §7f); one noncreature row for
enchantments, planeswalkers and battles with a visible fallback; a
permanent that changes type moves rows at once; per-viewer layout for
face-down permanents; front/rear automatic by overflow. Basic lands pile
from the start (Phase 7 §7.58, 2026-10-20; since spec 0036 any identical
cards pile, at most 15 to a pile). Steps 1 and 2 of §3 are one
step: fixture pitch equals card width plus the minimum gap
(`BATTLEFIELD_RENDERING.md` §4).

As originally asked:

1. Minimum exposed sliver when cards must overlap (§3 step 3).
2. Card scale floor before piling (§3 step 4, proposed 70%).
3. Zone assignment for enchantments, planeswalkers, battles (§4).
4. Behaviour when a permanent changes type mid-game (§4).
5. Whether `front` / `rear` is player-arranged or automatic (§4).
6. Whether face-down permanents may occupy different rows per viewer (§4).

---

## 7a. Amendment — attached cards are side tabs (Phase 10 A-17, owner 2026-11-06)

An Aura or Equipment on a permanent is no longer a name tag across the
host's picture: it is a **tab on the host's right edge**, the card's full
height, `TAB_W` = 0.12 of the card's height wide (the old tag's height),
reading along it. The host's slot is **wider by its tabs**: in a line, the
distance to the next slot grows by `tabRoom(n)` (n tabs, each `TAB_W`;
past `TAB_FAN` = 4 they fan over each other in 4 tabs' room plus
`FAN_EXTRA` = 0.045), at the line's scale, so tabs never sit under the
next card while the line has room; when it doesn't, the squeeze of §3
applies to the wider pitches as to any. The cards beside a host glide
over to make room (Phase 10 A-00). `sizes.ts` `tabRoom`, `tabAt`;
`layout.test.ts` "attachments". Owner's reasons and the measurements
(97 x 136 cards at 1920x1080, 4 px apart on a busy line; 1-2 attached
common, 3-4 in Aura and Equipment decks, 5-8 rare) are in
`docs/history/phases/phase-10/PHASE_10_ANIMATION_LOCKED.md`, Amendment 9.

## 7b. Amendment — combat's front lines (Phase 10 A-11, A-12, owner 2026-11-06)

While there is combat, each side's **front line** -- the line nearest the
middle, id `creature-1` -- holds its combatants, and its other creature
lines follow (`creature-2`, ...):

- **The attacking side's front line is its attackers** ("step forward"):
  every creature Forge says is attacking leaves its line for the front,
  ahead of everything else of its side; the side's other creatures step
  back a line. A side whose every creature attacks needs no extra line.
- **The defending side's front line is its blockers, each standing
  facing the attacker it blocks** (the first, if it blocks several),
  across the middle -- never on it (this replaces spec 0037's riding
  blocker, owner Amendment 15). Several blockers of one attacker stand
  side by side, centred on it; the attackers' line makes room for them
  (half of `(k - 1)` pitches either side of an attacker with k blocker
  slots, as the tabs' room of §7a). Left to right, a group that would
  overlap the one before moves along; past the line's edge they move
  back; when they cannot stand side by side at all, the line squeezes
  them like any line (§3). Identical blocked pairs still stack (spec
  0037): a pile of attackers, and facing it a pile of their blockers.
- **Capacity.** The front line is ONE line a side (it never takes a
  spare line), so it is sized like any line: past its width it squeezes
  to the sliver, then the side steps down in size (spec 0040). A side
  never takes a size whose band holds fewer lines than it has kinds of
  line (`fits`), however well its cards would show: with creatures,
  attackers, other permanents and lands a side needs four lines, which
  the band holds only from the 75% step on (3 lines at 100-80%, 4 at
  75-70%; since spec 0150, 3 at 100% and 4 at 75%, the only two sizes;
  `planSide`'s `total`, layout.ts), so such a side was drawn
  at 75% or smaller
  (found by the browser layout check at 1920x947, where a 90-permanent
  board's "other" line covered its lands by 41 px). Most boards
  (creatures and lands, or creatures, other and lands with a spare) need
  no extra line.
  *Superseded 2026-12-04 by spec 0150 (§7f):* the other permanents no
  longer have a line of their own to give up, so the sharing ladder below
  (land line, then the creatures' line, `SHARE_SHOW`) is gone from the
  code; they stand at the land row's right end, the rest at the right end
  of the middle line, which they share with the creatures' last row when
  the creatures need that line too (`planRegionSide`). In combat the front line may be shared too (§7f). The paragraph
  is kept as the record of spec 0059.
  **Amended 2026-11-07 (spec 0059 item 10, owner: "share a line before
  shrinking").** A side with more kinds of line than its band holds no
  longer steps down for that alone. At each size, before the next size
  step: first the other permanents **share the land line** -- lands from
  their anchor (§7d since spec 0093; its left end before), the others from its right end (the oldest at
  the very end, each newer one further in, so none moves when one
  arrives), `SHARE_GAP` = half a reference pitch between the two; then,
  if that line would leave a card showing less than `SHOW_MIN`
  (`SHARE_SHOW`), they **share the line of creatures not in combat**
  (behind the front line) the same way; only when neither shows every
  card at least half does the side step down a size (and tries again).
  *As of 2026-11-18 (a documentation check):* `SHARE_SHOW` is 1, not
  `SHOW_MIN` (owner 2026-11-07, the canvas's rule): a sharing is taken
  only while the sharing kind's cards do not overlap at all (and every
  card shows at least `SHOW_MIN`); as soon as they would, the next sharing
  or the next size is tried (code: frontend/src/battlefield/board/layout.ts, `SHARE_SHOW` and
  `sizeSide`).
  Sharing happens only for want of lines: outside combat (three kinds,
  three lines) nothing changes. The two kinds keep to their own stretches
  of the line (`Line.rect` is each kind's stretch, `shared: true`); when
  they would meet, both squeeze by about the same share and the gap holds,
  so no card of one ever lies on a card of the other. Line ids do not change with sharing (`other-1`,
  `land-1`, `creature-2` stay the cards' lines), so a sharing that begins
  or ends is a Glide, never a jump (P10-R1). A 7-card side in combat (two
  attackers, a creature, an artifact, three lands) stays at full size; on
  the canvas's slider mix a side stays full size past 40 cards at
  1920×1080. `lines.ts` `planShared`, `sizeSide`; `layout.test.ts`
  "sharing a line before shrinking", and the 12-200 permanent sweep now
  also checks card by card, tilt included, that nothing covers anything.
- Nothing covers anything: the two front lines meet at the middle with
  the usual gaps (at 1920x1080 about 12 px between an attacker's edge and
  its blocker's). When combat ends, every card Glides home.

*Amended 2026-12-07 (spec 0164, owner by prompt, "B for both sides"):*
"the side's other creatures step back a line" holds only while that costs
the lands none of the lines they have out of combat (every creature on the
creatures' lines). When it would, the creatures that stay home (not
attacking, not blocking) stand at the **right end of the front line**
(`creature-2`, a shared stretch), `SHARE_GAP` left of the noncreatures
there (§7f), and the front line's own cards keep to the stretch left of
them; so the front line is shared in combat after all. `planSide`,
`planRegionSide`, `planFrontShared`; `layout.test.ts` "creatures that stay
home step aside (spec 0164)".

`layout.ts` (`LineKind` "front", `faceBlockers`); `layout.test.ts`
"combat and tapped", "big combats". Owner's reasons and the fights that
play on these places are `docs/history/phases/phase-10/PHASE_10_ANIMATION_LOCKED.md`, Amendments 15-16.

## 7c. Amendment — the land line nearer the hand (spec 0059 item 11, owner 2026-11-07)

The owner: lands "a little closer to the hand so they are not so far away
to tap" (Option 1, "lands lower"; the hand is unchanged). Each side's band
reaches on, **at the player's edge only**, to `LAND_GAP` = 4/1080 of the
board's height above the hand's resting top (`HAND_BASELINE`): 4 px at
1920×1080, scaling with the height like everything else. The opponent's
band is 0.0870–0.4975 of the height (was 0.0964–0.4975, the contract's
three rows) and the viewer's is its mirror, so the other player's land
line sits the same 4 px below their hand. Lines from the middle are laid
where they were; land lines are laid from the edge, so only they move
(about 10 px). The gap is measured from the land LINE, whose height holds
a tapped land's corners: an untapped land's edge is about 8 px from the
hand (18 px before), a tapped one's lowest corner about 4 px, and nothing
of a land touches either hand fan at any hand size (`layout.test.ts` "the
land line", outlines tilt included). Lines held at each size are
unchanged (3 at 100-80%, 4 at 75-70%; since spec 0150 the sizes are 100%
and 75%, §7f).

## 7d. Amendment — lands that stay put (spec 0093, owner 2026-11-16)

Each side's land row grows **leftward from a fixed spot**: the left edge of
a hand of 7 cards at that size (`landAnchor`, `LAND_ANCHOR_HAND`; x ≈ 542
at 1920×1080, 723 at 2560×1440), never the live hand, the opponent's at the
same x. A land line's stretch is from the line inset to that spot; the
first land's right edge (a lean's room included) sits one inset short of
it, each newer one a step further left. Every land slot keeps a lean's
room. The row is remembered between layouts (`LayoutInput.previousLands`,
`Layout.lands`): untapped piles keep their places (held, if emptied, until
that side's untap step), and tapped or picked-to-pay lands stand in a
tapped group at the row's far left, which closes up (to the sliver) before
any place squeezes. Past the stretch the row wraps onto a spare line from
the same spot, else the other permanents share the land line (right of the
spot, oldest first) so it can, else it squeezes, else the side steps down.
*Amendment 1 (owner 2026-11-16):* a land line nobody shares keeps going
right past the spot (just right of it, then rightwards) before it wraps.
*Since spec 0150 (§7f):* the lands are always laid as if there were no
other permanents (the same lines, the same places, continuing right when
they would), and the others take only the room right of them.
*Decision 135 Q1 (owner 2026-12-23):* on a row whose left stretch is already
full, the tapped group goes to the row's right end instead, so no untapped
pile moves; with room at the left it stands at the far left as above.

## 7e. Amendment — the card being cast waits at the stack's next slot (spec 0110, owner 2026-11-20)

The big card of a spell being cast (either seat's, and a spectator's view
of either) is drawn at the stack's next slot, not the middle of the screen
(spec 0068, superseded here): `stepAside.ts` `castingStackBox(g, stack)`,
where `stack` is how many entries are on the stack under it
(`castOnItsWay.ts` `stackUnder`, its own spell left out). Its size is spec
0068's casting size (2.5 table cards tall, at most half the window); its
right edge and its middle are those of `effects.ts`
`stackSpotBoxes(g, stack + 1, STACK_SCALE)`'s front box, so it grows left
from the stack column; it is kept under the turn track (the top tenth),
its cost pips above the hand, and never right of the play area (the rail,
with the act panel, is never under it). At 1920×1080 with an empty stack it
is x 1386-1630, y 369-710 (the middle of the table, x 819, is clear); each
entry already on the stack moves it down the column with the stack's
centring (y 390 with one, 431 with three, 554 with nine). The step aside
(spec 0091), the aim line (spec 0069) and the question window
(the window shell's `placeWindow`, `pointing.ts`, from `askOf` in
`GameWindow.tsx`, spec 0231; `castingWindowAnchor` is gone) are measured
from it.

---

## 7f. Amendment — noncreatures by the lands, creatures fill their rows, two sizes (spec 0150, owner 2026-12-04)

The owner's decisions "D+F", "Tokens by the lands" and "Normal + Compact
75%" (`docs/features/0150-battlefield-placement-regions.md`), in
`sides.ts` `planRegionSide`, `fillFirst`, `regionRank`, `sizeSide`:

- **Where the other permanents stand.** Lands first, exactly as with no
  other permanents. Then the others, in `regionRank` order -- tokens, then
  the other noncreature artifacts and enchantments, then planeswalkers and
  battles; oldest first within each -- stand at the **right end of the
  land row** (line `other-1`, ending at the line's right end), as many as
  fit side by side while every land keeps its line and its place (the land
  guards). The lands' line then ends `SHARE_GAP` before them.
- **The overflow** stands **right-aligned at the right end of the middle
  line** (`other-2`, then inward), the outermost first, side by side. When
  the creatures need that line too they share it: creatures from the left,
  the overflow from the right, `SHARE_GAP` between; both squeeze alike
  (`planShared`) only when it is full. It is never centred under the
  creatures.
- **Stickiness.** A noncreature that stood on a middle line last time
  (`LayoutInput.previousOverflow`, from `Layout.overflow`; Board passes it
  as it passes `previousLands`) goes back to the land row only while one
  more card would still fit there.
- **Creature rows fill first** (`fillFirst`): each row holds every
  creature it can side by side before the next opens; when filling would
  overlap, the even split as before. A side takes as few creature rows as
  show every creature whole.
- **Two sizes** (`SIZE_STEPS`): 100% and 75%. Compact when Normal would
  show less than half a card (`SHOW_MIN`); back to Normal only at 60%
  (`GROW_SHOW`). Lines held: 3 at 100%, 4 at 75%.
- **Unchanged:** the front line and blockers (§7b), tabs (§7a), the land
  row's memory and anchor (§7d), the sliver and "overcrowded".
- **No middle line in combat** *(added 2026-12-07, spec 0163, owner by
  prompt, option B "Nothing moves")*: a side in combat at Normal whose
  lands take two lines and whose every creature is on the front line has
  no middle line. Its overflow keeps the **right end of the front line**
  (`other-2`, the place it had on the creatures' line before combat); the
  front line is then shared: the attackers centred on the whole line while
  `SHARE_GAP` clear of the overflow, else centred in their stretch, else
  both squeeze alike (`planShared`); a defender's blockers face their
  attackers within its stretch (`faceBlockers`). The side stays Normal and
  no land moves before, during or after (`planRegionSide`, `besideFront`;
  `layout.test.ts` "lands never move in combat (spec 0163)"). Was: the
  overflow squeezed into the land row's end, moving lands (16 of 26 on a
  real board at 1920×1080).
- **Creatures that stay home** *(added 2026-12-07, spec 0164, owner by
  prompt, "B for both sides")*: in combat a side's lands keep the lines
  they have out of combat (`planSide` works them out with every creature on
  the creatures' lines). With no line left for the creatures that stay home,
  they stand at the front line's right end (`creature-2`), `SHARE_GAP` left
  of the overflow above, or at the line's end without one; from the left:
  attackers or blockers, stay-home creatures, noncreatures, each group's
  natural width, the front centred while it clears them (`planFrontShared`,
  which 0163's case now uses too); crowded, every group squeezes alike.
  Attacking and defending alike; Normal size; no land moves (was: the
  lands dropped to one line, 24 of 29 lands and noncreatures moving on the
  canvas board at 1920×1080). `layout.test.ts` "creatures that stay home
  step aside (spec 0164)".
  `layout.test.ts` "placement regions (spec 0150)".

## 7g. Amendment — the battlefield holds still (spec 0256, owner 2026-12-21)

- **Tapping lands moves only lands.** A side's land row keeps room for up to
  `TAPPED_ROOM` tapped piles beside its lands from the start (`LandRow.room`),
  so where its other permanents stand never depends on what is tapped (a
  land that comes may widen that room, up to `TAPPED_ROOM`; tapping never
  does, so lands dealt or played after the tidy-up tap in place too). The
  tapped group overlaps itself to fit that room (`closeUp`, down to
  `TAPPED_SLIVER` of a card, its tap mark and count showing) before any other
  card gives way; places that emptied at the row's end are lent to it. The row
  tidies at that side's next untap step (§7d).
- **Piles keep their order.** Each side's piles are remembered with their
  cards (`Layout.order`, `LayoutInput.previousOrder`). When cards tap, attack,
  block, change or leave, the pile that kept the most of the old one's cards
  keeps its place (`keepOrder`), and the cards that left it stand right after
  it; a new permanent stands last. Ties go to the older pile, never to the
  sort's own order.
- **Blockers of one attacker** stand in the order they came, lined up with the
  attackers' own pile (`ridersOf`, `matchRiders`).
- **What piles.** A copy piles only with copies of the same card, and a
  prepared creature only with prepared ones (`identity`).
- **Switch Sides** hands each player's remembered rows to that player's side of
  the screen (`Board.tsx` `ownSides`).

`layout.test.ts` "the battlefield holds still (spec 0256)";
`boardHoldsStill.test.tsx`; `e2e/match-battlefield-steady.spec.ts`.

- Two cards pile only when everything the board shows about them matches, so a pile never hides
  a difference that could change a choice. Anything new the board learns about a card must be
  added to `identity`, or make the card stand alone in `pileKey`; only the artwork is left out
  on purpose.
- These always stand alone: a face-down card, a card with an attachment or attached to another,
  a blocker that faces no pile of twins, a soulbond-paired card, a card holding others, and a
  card being paid with or held in place.

## 7h. A waiting companion's column

- A companion waiting beside a plate has its own box in the table's geometry. That side's lines,
  hand and pile fan, and the stack's lane, all keep clear of it, and every helper must read that
  one geometry rather than work out its own (owner's choice for the companion's place).

## 8. Provenance

Derived by measurement from
`Proxic_Arena_PixiJS_Mock_Battlefield.zip` → `proxic-arena-spike-10/designer-blueprint.json`
(`schemaVersion: 9`, `appSource: "Spike 08.3"`, owner export 2026-10-14),
cross-read against `layout.mjs` (ported from the V3.3.57 placement path).

All figures in §1 and §2 are computed from that file, not estimated.
