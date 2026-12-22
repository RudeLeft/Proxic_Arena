# 0225 — The four small speed fixes: parts drawn only when they show something, nothing visible changing

**Status:** **Approved by the owner 2026-12-17 (by prompt, Canvas 41, "A: the four small fixes";
Phase 12 Decision 98, S1 A).** **Built (on main), released in 1.109.0.**
**Follows:** the speed measurement of main against 1.92.0
(`local/notes/phase-12/gate-9/speed/closure/SPEED_main_vs_1.92.0.md`, sections 6 and 7) and the
second analysis (`local/notes/phase-12/second-analysis/REPORT.md`); Canvas 41
(`local/notes/phase-12/canvases/canvas-41-second-analysis/`).

## Why

The speed measurement found the board drawing 36-44% more components per board change than 1.92.0
did, from five small parts added in Phase 12, each drawn for every card whether it showed anything
or not, or drawn again when nothing about it had changed:

| Part | Spec | Drawn for nothing |
|---|---|---|
| `StateStrip` | 0178 | mounted on every card; with no attacking or blocking sigil it ran a hook and drew nothing |
| `NameWords` | 0218 | on every name bar; with no sticker in the name it drew the name as it was |
| `TableContexts` | 0177 | a component of its own around the table's two providers, drawn on every update |
| `TapMark`, `Sigil`, `SigilTile` | 0211, 0178, 0193 | drawn again whenever their card was, though their props were the same |

The owner chose **A**: the four small fixes, bringing redraws back to about the 1.92.0 level, with
nothing visible changing.

## What the player sees

Nothing. `/dev/catalog?all=1` and 23 `/dev/board` pages are pixel-identical before and after
(below). The strip still appears in the same drawing as the attack or block that brings it, a name
sticker still shows on the name, and the tap mark still comes the moment a card taps and turns with
it.

## What changed behind the scenes

1. **StateStrip** (`Board.tsx` `tableCard`): drawn only when the card has a sigil for the middle
   strip (`strip.length > 0`). The update that makes the card an attacker or blocker mounts it.
2. **NameWords** (`Board.tsx` `CardFace` and `BarName`): the name is plain text unless a name
   sticker is in it; only then is `NameWords` drawn.
3. **TableContexts** (`GameScreen.tsx`): gone. Its two providers (`SeatsContext` for the plates'
   pictures, `GemTone` for the orange damage gems) are written in the game screen's own return, so
   no component of their own is drawn on every update. The values they give are the same.
4. **Memoized** with the board's `sameProps` (props compared by content): `Sigil` and `SigilTile`
   (`SigilParts.tsx`, `SigilTile.tsx`), and `TapMark`. The tap mark used to take two new click
   handlers each drawing, so a memo could not hold it; it now takes what its clicks are made of
   (`pick`: the card's pick id, the pile's ids and the board's two stable callbacks) and makes the
   handlers itself with the card's own `actHandlers`, moved to `cardClicks.ts` so both can use it.
   Its click and right-click are the card's, as before (spec 0183's take-back through it).
5. **`look-tokens.css` imported once** *(2026-12-21, a documentation check: since spec 0234 the pages'
   `shell/base.css` imports it as well, so their buttons read the same names)* (from `battlefield.css`; spec 0223 imported it from
   `game.css` too, so its `:root` block shipped twice). Every page with `game.css` draws the Board,
   which brings `battlefield.css`. The CSS shipped falls from 348,762 to 334,891 bytes (66,202 to
   63,686 gzipped). Size only: no drawing time changes.

## Redraws per board change (the speed kit's redraw bench)

`frontend/tools/measure/redraw.spec.ts`, "bench" (a 40-a-side table replayed, 20 updates per
scene), the same stack (B) and the same kit, the page built before and after and served in front of
it; 1x and 4x CPU, and once more after from an unminified build that names each component. The
counts are exact within a run; between runs a scene moves by one whole render with whether the
quiet "your move" line (`YourMoveSaid`, spec 0222) is up when the bench takes the table over, as
the measurement file found (main 24.5-25.5).

