# Battlefield Rendering

**Status:** ACCEPTED — owner decision 2026-10-19
**Amends:** Phase 7 §7.15 (renderer), §7.16 (texture strategy), §7.48 (acceptance); Phase 1 stack table row "Battlefield renderer" via `docs/history/phases/phase-01/PHASE_01_AMENDMENTS.md` Amendment 3
**Companion:** `BATTLEFIELD_LAYOUT_CONTRACT.md` (geometry — unchanged by this document)
**Date:** 2026-10-19
**Amended by:** spec 0040 (owner 2026-10-30): §4's centre-out placement now
applies per line, to creatures and everything else; lands start at the left
edge. A tapped card tilts 5° and is never clipped (PHASE 7 AMENDMENT 4 item 6
superseded).
**Amended by:** spec 0093 (owner 2026-11-16): lands no longer start at the
left edge; each land row grows leftward from a fixed spot beside the hand
(`BATTLEFIELD_LAYOUT_CONTRACT.md` §7d, `landRow.ts` `landAnchor`).
*(2026-12-06, a documentation check:)* **Amended by** spec 0150 (owner
2026-12-04): the other (noncreature) permanents are no longer centred on a
line of their own; they stand right-aligned at the land row's right end,
the rest at the middle line's right end, and creature rows fill one at a
time (`BATTLEFIELD_LAYOUT_CONTRACT.md` §7f, `sides.ts` `planRegionSide`,
`fillFirst`). Centre-out (§4) is now the creatures' rule.

---

## 1. The decision

The battlefield is rendered in **React DOM**, with cards as real elements
positioned by CSS transform, and **SVG overlays** for anything drawn
between or over them. There is **one renderer**.

PixiJS is a **written contingency** for the card layer only, and it is
**not installed**: spec 0260 (Decision 125, 2026-12-21) removed the
`pixi.js` package, its lifecycle module (`renderer.ts`) and Admin's
"Board drawing" check, which mounted a Pixi canvas the board never used.
It is not part of the architecture until a benchmark in §6 is missed; if
one is, PixiJS is reinstalled then, with a new lifecycle test and its
Content-Security-Policy needs (a no-eval stand-in, `worker-src blob:`)
stated again.

```text
Layer        Technology                              Owns                              Takes input
----------   -------------------------------------   -------------------------------   -----------
chrome       React DOM                               rail, step track, stack, dialogs  yes
cards        React DOM, transform: translate3d       every permanent and hand card     yes
lines        SVG above the cards, pointer-events:none combat and target lines         no
effects      SVG above the cards, pointer-events:none bursts, numbers, glows           no
```

As built: there are no attachment lines. Auras and Equipment are tabs
on their host's right edge, each its own button (Phase 10 A-17,
`BATTLEFIELD_LAYOUT_CONTRACT.md` §7a; they were name tags across the
host's picture under PHASE 7 AMENDMENT 4), and the one line layer sits
above the battlefield and below the hand (§5 point 5; since spec 0170,
2026-12-09, above the hand too: see the note there).

One coordinate system, one input path, one render pass. Nothing is
synchronised between two technologies, because there are not two.

---

## 2. Why — in the project's own terms

This reverses the Phase 7 draft's "PixiJS owns the board." The reasons
are the project's documents, labelled per EVID-001.

**§7.44 requires testing through the real event path.** `SOURCE`

> Drive the real UI through Playwright against a real match. Assert that a
> gesture sends the expected `action_id` — not that a handler was called.
> Old project precedent: headless tests called `_on_card_click` directly
> and passed, while real clicks were being swallowed by an overlay.

To dispatch a real click at a card on a canvas, the test must first ask
the renderer where the card is, then click there. That has the same shape
as calling the handler directly: it passes whether or not a real player
could hit that card. On DOM, `getBoundingClientRect()` reports where the
browser actually put the element; the test and the player look at the
same thing.

**§7.45 requires the hidden-information assertion to be made on what is
rendered.** `SOURCE` — and §7.47 forbids "filtering hidden information
in the UI after transmitting it." The opponent-seat test must prove the
face-down card's identity is *absent from the view*. On DOM that is a
text query over both seats. On a canvas it is not provable from outside.

