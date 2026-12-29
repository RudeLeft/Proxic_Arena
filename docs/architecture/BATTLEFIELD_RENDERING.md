# Battlefield Rendering

How the battlefield is drawn, and why. Where everything stands is `BATTLEFIELD_LAYOUT_CONTRACT.md`; what it looks like is
`docs/development/SCREEN_STANDARDS.md`.

## 1. The decision

The battlefield is drawn in **React DOM**: cards are real elements placed by CSS transform, and **SVG overlays** draw what goes
between or over them. There is **one renderer** (owner's choice).

PixiJS is a **contingency** for the card layer only, and is **not installed**. Only a missed budget (section 6) opens that door.
Then it needs a lifecycle test (nothing duplicated or left running across navigation) and its Content-Security-Policy needs
stated again (a no-eval stand-in, `worker-src blob:`).

## 2. Why

- **Tests act as a player does.** A test clicks a real card through the browser, and the browser says where that card is. On a
  canvas the test would have to ask the renderer first, and would pass whether or not a player could hit the card. The project
  has been bitten by that: tests that called the click handler passed while an overlay swallowed real clicks.
- **Hidden cards can be proved hidden.** The other player's page must not contain a face-down card's name. On DOM that is a
  text search over both pages; on a canvas it can't be proved from outside.
- **Pictures are few.** Two decks of 60 to 100 cards at up to four copies are some 50 to 60 different faces, which the
  browser's own picture cache handles.
- **An overlay can't swallow clicks.** An SVG layer with `pointer-events: none` may cover everything and never take one.

## 3. One place computes positions

```text
layout(input, viewport) -> Layout     frontend/src/battlefield/board/layout.ts
Box = { x, y, w, h, scale, rotation, z }   in CSS px for the given viewport
```

The renderer applies it, the overlays read it, the tests check it. Nothing else positions anything.

| Layer | Drawn with | Takes input |
| --- | --- | --- |
| side rail, turn track, stack, windows | React DOM | yes |
| every permanent and hand card | React DOM, `transform: translate3d` | yes |
| arrows, tethers, aiming | one SVG layer | no |
| bursts, numbers, glows | SVG | no |

What lies over what is one list, `frontend/src/battlefield/look/layers.ts` (AGENTS UI-009). The arrows lie over every card, the
hand included, and under the card being cast, notices, prompts and every window.

## 4. Rendering rules

1. **Cards have a fixed size and are placed only by transform.** A transform change causes no reflow, so eighty cards can
   move at once.
2. **Every card element says what it is**, for tests and for looking at the page: `data-object-id` (the engine's typed id,
   `card:51`), `data-zone` (its line, `viewer:creature-1`, or `viewer:hand`, `opponent:hand`, `stack`), `data-tapped`,
   `data-pt`, `data-face`. A test *finds* a card by what a player sees, never by these ids; an id only follows a card already
   found, or counts cards.
3. **Each card is a real `<button>`.** It carries no hidden name, no `aria-*` and no `role` (AGENTS TEST-014). Its name is the
   one printed on its name bar; a card drawn only as its picture names itself in a hover note.
4. **Card art is an `<img>`** with `decoding="async"`, one picture at its one address, `/api/pictures/{sha}`, and `?size=full`
   for the close-up. It is named only for a card the viewer may see (`MATCH_ASSET_AUTHORIZATION.md`).
5. **Lines are SVG, take no clicks, and follow one list of looks** (`casting/Arrows.tsx`, `lineViews.tsx`):
   - an attack is a fire arrow, one joined arrow per place attacked. At a player it shows about a second after the attack,
     then fades, and shows again while one of its attackers is pointed at;
   - a block is a blue tether with a shield between the fighters; while blockers are chosen the arrow is the fire arrow in
     blue;
   - nothing is drawn from a stack item to its targets: each target wears a small pointer. Only a card of copies on its way
     to the stack draws a beam from where it waits;
   - while you choose targets, a gold beam runs from the card being cast to the pointer. For an Aura or Equipment, a preview
     of its tab shows on the creature pointed at;
   - yours is gold and the other player's dark red.
6. **How a card's state looks stays on the card**: tapped, attacking, blocking, selected, legal target, summoning sick. Never
   by color alone, and never as a drawing in an overlay.
7. **Animation never holds up input.** A click or key makes what is moving finish at once (`hurry`), and a new state
   interrupts the old movement.
   - A flyer's bob moves the card, its glow, tabs and marks as one (`Flight` in `tableCard.tsx`); its shadow stays on the
     table. It is still while the tab is hidden, and past 12 flyers they bob in step.
8. **Fonts are our own files**, never fetched from elsewhere (`docs/development/FONTS.md`).
9. **Nothing outlives the page**: no duplicate layers, no frames or listeners left running after leaving it.

### Movement

- Every journey is a glide: 450 ms on the canvas, along a gentle upward arc, lifted on the way (`motion.ts` `glideFrames`),
  run by the Web Animations API. CSS transitions keep only the quick settles, such as a hand card rising. Where a card goes
  comes from the game's `moves`. After a stall the page catches up at three times the speed (`CATCH_UP_RATE`).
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

## 5. Verification, cheapest first

| Tool | What it proves |
| --- | --- |
| Vitest on `layout()` | the layout's rules across states, window sizes, both seats and 0 to 200 permanents |
| `frontend/e2e/battlefield.spec.ts` | in a real browser, every card's drawn box equals `layout()`'s; no card covers another row or crosses the middle; a tapped card stays in its line and nothing is clipped |
| Browser tests with real clicks | a click sends the expected action, and an arrow never takes one |
| Browser tests from both seats | the other player's page never holds a face-down card's name; its controller's does |
| The owner | whether it looks right |

No test compares screenshots; those a test takes are for looking at.

## 6. The performance budget

```text
60 fps through a full move of 80 permanents
a new face visible within 100 ms of entering play
at most 150 MB of decoded pictures with 60 different faces at 4K
first drawing of a 40-permanent board within 300 ms of its snapshot
```

`/dev/bench` measures it (`frontend/e2e/benchmark.spec.ts`, opt-in with `PROXIC_BENCH=1`), and `/dev/board?permanents=N&faces=M&seed=S`
draws a made-up board to look at.

- A cast or a combat is held to the page's own JavaScript per game update, never per second: a
  per-second figure follows how fast the test's players act, not the page (owner's choice).
