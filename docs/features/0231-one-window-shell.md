# 0231 — One window shell: every game window drawn by `WindowShell`

**Status:** **Approved by the owner 2026-12-17 (by prompt; Phase 12 Decision 99, the second deep
dive's finding 4).** **Built (on main), released in 1.110.0.**
**Follows:** spec 0171 (one window look), spec 0173 (one placement for every pointing window),
spec 0222 (Tab held inside the open window; the window helpers written once, `windowParts.tsx`),
spec 0224 (every window in the catalog), and the second deep dive
(`local/notes/phase-12/deep-dive-2/REPORT.md`, on the owner's PC: finding 4, the windows built by
hand).
**Comes before:** Decision 101 (the game's hover note on its 28 controls) and Decision 102 (one
button look on every page and in the game chat). Neither is built here; the shell's button,
`WindowButton`, is where both attach.
*(2026-12-22, a documentation check: the status list (`StatusTray.tsx`, `StatusList`, and its
Close) was removed by spec 0250 (the player plate, 1.112.0); the frame name `status` is still in
`GameWindow.tsx`'s `FRAMES`.)*

## Why

The question windows were drawn by two frames, the bubble that points at its card and the tray
(`GameWindow.tsx`), and each frame drew its own head, Peek, Tab hold and buttons. The second deep
dive found twelve more windows that copied that markup by hand -- the away and pause windows, the
two game-over windows, the action pop-up, the close-ups, the zone viewer, the game menu, the
opening hand, the status list and the reports column -- each with its own frame classes, its own
`role="dialog"`, its own `useHoldsFocus`, its own Peek, its own Escape. Copies drift: a window
that forgets one of them loses Tab or Peek without anyone seeing. Decision 99: "every game window
is built from one shell ... nothing visible changes".

## What the player sees

Nothing. `/dev/catalog?all=1` (every window's catalog entry, each shot on its own as well) and 23
`/dev/board` pages are pixel-identical before and after, and every element's computed style is
equal (below).

## What changed behind the scenes

### 1. The shell (`frontend/src/battlefield/GameWindow.tsx`)

- **`WindowShell`** draws one window: its frame (`frame=`, one of the `FRAMES` list), its role
  (`dialog`; `alert` for the away and pause windows; `region` for the reports column, which is
  not a dialog), its label, Peek (it fades with Space or the Peek button; `peek={false}` for the
  two game-over windows, which stay while Space is held, as before), Tab held inside
  (`holds="window"`, or `"closeUp"` for the close-ups and the away window, which hold it first;
  `"none"` for the reports column, as before), Escape at its place in `ESCAPE_ORDER`, a close-up's
  backdrop and click-away, the pointer, and the placement beside its card (spec 0173's
  `placeWindow`, the far marks and the notch).
- **`FRAMES`** lists the twelve frames by name: `bubble`, `tray`, `away`, `pause`, `popup`,
  `closeUp`, `zone`, `over`, `spectatorOver`, `opening`, `status`, `reports`.
- **The parts:** `WindowHead` (picture, kicker, title), `WindowKicker` (the tray's kicker and
  title), `WindowActions` (the button row with the Peek hint) and **`WindowButton`** -- one
  window button, `type="button"`, its look named by a word: `main`, `quiet`, `decline` or `plain`.
  Decision 101's hover note and Decision 102's page button look attach to `WindowButton` alone.
- `Bubble` and `Tray` are drawn by the shell, so every question window is.

### 2. The windows moved onto the shell (11, and the 2 frames)

| Window | File | Frame |
|---|---|---|
| Away | `AwayWindow.tsx` | `away` |
| Pause | `pause.tsx` | `pause` |
| Game over | `GameScreen.tsx` `ResultBanner` | `over` |
| Spectator's game over | `GameScreen.tsx` `SpectatorOver` | `spectatorOver` |
| Action pop-up | `GameScreen.tsx` `ActionPopup` | `popup` |
| Close-up (a card) | `GameScreen.tsx` `Inspect` | `closeUp` |
| Close-up (on the stack) | `GameScreen.tsx` `StackInspect` | `closeUp` |
| Zone viewer | `GameScreen.tsx` `ZoneViewer` | `zone` |
| Opening hand | `OpeningHand.tsx` | `opening` |
| Status list | `StatusTray.tsx` `StatusList` | `status` |
| Reports column | `RevealTray.tsx` | `reports` |

Every window drawn by `Bubble` or `Tray` (the question windows in `QuestionWindows.tsx`,
`TriggerWindows.tsx`, `CardTrays.tsx`, `DiceWindows.tsx`, `DealWindow.tsx` and the rest) is on the
shell through its frame. **43 hand-written window buttons** became `WindowButton` (30 in the
question windows, 7 on the game screen, the away window's 2, the pause window's, the status list's
Close, the reports column's Close and the Peek button).

**Not moved: the game menu** (`GameMenu`, `gs-dock-menu`). It is a menu of buttons, with no title,
footer or Peek; drawing it as a window would add a Tab hold and a Peek fade it never had, which
changes how it behaves.

### 3. The catalog sees every window

`catalogWindows.test.ts` (spec 0224) found a window only as an exported function drawing `<Tray`
or `<Bubble`, so it missed the hand-built ones. It now also finds a function that draws
`<WindowShell`, exported or not, and names the eleven above. Part 1 of this spec gave the eight
that had no catalog entry one each (`win-away`, `win-pause`, `win-game-over`,
`win-spectator-over`, `win-action-popup`, `win-zone-viewer`, `win-opening-hand`,
`win-status-list`), each a row of the compliance matrix (29 of 29 window entries meet their
standard).

### 4. The gate (`ci/check-windows.mjs`, AGENTS UI-016)

In `frontend/src/battlefield` (tests, `Dev*Page`s and `catalog/` aside), outside
`GameWindow.tsx`, it fails:

- a frame class (any class in `FRAMES`) or one of the shell's parts (`gs-win-btn` and its looks,
  `gs-win-peek`, `gs-win-head`, `gs-win-words`, `gs-win-title`, `gs-win-actions`, `gs-backdrop`,
  `gs-bubble-pointer`, `gs-peek-foot` ...) written in a string -- a className, a template or a
  variable; a selector that reads one (`".gs-win"`) passes;
- a hand-written `role="dialog"` or `"alertdialog"`, or `aria-modal`;
- a call of `useHoldsFocus`, `usePeek`, `useMeasuredHeight` or `placeWindow`, or `<FarMarks`.

And it holds the shell to its job: `WindowShell` draws `FRAMES[frame]`, calls `usePeek`,
`useHoldsFocus`, `useKeyOwner("Escape", ...)` and `placeWindow`; `Bubble` and `Tray` draw
`<WindowShell`; every frame in `FRAMES` is drawn by some window. Self-test: 27 cases (14 planted
faults, 4 clean texts, the shell's 9). **Bite check:** run over the tree before this spec
(a99ca97b, `--root`), it reports **158 faults** in 12 files (the away window 18, the game screen
48, the trigger windows 21, the pause window 17, the card trays 14 ...); over this tree, 0.
*(2026-12-21, a documentation check: spec 0238 widened this gate to a role kept in a constant,
`<dialog>` and the shared pieces outside `battlefield/`; its self-test is now 40 cases.)*

## Rules and boundaries

- **Presentation only, and nothing drawn changes.** No choice, timing, cost, target, zone or
  hidden-information outcome; no server, worker or engine change; no new colour (UI-010), layer
  (UI-009), word (UI-011) or motion (UI-013).
- Behaviour kept exactly: which windows hold Tab, which fade with Peek, which close with Escape
  and at what place in the order, and where each sits.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0231-A | each of 13 windows, drawn as its catalog entry draws it (the bubble and tray directly), has its frame and role; holds Tab inside (Tab from outside goes into it) except the reports column; fades with Peek except the two game-over windows; every frame in `FRAMES` is one of them | `frontend/src/battlefield/fixes0231.test.tsx` |
| F-0231-B | the shell's Escape closes a close-up, a backdrop click closes it, a click inside does not; a pointing window is placed beside its card with its side, step and pointer | `fixes0231.test.tsx` |
| F-0231-C | `WindowButton` draws `gs-win-btn` and its look's class, always `type="button"` | `fixes0231.test.tsx` |
| Catalog | every window drawn by `<WindowShell`, `<Tray` or `<Bubble` has a catalog entry (the eleven named) | `catalog/catalogWindows.test.ts` |
| Gate | `node ci/check-windows.mjs --self-test && node ci/check-windows.mjs` in CI's checks job; 158 faults on the old tree | `ci/check-windows.mjs` |
| Pixels | `/dev/catalog?all=1` (10 families, and each of the 29 window entries and 4 button entries shot alone) and 23 `/dev/board` pages at 1920 x 1080, at rest and with every animation paused at 150 ms and 600 ms: 132 of 132 pictures identical before and after; every element's computed style equal in all 24 style files | `local/notes/phase-12/shots/0231/` (`diff.txt`; the two "before" runs: `diff-before-twice.txt`) |
| Real game | ten real-click two-browser games on stack E built from this tree, all passing: `match-away` (the away window), `match-closeup` (the close-up, Turn over), `match-status-list` (the status list; Space and Peek fade every window), `match-card-trays` (order, rows, hidden zone, split, piles), `match-opening-hand` (play or draw, the mulligan), `match-quiet-windows` (a target bubble, the reports column), `match-concede` (the game menu, game over); 34 shots, each looked at | `local/notes/phase-12/shots/0231/game/` (`game*.log` beside it) |

## As built (2026-12-18)

- **Part 1** (34b96aa4): the eight catalog entries and matrix rows, so the "before" pictures hold
  every window.
- **Part 2**: the shell, the moves, the gate, the tests and these records.
- **Evidence method.** Stack E built from 34b96aa4, captured twice (132 of 132 identical: no
  noise), rebuilt from part 2's tree and captured again: 132 of 132 identical, every computed
  style equal.
- Class order inside a window's `class` attribute changed in places (the opening hand's
  `gs-opening gs-opening-closing gs-win-peek`): no rule reads the order, and the pixels agree.

## Not done

- Decisions 101 and 102 (the hover note; one button look on the pages and in the game chat): the
  next specs. `WindowButton` is the one place they change in the game's windows.
- The game menu stays a menu (above).

*(2026-12-22, a documentation check: since spec 0260 item 4 (Decision 125) the shell writes no `role` or `aria-modal`
either; `ci/check-windows.mjs` still fails a hand-written one, and its `ALLOW` list is empty.)*