**§7.42's property tests become one-line DOM queries.** `SOURCE` — no
card escapes its zone, no overlap beyond the sliver, mirror symmetry,
hit region ≥ minimum, determinism, continuity. "Every card has a hit
region of at least the minimum size" is measurable from outside on DOM
and is internal renderer state on a canvas.

**The texture argument was sized for a format this project does not
play.** `INFERENCE` — §7.16 assumes 150+ distinct faces. Open Format is
two decks of 60–100 cards at four-of (60–65 when this was written); a representative deck has ~23
distinct cards (`docs/game/OPEN_FORMAT.md`; the Phase 2 import
fixtures). Two decks plus tokens is roughly **50–60 distinct faces**, a
third of what §7.16 planned for. This figure is to be confirmed by the
benchmark in §6, not assumed.

**The old project's 12fps ceiling was not a DOM problem.** `UPSTREAM-DOC`
— §7.16 records that card faces were rebuilt through Pillow on every
redraw at 82ms per frame until cached. That is a CPU image-processing
bug. The browser's decoded-image cache is the fix, and it is free.

**§6.134 already sanctions DOM and requires replaceable presentation.**
`SOURCE` — "Ordinary React/DOM controls and simple image rendering are
sufficient... Phase 7 must be able to replace presentation while
preserving MATCH_PROTOCOL, object identity, current characteristics,
action identity, decision semantics, viewer-safe state, asset
authorization, asset retrieval." This document preserves all eight.

**The overlay-swallows-clicks bug becomes structurally impossible.**
`SOURCE` (§7.31 old-project precedent) — an SVG layer with
`pointer-events: none` can be drawn over everything and can never take a
click.

**Declared bias.** `USER` — the agent that proposed this is far more
effective reading DOM than a canvas. That bias was named in the
discussion; the owner's decision rests on the sourced reasons above,
which stand without it.

---

## 3. The contract: one place computes positions

```text
layout(input, viewport) -> Layout     frontend/src/battlefield/board/layout.ts
```

Pure, DOM-free, deterministic. It implements `BATTLEFIELD_LAYOUT_CONTRACT.md`
and Phase 7 §7.6–§7.9 and §7.51: the mirror about `y = 0.5`, centre-out
placement (§4 below), piling, and per-viewer layout for face-down
permanents (§7.51.5; the viewer comes in with the input). Since spec 0040
each side is a band of LINES across the whole play width, one kind to a
line, in place of the contract's six fixed rectangles and overflow
ladder.

The renderer applies it. The overlays read it. The tests assert it.
Nothing else positions anything.

```text
Box = { x, y, w, h, scale, rotation, z }   in CSS px for the given viewport
```

---

## 4. Centre-out placement (owner decision 2026-10-19)

*Spec 0040: per line now, and for creatures and everything else only;
lands started at the left edge of their line. Since spec 0093 they grow
leftward from a fixed spot beside the hand (`BATTLEFIELD_LAYOUT_CONTRACT.md`
§7d); since spec 0150 the other permanents stand right-aligned (§7f there),
and a creature row fills before the next opens (`fillFirst`).*

Every zone fills from its horizontal centre outward. One permanent sits
in the middle of its rectangle; a second joins it and the pair stays
centred; the group grows both ways until the rectangle is full, and only
then overflows to the rear row per §7.51.6. All six zones behave this way.

The ladder decides the **pitch**; this rule decides the **placement**.
They compose: compute pitch, measure the group's width, centre that
width in the rectangle.

```text
pitch   = ladder(n, zone.w)
groupW  = (n - 1) * pitch + cardW
left    = zone.x + (zone.w - groupW) / 2      clamped to zone.x + inset
```

This also resolves a dead branch in the contract. `BENCHMARK` — fixture
pitch is `0.09375` of board height; card width plus the minimum gap is
`0.090256 + 0.00347 = 0.093726`; the difference is 0.02px at 900px tall.
Ladder step 1 ("spread: distribute surplus as larger gaps") therefore
has no range to travel. Spare width becomes equal margins, never larger
gaps. The contract's §3 step 1 and step 2 are one step.

Consequence to design for: playing a permanent moves every permanent
already in that row, because the group re-centres. The contract's
identity-stable boxes (§5) exist for exactly this — the move animates
rather than teleports.

---

## 5. Rendering rules

1. **Cards are fixed-size and positioned only by transform.**
   `left:0; top:0; width:cardW; height:cardH;
   transform: translate3d(x, y, 0) rotate(θ) scale(s)`.
   A transform change is composited and causes no reflow; eighty cards
   re-centring at once is a compositor job.