| Scene | 1.92.0 | Before (main 4964007d), 1x / 4x | After, 1x / 4x / unminified | Target (owner's brief) |
|---|---|---|---|---|
| tap-one-land | 18 | 25.5 / 25.5 | 20.5 / 19.5 / 19.5 | about 19 |
| bench-40 | 20.15 | 28.6 / 29.6 | 23.5 / 22.5 / 22.5 | about 21 |
| tap-one-land-10 | 14 | 20 / 20 | 16.5 / 15.5 / 15.5 | about 15 |
| tap-one-land-100 | 27 | 39 / 39 | 29.5 / 28.5 / 28.5 | about 28 |

Like for like, 3.5 to 9.5 renders per update go (5 in tap-one-land, 9.5 on the 100-a-side
table): the gap over 1.92.0 falls from +42..+47% to +6..+18%. **The target is met within half a render in three scenes and
missed by 1.5 in bench-40** (like for like, without the "your move" line: 19.5, 22.5, 15.5,
28.5). The per-component count says where the rest is: when a card taps, its tap mark is
**mounted**, drawing `TapMark`, `Sigil` and `SigilTile` once each. In tap-one-land the Forest taps
on half the updates (0.5 x 3 = 1.5); in bench-40 cards tap and attack (0.85 + 0.45 + 0.45, and the
attackers' strips 0.2). That is the tap mark appearing, not a redraw that changes nothing: 1.92.0
drew no tap mark (spec 0211 came later), and a memo cannot skip a part's first drawing. Everything
else is what 1.92.0 drew:

| Component (tap-one-land, per update) | 1.92.0 | After |
|---|---|---|
| GameScreen, Rail, PlayerFlights, BeforeDrawn, ManaBalls, GhostCard | 1 each | 1 each |
| Board | 3 | 3 |
| SlotView, Flight, CardFaceView | 2 each | 2 each |
| CardBadgesView | 3 | 3 |
| TapMark, Sigil, SigilTile (the tap mark mounting) | — | 0.5 each |
| TableContexts, StateStrip, NameWords | — | 0 |

The estimate of "about 1.92.0 + 1" in the measurement file counted the tap mark's drawings as
redraws; the memo removes its drawings again, not its first one. Taking that out as well would
mean keeping a hidden tap mark on every untapped card, which costs more elsewhere.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0225-A | a card with no attacking or blocking sigil mounts no strip; the update that makes it an attacker mounts it, with `data-strip="attacking"`, and only for it | `frontend/src/battlefield/fixes0225.test.tsx` |
| F-0225-B | a plain name draws no `NameWords`, on a table card and on a stack card's fitted bar; a name sticker still shows as its little sticker | the same |
| F-0225-C | the tap mark is not drawn again when its own card (a counter), another card or `onPick` changes; its click still picks the card with the newest `onPick`; a gem moves it (`after-gem`); untapped it goes, tapped again it is there at once | the same |
| F-0225-D | a card drawn again with the same sigils does not draw them again; a new sigil is drawn alone; a sigil whose number changes draws its number, not its tile | the same |
| F-0225-E | `look-tokens.css` is imported by `battlefield.css` only; every page with `game.css` draws the Board | the same; `fixes0223.test.ts` F-0223-A amended |
| F-0225-F | no `TableContexts`; the game screen holds its two providers | the same |
| Game | a dealt real game, real clicks (TEST-012): the host casts Llanowar Elves and pays with the Forest, which wears the tap mark at the corner while an animation turns it, on both pages; the host attacks with Grizzly Bears, and in the very drawing that makes it an attacker its strip holds the attacking sigil, on both pages | `frontend/e2e/match-quiet-redraws-0225.spec.ts` |
| Redraws | the redraw bench before and after, on one stack (above) | `local/notes/phase-12/gate-9/speed/closure/SPEED_0225.md` |
| Pixels | `/dev/catalog?all=1` (10 families) and 23 `/dev/board` pages, at rest and with every animation paused at 150 ms and 600 ms: 99 pictures identical before and after; every computed transition, animation, shadow and filter equal | `local/notes/phase-12/shots/0225/` (`diff.txt`) |

The render counts in the unit tests come from React's DevTools hook, put in before react-dom
loads (`frontend/src/test-renders.ts`, imported by `test-setup.ts`), walking each commit as the
speed kit's recorder does (`e2e/speed-kit.ts`). It walks only while a test asks for it.

## Rules and boundaries

- **Presentation only, and nothing drawn changes.** No choice, timing, cost, target, zone or
  hidden-information outcome; no server, worker or Forge change; no new colour (UI-010), layer
  (UI-009), word (UI-011) or motion (UI-013).
- **Phase 11:** fewer components drawn per update; the budgets are unchanged.

## As built (2026-12-17)

- `Board.tsx` (the strip and the two name bars; `actHandlers` moved out), `cardClicks.ts` (new),
  `SigilParts.tsx` (`Sigil` and `TapMark` memoized, `TapMark` takes `pick`), `SigilTile.tsx`
  (memoized), `GameScreen.tsx` (the providers inline; the rest of its return re-indented by
  Prettier, `git diff -w` shows the change), `game.css` (the import gone).
- Tests: `fixes0225.test.tsx` (new), `fixes0223.test.ts` (F-0223-A: the list imported once),
  `test-renders.ts` (new) and `test-setup.ts`; `e2e/match-quiet-redraws-0225.spec.ts` (new).
- **Bite checks.** Each fix undone on its own, the unit tests fail: the strip always mounted
  (F-0225-A), `NameWords` always drawn on the table bar and on the fitted bar (F-0225-B, two
  mutations), `TapMark` not memoized (F-0225-C), `Sigil` not memoized and `SigilTile` not memoized
  (F-0225-D, two), the import back in `game.css` (F-0225-E), `TableContexts` back (F-0225-F). The
  game spec, run against a page built with the strip drawn only for two sigils or more, fails:
  "the strip came with the attack", received `none`.
