# 0222 — Seven behind-the-scenes fixes: focus in windows, the pointed attacker, marks that end, the old question bar, the mana list, one copy of each helper, the dev board's caption

**Status:** **Approved by the owner 2026-12-17 (by prompt, Canvas 40 section 9, "A: fix all
seven"; Phase 12 Decision 95, S9 A).** **Built (on main), not released.** *(2026-12-18, a documentation check: released in 1.108.0.)*
*(2026-12-21, a documentation check: later specs moved three of these. Since spec 0231 (one window
shell) the Tab hold is registered once, in `GameWindow.tsx`'s shell, for every window. Since spec
0250 (the player plate) floating mana is its own line at the plate's inner edge (`PlateRows.tsx`):
`StatusTray.tsx`, its `.gs-mana-button` and the catalog's `plate-mana-button` are gone, and with the
Curse tab went its thread and `CURSE_THREAD_MS` (a Curse's light is `PlateRows.tsx`'s
`CURSE_LIGHT_MS`, through the same `useGoneAfter`). `NameSearch` was removed by spec 0226.)*
**Follows:** the findings-closure re-check (`local/notes/phase-12/gate-9/findings-round-research.md`)
and Canvas 40 section 9 (`local/notes/phase-12/canvases/canvas-40-findings/`); the Gate 2
inventory findings F-LAY-12, F-LAY-13, F-LAY-14 (`docs/history/phases/phase-12/inventory/layers-and-input.json`),
F-WIN-05, F-WIN-23 (`windows-and-messages.json`), F-SCR-03, F-SCR-07 (`on-screen.json`); spec 0170
(Standard 1: one key, one owner), spec 0171 (one window family), spec 0172 (words).

## Why

Seven small faults were still open in `docs/history/phases/phase-12/register/FINDINGS_CLOSURE.md` after Gate 9.
None changes a rule or a choice; each is the screen not doing what its standard already says.

1. **F-LAY-12.** With a window open, Tab walked out of it onto the cards and buttons behind.
2. **F-LAY-13.** The "attacker pointed at" state outlived a creature that left combat (it died,
   was bounced) while pointed at: its blockers' tethers stayed dim until the pointer moved.
3. **F-LAY-14.** Some marks went away only when their CSS animation ended (the board-wipe sweep,
   the day/night wash, the "nothing to do" note, a Curse's thread). With reduced motion, a
   background tab, or any animation that never runs, they stayed.
4. **F-WIN-05.** The old question bar (`GameScreen.tsx` `QuestionBar`) was still drawn for a
   question that "looks at" cards without a tray, a naming question without its layout, and a
   refused answer: its own Pass, its own raw hint, its own look.
5. **F-SCR-07.** Floating mana in the status tray was a plain picture: with no other status it
   could not open the status list (the list says "empties at the end of the step").
6. **F-WIN-23.** `targetName`, `Picture` and `BigCard` were written twice (question windows and
   trigger windows); "or hold Space" was hand-copied in four windows; "This choice" typed in
   four files.
7. **F-SCR-03.** On `/dev/board` the fight caption, a screen-reader line in a game, showed as a
   gold box: `DevBoardPage` did not load `shell/app.css`, where `.pa-visually-hidden` lives.

## What the player sees

**Tab stays in the window (1).** Alice's opening hand asks "Keep this hand?". She presses Tab:
the focus goes Peek, Keep, Mulligan, and back to Peek, never onto the table behind. The same in
every bubble and tray, the close-ups (a card, a stack card, a graveyard), the pause and away
windows, the status list, the result banner. A close-up or the away window over a question holds
Tab first. The chat keeps its own Tab while Alice types in it. The pointer is not held: targets
on the table can still be clicked while a window asks for them.

**A gone attacker lets go (2).** Pat points at his attacking Serra Angel; Alice's blockers'
tethers to other attackers dim. Alice kills the Angel with Lightning Bolt: the dimming ends at
once, and the next combat starts with nothing pointed at.

**Marks end in their time (3).** The "Wait for your turn to act" note by a clicked card goes
after about 2.7 s even if its fade never runs; the board-wipe flash, the dusk or dawn wash and a
Curse's thread end in their own time too (the animation, when it runs, still ends them first).

**No old bar (4).** A question that shows cards to look at (a "look at the top card" with no
tray of its own) comes in the standard tray: its cards as tiles (the ones you may pick clickable,
the rest marked chosen or just shown), Done when you may stop. Naming a card with no layout comes
in the naming window ("Name a card", the search box). A refused answer ("That was already
answered.") comes in a window with the question again. Your own move with nothing to list and
nothing to say has no window at all: the table and the act button, as before.

**Mana opens the list (5).** Alice floats two red and a green: clicking the mana in her tray
opens her status list ("Mana ... empties at the end of the step"); Esc closes it. It looks the
same as before.

**Nothing else changes (6, 7).** One `Picture`, one `BigCard`, one `targetName`, one `NO_LABEL`,
one Peek hint: the windows look as before. On `/dev/board` the fight caption is hidden, as in a
game.

## Rules and boundaries

- **Presentation only.** No choice, timing, cost, target, zone or hidden-information outcome
  changes; nothing new sent (HID-001); no server, worker or Forge change.
- **One key, one owner (spec 0170, Decision 22).** Escape and Space keep `keys.ts`'s orders; Tab
  is held by one listener (`focusHold.ts`), newest modal holder first, else the newest window.
- **Motion (UI-013).** No new motion; every lifetime is the animation's own time plus a 250 ms
  margin (`goneAfter.ts`), so the animation still ends a mark first when it runs. The new times
  are in `motion.test.ts`'s pace table.
- **Words (UI-011).** No new player words except the looking tray's tile labels ("X, can be
  chosen", "X, chosen") and its "Your answer" fallback name; `check-words.mjs` clean.
- **Colours and layers.** No new colour or layer; the mana button has no border or background of
  its own.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0222-A | Tab cycles inside the newest window and never reaches the table; with no window Tab is the browser's; the chat keeps Tab; a close-up holds Tab before the question under it; the real away window holds it | `frontend/src/battlefield/fixes0222.test.tsx` |
| F-0222-B | combat script: the pointed attacker dies, the tethers stop dimming, the next combat has nothing pointed at; `liveAimed` unit cases | the same |
| F-0222-C | the wash gone after `WASH_MS` + margin with its animation never ending (fake timers); `useGoneAfter` keeps a newer mark; the four marks use it | the same |
| F-0222-D | a looking question is the tray (pickable, chosen and shown-only tiles, a mode option, Done); naming without a layout is the naming window; a quiet move has no window and says "Your move" to a screen reader; a refused answer is a window with `role="alert"` | `frontend/src/battlefield/fixes0222screen.test.tsx` |
| F-0222-E | the mana button opens the status list, Esc closes it | `fixes0222.test.tsx` |
| F-0222-F | `Picture`, `BigCard`, `targetName`, `NO_LABEL` only in `windowParts.tsx`; the Peek hint only in `GameWindow.tsx`; "This choice" typed once | the same |
| F-0222-G | `DevBoardPage` imports `shell/app.css`, which defines `.pa-visually-hidden`, which the caption uses | the same |
| Real game | stack C, two players, ci-deck: Tab held in the opening hand window, the graveyard close-up and the status list; floating mana (alone) opens the list; the "nothing to do" note gone after ~2.8 s with its animation switched off; the old bar never drawn on either page; `match-card-name.spec.ts` green | `local/notes/phase-12/shots/0222/` |

## As built (2026-12-17)

- **1.** `focusHold.ts` (new): `useHoldsFocus(ref, modal)`; one capturing Tab listener, the newest
  modal holder first, else the newest; an empty window takes the focus itself. Registered in
  `GameWindow.tsx` (Bubble, Tray), `AwayWindow.tsx` (modal), `pause.tsx`, `OpeningHand.tsx`,
  `StatusTray.tsx` (the list), `GameScreen.tsx` (the three close-ups modal; ActionPopup,
  ResultBanner, SpectatorOver).
- **2.** `Board.tsx` `liveAimed`: the pointed attacker counts only while it is in
  `combat.attackers`; the stale state is cleared.
- **3.** `goneAfter.ts` (new) `useGoneAfter(mark, ms, clear)`, margin 250 ms; used for
  `Board.tsx`'s sweep and wash and `GameScreen.tsx`'s nothing note (`NOTHING_NOTE_MS`) and Curse
  thread (`CURSE_THREAD_MS`). The `onAnimationEnd` handlers stay.
- **4.** `GameScreen.tsx`: `QuestionBar` and `KeptQuestionBar` removed; `quietMove` and
  `noWindow` decide when no window is drawn; `QuestionWindows.tsx` `LookingWindow` (new) and
  `NameWindow`'s fallback layout; a quiet move keeps a hidden `.gs-your-move` heading for screen
  readers (and the scripted games). The looking tray's Done carries `gs-pass`, the class the
  scripted games click. `game.css`: the bar's rules removed.
- **5.** `StatusTray.tsx`: the tray's mana is a `<button class="gs-mana gs-mana-button">` with
  `aria-expanded` and a spoken label; `game.css` `.gs-mana-button` resets the button's look.
- **6.** `windowParts.tsx` (new): `NO_LABEL`, `cardOf`, `targetName`, `Picture`, `BigCard`;
  `QuestionWindows.tsx` and `TriggerWindows.tsx` import them (QuestionWindows re-exports three);
  `DiceWindows.tsx` and `GameScreen.tsx` use `NO_LABEL`; `PeekHint` (with a class) in pause,
  away and opening windows. One side effect: a trigger window's unknown face-down card now shows
  the card back and is named "a face-down card", as the question windows already did.
- **7.** `DevBoardPage.tsx` imports `../shell/app.css`.
- **Bite check** (each change put back as it was, the tests run, then restored; all caught): the
  Tab handler a no-op; the away window not registered; the raw pointed state; the wash with no
  lifetime; a looking question with no window; the old naming condition; a refusal drawn as no
  window; the mana click stopped; "This choice" typed again; the Peek hint copied back into
  `pause.tsx`; no `app.css` import.

## Not done

- `matchText.tsx` `NameSearch` is now used only by its own test (the bar was its last user); left
  for the words spec in flight (0221) to remove or keep.
- The table is not made inert behind a window: targets on it must stay clickable. Only Tab is held.

*(2026-12-22, a documentation check: the fight caption went with spec 0247; "Your move" said to a screen reader, `.pa-visually-hidden`, `role="alert"`, `aria-expanded` and the mana button's spoken label went with every other screen-reader piece in spec 0260 item 4 (Decision 125, AGENTS TEST-014); nothing on the screen changed.)*