2. **Every card element is self-describing.**
   ```html
   data-object-id="card:51" data-zone="viewer:creature-1"
   data-controller="viewer" data-tapped="true" data-pt="4/4" data-face="up"
   ```
   As built: `data-zone` is the card's line (`viewer:creature-1`,
   `opponent:land-2`, spec 0040), or `viewer:hand` / `opponent:hand` / `stack`;
   `data-face` is `up` or `down`.
   Ids are the Phase 6 typed ids (`card:51`, `stack:3`), never bare
   integers. This is what makes §7.42 and §7.45 assertions one-liners.
   *Since Decision 127 (2026-12-22):* a test finds a card by what a player
   sees -- its name bar, its picture, or its hover note -- never by these
   ids; an id only follows a card already found (where it went, whether it
   tapped) or counts cards.

3. **Each card is a real `<button>`** (§7.20). Inspect, selection and the
   contextual action surface (§7.28) hang off real elements with real
   focus order. No `role` on a `div`. *As built since spec 0260 (Decision
   125, AGENTS TEST-014):* a card carries no hidden name, no `aria-*` and
   no `role` at all; its name is the one printed on its name bar, and a
   card drawn only as its picture names itself in a hover note (Decision
   127, UI-017).

4. **Card art is an `<img>`**, `decoding="async"`. Decode, caching and
   eviction belong to the browser. As built there is no `srcset`: one
   picture per card, at its one address `/api/pictures/{sha}` since spec
   0052 (`?size=full` for the close-up), named only for a card the viewer
   may see (§7.17, `MATCH_ASSET_AUTHORIZATION.md`).