- The slowest frame at the end of a game is judged only in a visible window (`npx playwright
  test e2e/match-speed.spec.ts --headed`), because without one the browser itself finishes that
  frame slowly. GitHub's runs never judge it (owner's choice).
- `/dev/board` draws only the board, always as seat 1: no plates, windows, action button or real
  questions. It proves card layout and motion; windows, clicks that answer a question and the
  other seat's view need the real game page.

**Last full measurement** (2026-10-22, a real Edge window on an i5-13600KF; `docs/build-and-test/evidence/p7-benchmark.json`): with 80
permanents, first drawing 29 to 31 ms, a new face 29 to 30 ms, no frame over 25 ms in some 490, and 46 MB of decoded
pictures. All pass. Pictures at a scan's full size would take 174 MB, which is why the table gets the small copy. Measure
frames in a visible window: a hidden test browser drops frames by itself.

**The busiest moments** are scenes of their own (`/dev/bench?scene=<name>`, `benchScenes.ts`): a board wipe, a wave of 64 tokens,
a combat of ten with first strike, twenty flyers, day turning to night, a whole army to pick from, storm, a report
window with five reports, flyers in a hidden tab. `frontend/e2e/bench-scenes.spec.ts` holds each to `benchBudgets.ts` in every full run: 95 of 100 frames within
100 ms and none over 250 ms. It also proves that a key hurries every moment, and that with reduced motion nothing moves
for longer than 300 ms or loops.

A missed budget opens the PixiJS door for the card layer only. The change stays in one module, because positions come from
`layout()`. What it would cost is section 2: real clicks, the hidden-card proof and the simple checks.
