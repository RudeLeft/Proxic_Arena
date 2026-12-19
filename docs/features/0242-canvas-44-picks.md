# 0242 — Canvas 44's picks

**Status:** **Approved by the owner 2026-12-18 (by prompt; Phase 12 Decision 105).** **Part 1 built
(on main), not released.** Part 2 (Rainbow Dash's coolness, Opposition Agent's two messages) waits
for spec 0236, which changes the same worker code.
**Follows:** Canvas 44 (`local/notes/phase-12/canvases/canvas-44-gate-9-choices/`, on the owner's
PC); spec 0231 (one window shell); spec 0234 (one hover note, one button look); spec 0120 (the
paused game); spec 0171 (one colour list).
Part 1 is the page only: no server, worker or engine change.

Not here, because the owner asked about them and they went back to him: S3 (cancelling a fetch
land), S7 (votes) and S8 (Zilortha's numbers).

## Part 1: what the player sees

| Pick | Was | Now |
|---|---|---|
| **S1 A** the plate | The Champion's Belt was a fourth line: the name sat on the plate's top edge, and above it with "Dropped" | The cards in hand (a cards picture and the number; pointing at it says "7 cards in hand.") and the Belt share one line. While the game is paused "Dropped" or "Away 12 min" stands where this turn's counts stood. A long name shrinks, and is never cut. The plate and the life shield keep their size |
| **S2 A** conceding | A small box of its own: Escape did nothing, Tab walked out of it | The game's window beside the gear: Escape, Enter and the gold "Keep playing" keep playing; Tab stays inside; Peek works. "Concede this game? Pat wins, and it can't be undone." / "End this match for both players? Nobody wins, and it can't be resumed." |
| **S4 A** faint words | Passed and skipped steps, zero counts, the waiting button's second line and the chat's step lines were below 4.5 to 1 | One colour with a name of its own, "quiet" |
| **S5 B** the last old buttons | Rounded tabs, a red Stop, blue links | The game's button. The open pile tab is softly tinted, never solid gold; List choices, Stop, Switch sides and the card pop-up's Look closer and Close are the plain button |

## How

- **The plate** (`SeatBlockView` in `GameScreen.tsx`, `.gs-seat-who` in `game.css`): three lines,
  never four. The pill (`AwayPill`) and the name fit themselves (`useFit`, `FitName`). Beside the
  poison ring (`gs-seat-who-near`) the counts are small and stand a little higher, and the pill is
  at most 70 units wide, so neither meets the ring.
- **The question** is `EndAsk`, a `WindowShell` bubble. Enter has an order of its own now
  (`ENTER_ORDER` in `layers.ts`: the game menu's question, then the game's window), so Enter never
  answers the question under it. A button reached by Tab keeps its own Enter.
  Concede stays in the gear while the game is paused, as before.
- **The colour** is `quiet` in `colours.ts` (`#7d8aa0`), read by name.
- **The buttons** are `WindowButton look="quiet"`; the old classes are gone.

## Differences from the canvas

- The counts' small icons and spacing with all three counts up are 1 px tighter, and they stand 3
  px higher beside the poison ring: measured as a circle, the ring just touched the tick.
- "Away 12 min" beside the poison ring is 10 px, not 12, so the ring no longer touches it (the
  canvas's own second loose end; the first, the cut name, is closed by the name's column).

## Proof

- `frontend/e2e/plate-lines.spec.ts`: the catalog's `plate-belt` entry draws the canvas's 12 cases
  and the same 12 with Bigger text; the letters, the Belt and the ring's circle are measured:
  nothing overlaps, is cut or leaves the plate, and the plate is one height in all of them.
- `frontend/src/battlefield/fixes0242.test.tsx` (the lines, the window's keys and words, the
  buttons) and `look.test.ts` F-0242 (the quiet words at 4.5 to 1 on the lightest ground behind
  them).
- `frontend/e2e/match-concede.spec.ts`: in a real game the button, Escape and Enter each keep
  playing, then Concede concedes; abandoning from the other seat.
- Every picture of `/dev/catalog?all=1` before and after, pixel for pixel in RGB with the new
  entries hidden: only the action pop-up's foot, the pile tabs, the quiet words (steps, waiting
  line), the key owners' list (one new row) and the random embers differ. The 23 `/dev/board`
  pages: identical, but for the arrows' random embers in five of them.
- One real game, two players and someone watching, by real clicks at 1920x1080: every pick
  photographed beside its canvas picture.