5. **Overlays are SVG, `pointer-events: none`, in separate layers.**
   The plan was connectors for attachments (§7.21) *below* the card layer
   and the targeting arrow (§7.31) and glows *above*; attachments became
   name tags on the host instead (AMENDMENT 4; side tabs since Phase 10
   A-17), so every line is above. Several layers at different z-indices are free
   on DOM and impossible on a single canvas.

   As built (step 5, PHASE 7 AMENDMENT 7): the game's lines (attack, block,
   target, and spec 0028's faint source line) are one SVG layer
   above the battlefield and below the hand (stacking: battlefield cards
   under 2000, a card selected to attack or block 4400 (W-14), the fights'
   dimming 4550 and the fighters over it 4600 (Phase 10 A-13), lines 5000
   (4800 since spec 0066, under the stack's cards and words),
   bursts, numbers and the fights' marks 6000, hand 10000+). *As of
   2026-12-09 (spec 0170, Phase 12 Standard 1, Decisions 18 and 21): "below
   the hand" is amended. The one arrow SVG (`svg.bf-lines`, now also holding
   the aiming beam) is `LAYER.arrows` in `frontend/src/battlefield/look/layers.ts`,
   OVER every card: the table's, the stack's, the pile fans' and the hand's
   (the reading card too); under the casting card, the plate pop-outs,
   notices, prompts and every window. Every number above is a name in that
   one list now (cards, light, raised, stack, fans, hand, arrows, effects
   ...); the `.gs-screen` tree is unchanged.* Every line
   starts and ends **inside the card's picture**, never on its name or
   power/toughness bar (the mock ended its block line at 72% of the card's
   height for the same reason). *Spec 0059 (2026-11-07):* an attack line is
   drawn only for the attacker pointed at (or focused, or tapped on a touch
   screen); at rest each unblocked attacker wore a badge of what it
   attacks. *Spec 0063 (2026-11-07, curve B "ride the middle", rest look
   R2) replaced the badge and the curve:* no badge or name pill; at rest
   what is attacked glows (a life circle's halo with "N attacking", a
   planeswalker's or battle's frame); every attacker answers pointing,
   keyboard focus or a tap, blocked ones (a short arrow to each blocker)
   and piles ("×N" on the arrow) too. Attack, block, target and source
   lines leave a card's edge facing the middle (on the frame, not inside
   the picture), turn into the strip along the middle of the table, ride
   it, and land straight on their end (`effects.ts` `ride`, since
   removed): a life circle
   from the table's side, a card's edge facing the middle; no lanes. The
   attach line keeps the old curve, inside the picture; the stolen and
   chain tethers are unchanged. Lines draw in, glow included, over 300 ms
   and fade out over 160 ms. *Spec 0066 (2026-11-08, A · Soft arc, blocks
   2 · Crossed swords) replaced the ride:* attack, target and block lines
   are one cubic each (`arcs.ts` `arc`, `arcToRing`) that rises off the
   table (both handles lifted up the screen: one bend, no corner; higher
   the further it goes) and comes down onto the top of its target or a
   life circle's rim, with a soft shadow on the felt; a stack card's
   arrows leave its gold stud (left edge, at the picture) and wait until
   the card has arrived (cast flight, the other player's reveal flight,
   a trigger rising from its card); an ability's source is a faint dotted
   thread into the stack card's side under its badges. The lines' layer
   is now 4800, under the stack's cards, caption and badges (4900+) and
   over every card on the table. A blocked attacker has no arrow: a
   crossed-swords mark sits between each fighting pair (in the lines'
   layer), brightened while its attacker is pointed at. *Spec 0069
   (2026-11-09) changed the looks, not the layer:* an attack is a molten
   blade (`Arrows.tsx` `AttackBlade`, `effects.ts` `bladePath`), at a
   player only while pointed at, at a planeswalker or battle always and
   never across its card (*2026-12-22, a documentation check: since spec
   0254 the blade is a fire arrow, `Arrows.tsx` `FireArrow` and
   `fireArrow.ts`, one joined arrow per place attacked; at a player it
   shows about a second after the attack, then fades, and again while an
   attacker is pointed at*); a spell or ability's pointer is a gold beam that
   stops at its target card's top edge, with a ripple and sparks on the
   target (a card's picture, a player's life shield -- `beamToBanner`, one
   arc from the stack card's top edge or bottom corner -- or a card on the
   stack); *as of 2026-11-18 (a documentation check): since spec 0100 only
   your own beams are gold, with a slow glint; the other player's are
   blue-violet (#8f9cff) with soft motes, an evoked spell's beam is grey, a
   kicked spell's is doubled, and a beam whose target changes swings to the
   new one (code: frontend/src/battlefield/casting/Arrows.tsx, `THEIRS`, `BeamTone`/`TONES` and `BeamLife`);* *since spec 0192 (Decision 64) the other player's beams are dark red (magenta from spec 0171), `THEIRS_BEAM` in Arrows.tsx;* a block is a fixed-size shield-and-steel mark on the attacker's
   picture (one per blocker, four or more one mark with the number); there
   is no attach line at all (the `attaching` chain is removed); and while
   targets are chosen `AimPointer.tsx` draws the beam from the card being
   cast to the pointer (followed outside React), or, for an Aura or
   Equipment, a preview of its tab on the creature pointed at. *Since spec
   0110 (2026-11-20) the card being cast waits at the stack's next slot
   (`stepAside.ts` `castingStackBox`; BATTLEFIELD_LAYOUT_CONTRACT.md §7e),
   so the beam leaves it there; once paid it settles into its slot with one
   straight Web Animation (`CastingFlight.tsx` `CastingFlight`), and the other
   player's back rises, flips and is held at the same place.* *Phase 10 (2026-11-06, Amendment 15 of
   `docs/history/phases/phase-10/PHASE_10_ANIMATION_LOCKED.md`) replaced the swoop and spec 0037's riding
   blocker:* attackers are their side's front line, blockers stand facing
   them in theirs (BATTLEFIELD_LAYOUT_CONTRACT.md §7b), and combat damage
   plays one fight at a time (`fights.ts`): the fighters rear back and meet
   edge to edge, never overlapping. Since spec 0107 a trampler whose damage
   reached the player drives on from its blocker hit to the life shield
   (`fights.ts` `CARRY_MS`, `PlannedFight.carry`), and no caption is drawn
   over the table: the cards that meet show who fights.

6. **State-driven appearance stays on the card.** Tapped (tilt, dim, and
   since spec 0178 the grey tap mark, never a word), attacking (an orange glow; since Phase 10 A-11 its side's front
   line), blocking (a blue glow), selected, legal target,
   summoning sick — all per §7.40, never hue alone — are CSS states on
   the card element, not overlay drawings.

7. **Animation never gates input** (§7.36). Transitions are CSS; new
   state interrupts them. Entering play needs a mount transition and
   leaving needs a brief exit hold; both are real work and budgeted.
   The flyer bob (owner 2026-11-01, item 3; calmed by spec 0090: still
   while the tab is hidden, and in step past 12 flyers): the card, its glow, tabs
   and marks bob as one wrapper (spec 0108; `tableCard.tsx` `Flight`,
   `.bf-flight` in `battlefield.css`), its shadow on the table outside it.

8. **Fonts are self-hosted.** Screenshot regression (§7.43) is not
   trustworthy against a web-font request. *As built (spec 0288):* two
   faces, declared once in `styles.css`: the card-title face
   (`assets/fonts/card-title.woff2`, spec 0032) and Inter in Regular, its
   italic, Semibold and Bold (`assets/fonts/inter-*.woff2`, SIL Open Font
   License in `OFL-inter.txt`). See `docs/development/FONTS.md`.

9. **Lifecycle guarantees of Phase 1 §1.18 still apply** to the overlay
   layers and any animation loop: no duplicates across navigation, no
   abandoned frames, no leaked listeners.

---

### Movement

- Table movement is a Web Animation inside the board, never a page timer: only then does a click
  hurry it, and only then does it stay right in a slowed film. A number that ran on a timer
  vanished before it showed. Endless glows and countdowns are left alone by the hurry.
- A board already holds the result of a whole damage step, while its fights still play one by
  one. So anything caused by the damage (a trigger rising to the stack, a number, the dead
  leaving) waits for `holdLeft()`, and a new effect must wait for it too, or it shows before the
  hit.
- A player's life and poison count step by step as each hit lands, and always settle on the
  game's own number. A number on a card never counts: it switches to the new value in one step
  while the "+N" or "−N" rises (owner's choice).
- A card or stack entry that stands for several (a pile, "×N") keeps one React key while its
  members come and go. A key taken from its first member rebuilds the card, which pops in, each
  time that member leaves.
- A trigger or ability rises out of the place its source is now (its card, a pile, the hand, the
  spell that caused it). If the viewer never saw the source, it appears at the stack: the page
  never guesses (owner's choice).
- The end-of-game banner waits until the last hit has landed and the loser's count shows the
  losing number, but never longer than 3 seconds. Who lost, and how, is the game's own result,
  never read from life totals.

### Traps, and why things are done this way

- When the page holds a board, it later draws only the newest one. The boards it skipped must
  hand their one-time moments (survivors, phasing, flickers, damage, life changes, card moves)
  to the board that is drawn, or the player never sees them. Only boards never drawn are
  carried, so nothing plays twice. A new one-time field on the board must be added there too.
- A step message copies the board already drawn, with its revision and moves unchanged. Its
  moves must be dropped, or the same movement plays again on every step.
- A card nothing happened to keeps its object and its drawing between boards. A kept drawing
  must call the latest click handler through a stable function (`pickNow`, `inspectNow`), never
  the handler it was drawn with, or it answers an old question; and its key must hold everything
  it is drawn from.
- A pile's number changes when the card lands on its tile, not when the board arrives, and a new
  board carries on the changes the last one has not reached. A spell is counted by its card id,
  not its stack id, and flies to the pile the game sent it to (exile for flashback or an
  Adventure). A token is never counted (owner's choice).
- Card ids stay the same across a restarted game, so nothing may be compared from one game to
  the next: the restart is drawn as a sweep to an empty table, then the new game's board on that
  empty table. The other player's report window holds the sweep until it is closed or 4 seconds
  pass; whoever restarted the game sees it at once (owner's choice).
- Table movement runs 1.25 times slower than the times on the canvases (`PACE`). Waits, limits,
  loops and the hurry on a click are not slowed. Every new timing constant must be classified in
  `motion.test.ts`, which fails until it is (owner's choice).
- The arrival allowances in the worker (`ARRIVE_SPELL_MS`, `ARRIVE_ABILITY_MS`) must cover the
  page's own flight times. A change that makes a card reach the stack later raises the allowance
  in the same change, and the page's safety wait `SPELL_WAIT_MS` stays at least 500 ms above the
  longest rest.
- A button drawn on the board's card layer needs `pointer-events: auto`, because that layer lets
  clicks through. Unit tests cannot see this, since their pretend browser ignores the style
  sheet on a click; only a real click in a real browser proves it.
- An idle game screen runs almost no looping animation, because each loop costs paint on every
  frame. The player being asked has only the breath on cards they can play; the waiting player
  has only the glow on the other player's plate; nothing hidden loops. Any other loop runs only
  during the moment it belongs to.
- Sigil tiles on cards use no blur or filter, because a board can carry thirty of them; the full
  drawing with filters is only for the close-up and a sigil's note.
- The parts of a card (`CardFace`, `CardBadges`, `ManaCost`, `SizeFigure`) skip a redraw by
  comparing what their props hold (`sameProps`). Functions are compared by identity, so pass
  stable callbacks: a new function at each drawing makes every card redraw on every update.
- Under zoom, Firefox draws an element placed by `transform` in the wrong spot while its
  `translate` animates. An entrance on such an element animates `transform` with
  `animation-composition: add` instead.
- Nothing on the battlefield jumps. A card that changes place, side or form gets there by a
  movement the player can follow, appearing and leaving included, and it ends exactly where the
  layout puts it. (owner's choice)
- How a card leaves the table says why: destroyed, died or sacrificed cracks, darkens and glides
  to the graveyard; exiled brightens in pale light and glides to exile; used up as a cost (a
  Treasure, a fetch land) folds flat and goes. When three or more are killed or exiled at once,
  outside fights, a pale flash sweeps the table first and they go together; used-up cards never
  count toward that. (owner's choice)
- A stolen creature is pulled across on a gold line; a card that transforms or is turned face up
  lifts, flips and settles; a merge pulls the two cards together in a flash; a card going back
  to a hand or library lifts and glides, turning face down on the way when it goes somewhere
  hidden. (owner's choice)
- The board that brings combat damage has already lost the dead and ended the blocks. So from
  its first frame every card is pinned where it stood until the fights have played, then all go
  home together; the pin is set while drawing, not by an effect.
- A big combat speeds up as a whole: past 8 seconds in all, every fight time is scaled down, to
  no less than 0.3 of its length.
- Two traps for a new movement. One that starts after a delay must hold its first frame while it
  waits (`fill: "backwards"` or `"both"`), or the card shows at its new place first and jumps
  back. A mark tied to a moving card ends with its own animation, so a click that hurries one
  hurries both; a one-off mark over the table also needs `useGoneAfter`, because in a hidden tab
  an animation may never end.
- A face-down permanent is drawn as a card back for both players, its controller included; only
  a player the server allows to know the card also gets its name.
- The effects overlay (`.bf-effects`) keeps `will-change: transform`. Without it, each card that
  starts to move makes the browser redraw window-sized layers two or three times per cast or
  combat step.
- What the cards are playing is read once for the whole table, not card by card between the
  animations being started. Asking each card in turn makes the browser work out every style
  again each time.
- The card layer (`.bf-cards`) covers the whole board, the rail included, and takes no clicks
  itself (`pointer-events: none`). Each piece inside it that should be clicked must turn clicks
  on for itself, as `.bf-slot` does, so the gaps let clicks through to what lies below.
- The board uses `overflow: clip`, never `hidden`: a hidden box can still be scrolled when
  something near its edge takes focus, which slides the whole table.
- A mark that plays once is removed by its own timer (its length plus a small margin,
  `useGoneAfter`), never only by its animation's end: in a hidden or hurried tab the animation
  may never end and the mark would stay. (owner's choice)
- "Pointed at" is worked out from what is still on the table, not only from the pointer leaving:
  a card that goes away under the pointer sends no leave event, so its arrow would stay.

## 6. Verification, cheapest first

| Tier | Tool | Asserts | Evidence class |
| --- | --- | --- | --- |
| 1 | Vitest on `layout()` | §7.42 properties across (state × viewport × viewer × card count 0/1/8/9/23/31/60), both seats | `RUN` |
| 2 | **one** Playwright test (`frontend/e2e/battlefield.spec.ts`) | for seeded boards (0-200 permanents) at four window sizes, every card's `getBoundingClientRect()` equals `layout()`'s Box; and PHASE 7 AMENDMENT 4 on what was drawn: no card covers another row, nothing crosses the divider; since spec 0040 a tapped card's corners stay inside its line and no card is clipped to make that so | `RUN` |
| 3 | Playwright, real events | a dispatched click sends the expected `action_id` (§7.44); the arrow never takes a click | `RUN` |
| 4 | Playwright, both seats | opponent view's DOM text lacks every face-down identity; controller's has it (§7.45) | `RUN` |
| 5 | screenshot regression | fixed viewports, pinned fonts, documented tight tolerance (§7.43, §7.47) | **not built**: no test compares screenshots; the e2e screenshots are captures for the owner (tier 6) |
| 6 | the owner | whether it looks right (§7.46) | `USER` |

Tier 1 is the fast loop: thousands of cases per second, no browser.
Tier 2 is the bridge: it proves the renderer obeys the maths through the
real path, so tiers 1 and 2 together satisfy §7.44 without a test API.

### The performance budget — a gate, not a hope

Set now, measured in §7 step 6, committed with the numbers:

```text
60 fps sustained through a full re-centre at 80 permanents      BENCHMARK
a new face visible <= 100 ms after entering play                 BENCHMARK
<= 150 MB decoded-image memory with 60 distinct faces at 4K      BENCHMARK
first paint of a 40-permanent board <= 300 ms after snapshot     BENCHMARK
```

Measured with a dev route that generates a synthetic board:
`?permanents=N&faces=M&seed=S`. The route is also how an agent inspects
the board reproducibly.

- A cast or a combat is held to the page's own JavaScript per game update, never per second: a
  per-second figure follows how fast the test's players act, not the page (owner's choice).
- The slowest frame at the end of a game is judged only in a visible window (`npx playwright
  test e2e/match-speed.spec.ts --headed`), because without one the browser itself finishes that
  frame slowly. GitHub's runs never judge it (owner's choice).
- `/dev/board` draws only the board, always as seat 1: no plates, windows, action button or real
  questions. It proves card layout and motion; windows, clicks that answer a question and the
  other seat's view need the real game page.

### Measured (step 6, 2026-10-22)

`frontend/e2e/benchmark.spec.ts` (opt-in, `PROXIC_BENCH=1`) on `/dev/bench`:
80 permanents, 60 distinct pictures (generated at a real scan's 745 x 1040,
with grain), five runs, in a real Edge window on the owner's PC
(i5-13600KF). Evidence: `docs/build-and-test/evidence/p7-benchmark.json`.

```text
                         1920x1080            3840x2160
                         full      fit        full      fit
first paint (<= 300)     29 ms     31 ms      30 ms     31 ms     PASS (at 80, twice the board)
new face (<= 100)        29 ms     30 ms      30 ms     29 ms     PASS
re-centre at 60 fps      0/488     0/490      0/489     0/491     PASS (frames over 25 ms)
decoded images (<= 150)  174 MB    8 MB       175 MB    33 MB     FAIL at full size, PASS fitted
                         served: 46 MB at both sizes                PASS as served
```

"full" is a picture at the scan's own size, which the table was never
sent; "served" is the 384-wide copy the table really got (since Phase 2;
today a WebP, with full size only through `?size=full`, for the
close-up); "fit" is at the size the table draws it, which
is what §5.4's `srcset` would serve. The budget is met as served (PHASE
7 AMENDMENT 8, correction of 2026-10-21; corrected here 2026-12-07: this
paragraph said Arena served full-size pictures then). The memory miss is the PICTURES'
size, not the renderer's: a browser keeps every PNG decoded at its own
resolution whatever draws it, and a canvas renderer would upload the same
full-size pictures as textures. It does not open the PixiJS door; it
makes §5.4's sized pictures a requirement rather than a refinement.

Method notes: frames are measured in a real window -- headless Edge
schedules frames on a timer and dropped some whenever many animations
ran (15 of 24 re-centres against 1 of 24 idle windows), which measured
the test browser; headed, none of 24 did. The page is never polled
while something moves.

### Phase 10's moments (spec 0090, 2026-11-15)

`/dev/bench?scene=<name>` plays the busiest Phase 10 moments
(`benchScenes.ts`): a 31-card board wipe, a 64-token wave, a 10-creature
combat with first strike, 20 flyers, the day/night wash, a whole army
breathing "you can pick this", storm x10, a report window gathering five
reports, and (since spec 0108) a flyer with a tab, lit mid-bob. `frontend/e2e/bench-scenes.spec.ts` is in the browser suite (so
CI runs it, headless) and holds each scene, three runs at 1920x1080, to a
budget in `benchBudgets.ts`: the 95th-percentile frame interval <= 100 ms
(50 until 2026-11-16, raised from CI's own numbers: headless frames come
in 16.7 ms steps) and the slowest frame <= 250 ms. The same spec checks that a key hurries
every moment (A-00) and that reduce motion plays nothing that moves for
longer than 300 ms or loops. Numbers, the machine and the browser: spec
0090's As built and `docs/build-and-test/evidence/0090-bench-scenes.json`.

**Only a missed budget opens the PixiJS door**, and then only for the
card layer. Because positions come from `layout()` and the tests assert
rendered geometry, a swap is contained to one module and the tests
survive it. What would be lost is stated in §2: real clicks on what the
browser drew, the hidden-card check on what is rendered, and the
one-line assertions. That trade is to be made with numbers.

---

- A drawn card lifts off its owner's Library tile, and the tile's number drops as each card
  leaves. A draw made by a spell waits until the spell has resolved and any mill from that
  library is over, then goes card by card (owner's choice).
- The other player's drawn cards are matched to the new backs in their hand by place only. The
  board never gives their ids, and an animation must not ask for one.
- When "prevent the next N" stops part of a hit, its count ticks down and the usual red number
  shows, with no pale shield. When all of it is stopped, a pale shield and a grey 0 show.
  Players and creatures look the same (owner's choice).
- A lone block refused because of menace makes the attacker's menace square pop on both screens
  at the refusal; the block itself does not move (owner's choice).

## 7. Build order

| Step | Produces | Why here |
| --- | --- | --- |
| 1 | `layout()` and its Vitest property suite | verified maths before a pixel exists |
| 2 | static DOM board from a seeded fixture, data attributes from the first commit | something an agent can read and the owner can see |
| 3 | the tier-2 Playwright bridge | proves step 2 obeys step 1 |
| 4 | transforms, enter/exit transitions (PHASE 7 AMENDMENT 6: 250 ms; cards travel from and to their rail zones; the hand card zooms). *Phase 10 A-00 (2026-11-06):* every journey is "A · Glide" -- 450 ms along a gentle upward arc, lifted mid-flight (motion.ts `glideFrames`, run by the Web Animations API, a card that stays on the table included); CSS transitions keep only the quick settles (a hand card rising); a click or key makes what is moving finish in 100 ms (`hurry`); destinations come from the game's `moves`. *Spec 0106 (2026-11-19):* every movement plays at 1.25x its canvas time (motion.ts `PACE`, `paced`: the glide is `paced(450)`, 563 ms; the style sheets read the same number as `--pa-pace` on `.gs-screen`); waits, limits, loops and the hurry are not paced. *Spec 0119 (P11-D6):* a catch-up after a stall replays at three times that speed (`catchUp.ts` `CATCH_UP_RATE`; `--pa-pace` is `PACE / CATCH_UP_RATE` meanwhile) | now it moves |
| 5 | SVG connector and effects layers: the fire, shield, crosshair and chain lines and the combat impact (PHASE 7 AMENDMENT 4, from `proxic-arena-spike-10`; as built the game draws attack, block, target and spec 0028's source line; spec 0069 removed the chain -- attach -- line) | now it points and glows |
| 6 | density route, benchmarks against §6 | the PixiJS decision, with data |
| 7 | this document's acceptance rows green; Phase 7 gate updated | make it official |

Steps 1–3 yield a provably correct, unstyled board. That is the opposite
of the old project's order, and the point.

---

## 8. What this does not change

- `BATTLEFIELD_LAYOUT_CONTRACT.md` — the geometry, the constants, the
  ladder. This document consumes them.
- Phase 6 — protocol, identity, characteristics, visibility, asset
  authorization. §6.134's list is preserved item for item.
- Phase 1 §1.17–§1.18 — discharged; PixiJS and its lifecycle test were
  removed with it in spec 0260 (§1), to come back only through §6.
- Phase 6's scope exclusions naming "final PixiJS battlefield" — they
  exclude building the final board in Phase 6, which is unchanged
  whatever renders it.

---

## 9. Provenance

Decided in design review on 2026-10-19 against the Phase 7 draft and
the layout contract, with the rendering alternatives compared on the
project's own verification rules. The companion UI design canvas
(private) holds the screen designs this will be built to; its geometry
is this document's §3–§4.
