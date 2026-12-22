# 0131 — eslint-plugin-react-hooks 7, the 13 real minor React risks, and the "Yes to all" blink

**Status:** **Approved by the owner 2026-12-02 (by prompt)**; built 2026-12-02 (As built, at the end). Follows spec 0130 step 7, which held `eslint-plugin-react-hooks` at 5.2.0 for this decision. *(2026-12-22, a documentation check: released in 1.79.0.)*
**Owner decisions** (2026-12-02, by prompt), verbatim as given:

1. **"Fix the 13 + newest checker"**: take `eslint-plugin-react-hooks` 7.1.1 (the newest) with only the two rules 5.x had, and fix the 13 real minor risks the study found. The React Compiler is not adopted.
2. **"Yes, fix it with the 13"**: the "Yes to all" blink (ROADMAP's open flake row for `match-many-triggers.spec.ts`) is fixed in the page in the same spec, and that test made strict.

## Why

Spec 0130 step 7 found that `eslint-plugin-react-hooks` 7.x turns on the React Compiler's rules in `recommended`, and that they report **686 errors** on this code. A study (2026-12-02, RUN, on a scratch copy of 5616de49, nothing of it kept) classified every one and tried the Compiler itself:

- **647 deliberate** (group a): 588 ref reads during render (the "latest value" pattern, and the Phase 10 motion bookkeeping in `GameScreen.tsx` and `Board.tsx` that keeps every card from jumping), 35 state sets in effects, 19 clock reads used as marks, 5 mutations. They are how the code is meant to work, not faults.
- **26 harmless** (group b): functions used before their declaration that run later, memo lists only the Compiler cares about, clocks used as ids, data loads started in an effect.
- **13 real minor risks** (group c): a value one paint stale, or a second render nobody needed. Listed below, each fixed.
- **The Compiler itself** (RUN): it compiles the small pages, but **skips `GameScreen` and `Board`** (the refs it cannot reason about), which is where the game's time goes. In the real game (`match-speed.spec.ts`, two runs each with and without it, 1x and 4x CPU) the page's JavaScript per second moved within the spread of two runs (1x cast 24.1 and 24.6 ms/s without, 20.8 and 27.3 with; combat 32 and 31 without, 27 and 29.4 with). Reworking the game screen and board so it could compile them is about **8-15 days** for at most **about 25% less JavaScript per update**, with the motion bookkeeping at risk.

So the Compiler is not adopted (owner decision 1), and its rules stay off: with them on, the 647 deliberate patterns would each need a silencing comment or a rework. The two rules 5.x had (`rules-of-hooks`, `exhaustive-deps`) keep their severities.

## What a player notices

Almost nothing, which is the point: each risk was a one-paint or one-render matter.

- **"Yes to all"** (the one a player could catch): Alice has seven Boggart Shenanigans triggers and clicks "Yes to all seven". Before, as the page answered the last copy itself, a "Use Boggart Shenanigans's triggered ability? No / Yes" bubble flashed for a few ms for a question already answered yes. Now no window is drawn for any copy the page answers.
- The lobby's and the chat's "Pat, away for three minutes" (read aloud, and on the picture's hover) moves on with the clock; before, the chat's stayed at three until something else redrew it. The Hall's "Trophies are handed out in three hours" and the belt's countdown likewise.
- On a phone, following a link from the folded menu: the new page is drawn with the menu closed from its first paint (it was drawn open once).
- "Spectate another game": the new room's loading ring from its first paint, never the last room's game once more.
- In a game: a new question is never drawn with the last question's list open, card selected, actions offered, "Naming …" line, cards lit or "Same target for all" unticked; a discard's picks never stay marked after it; a spell held for a look is never drawn once the table starts catching up.

## Scope

In:

1. **`eslint-plugin-react-hooks` 5.2.0 → 7.1.1** (`frontend/package.json`, the lock file; npm, approved). `frontend/eslint.config.js` names the two rules instead of spreading `recommended`: `react-hooks/rules-of-hooks` error, `react-hooks/exhaustive-deps` warn (5.2.0's `recommended`, unchanged; `--max-warnings=0` in the gates, as before). The Compiler's rules are not turned on.
2. **The 13** (file, symbol; what the study's row says at 5616de49):

| # | Where | Before | Now |
| --- | --- | --- | --- |
| 1 | `battlefield/GameScreen.tsx` `selected`, `offer`, `listOpen` (the "A new question … clears what the last one had picked" effect) | cleared by an effect: question B drawn once with A's list open, card selected, actions offered; then a second render | `useQuestionState` (new `battlefield/questionState.ts`): kept with the question's `decisionId`, read empty under any other from B's first render; nothing to clear |
| 2 | `GameScreen.tsx` `lit` (W-17, cards lit while a sector or sprocket choice is pointed at) | cleared by an effect a render late | `useQuestionState` with the constant `NONE_LIT` |
| 3 | `GameScreen.tsx` `naming` (W-12, "Naming Grizzly Bears…") | cleared by an effect a render late | `useQuestionState` |
| 4 | `GameScreen.tsx` `sameTarget` ("Same target for all") | re-ticked by an effect when a first copy arrived: drawn unticked once | `useQuestionState(asking, true)`: ticked for each new question from its first render (it is only read on a first copy) |
| 5 | `GameScreen.tsx` `discardPick` (spec 0061) | picks cleared or trimmed by an effect: drawn picked once after the discard ended | what is drawn is worked out from the discard on screen (`discardPick` from `discardPicked`); the effect only tidies what is kept |
| 6 | `GameScreen.tsx` `heldPicks` (spec 0070 pay marks) | no stale paint (the question's own marks are read while it is unanswered), but "none" was a new `Map` each time, so an empty-to-empty set rendered again, and the second render handed the board a new marks object | "none" is always `payPicks.ts` `NO_MARKS`; the question's marks (`askedMarks`) are made once per question and are what is held |
| 7 | `GameScreen.tsx` `held` while catching up (`shownBoard`) | a spell held for a look was drawn once more when a catch-up began | `shownBoard` never draws `held` while `catching` (as it already did not while asked); the effect still drops it |
| 8 | `GameScreen.tsx` `held` while asked | no stale paint (`shownBoard` already skipped `held` while asked); the effect drops the hold, a render only when a hold is cut short | unchanged, checked: the drop is what keeps the old hold from coming back after the answer |
| 9 | `LobbyPage.tsx` `YourRoom`, a seat's picture | `Date.now()` while drawing | the room's own `now` (its 15 s clock, which already redrew the seat): the seat's "away" and the room's "closes in" read one clock |
| 10 | `LobbyChat.tsx` `ChatPanel`, each line's picture | `Date.now()` while drawing, with no clock: "away for three minutes" stayed until something redrew the chat | `useMinute()` (moved from `LobbyPage.tsx` to `useMinute.ts`, unchanged: every 15 s while the tab is shown) |
| 11 | `HallPage.tsx` `HallPage` | `Date.now()` while drawing, no clock | `useMinute()` |
| 12 | `shell/Shell.tsx` `Header`, the phone menu | closed by an effect after the new page was drawn | closed while the new page is drawn (`menuPage`: React's "adjust state when a prop changes", a render-time reset in this small component, no commit in between) |
| 13 | `WatchPage.tsx` `WatchPage`, another room | the last room's game cleared by an effect after the new address was drawn | cleared while the new room is drawn (`shownRoom`, the same pattern) |

3. **The "Yes to all" blink** (`GameScreen.tsx` `copyAnswered`). After "Yes to all", the page answers the other copies itself (`triggers.ts` `autoAnswer`, counted off by `afterAuto`). The question stays the game's current one until the server takes the answer (DECISION_ACCEPTED, §6.132), and on the last copy the count is then 0, so `autoAnswer` said null, `answeredForYou` was false, and `questionWindow` drew the yes/no bubble for a question already answered yes. The page now notes the `decisionId` it answered itself; while that question awaits its receipt (`game.awaiting`) it counts as answered for you, so no window is drawn. The next question (another id) is not covered by it, and a refusal (which clears `awaiting`) shows the window again, so it is never a dead end (UI-004).
4. **`e2e/match-many-triggers.spec.ts` made strict.** From the click on "Yes to all", the page's own watcher (`watchBoggartWindows`) notes every Boggart Shenanigans yes window drawn, each animation frame and as it is put in (MutationObserver records, so one drawn and gone between two frames is caught); the window clicked is allowed until it goes. The loop fails at once on any, with what was drawn, and so does the end. `bubbleCard` no longer waits 60 s on a window gone a moment later.

Out (and why):

- **The Compiler's rules and the Compiler** (owner decision 1, the study above).
- **The same blink after the page's other auto-answers** (found reading `answeredForYou`, not seen): the trigger order queue (`orderQueue`), the mode queue (`modeQueue`), the opening hand queue (`openingQueue`) and the combat plan count down the same way, so the last answer they give could draw its window for a few ms too. Not changed here: the opening window's look on its last answer is Phase 10's (spec 0089), and none was asked for. Trigger to revisit: a test or a player sees a tray or window flash after the page answered it (the same `copyAnswered` note would cover it).
- **`held`'s drop render** (row 8): kept; it renders only when a spell's hold is cut short by a question or a catch-up.

## Rules and boundaries

- **The Phase 10 motion bookkeeping is not touched**: no ref read or write during render was changed, added or moved. The game screen's fixes add no render-time state change (rows 1-7 read state keyed by the question; only the small `Header` and `WatchPage` use a render-time reset).
- **No extra render**: `useQuestionState`'s set renders nothing when what is drawn does not change, its clear on "no question" renders nothing when nothing is kept, and `match-speed.spec.ts`'s re-renders per update stay as they were (As built).
- **No player words change.** No "Forge".
- **ESC/PHASE**: no rule in AGENTS.md changes; the approved-specs line gets 0131.

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0131-A | Question A's "List choices" opened; question B: every commit of B, the first included, has it closed | `fixes0131screen.test.tsx` (real game screen, every commit recorded) |
| F-0131-B | "Same target for all" unticked on one batch's first copy; the next batch's first copy is ticked from its first commit | `fixes0131screen.test.tsx` |
| F-0131-C | "Naming Grizzly Bears…" on name question A is never drawn on question B | `fixes0131screen.test.tsx` |
| F-0131-D | A picked discard card is not drawn picked in any commit after the question is cleared | `fixes0131screen.test.tsx` |
| F-0131-E | `useQuestionState`: empty under a new question from its first render; dropped when the question goes; a set that changes nothing renders nothing | `questionState.test.tsx` |
| F-0131-F | Three Boggart copies, "Yes to all three": in no commit is a Boggart yes window drawn for the two the page answers; the next question is the player's again | `fixes0131screen.test.tsx` |
| F-0131-G | A spell held for a look; a stall's late board starts a catch-up: the held board is drawn in no commit after | `fixes0131screen.test.tsx` |
| F-0131-H | The chat's "Pat, away for three minutes" says five two minutes on | `fixes0131pages.test.tsx` |
| F-0131-I | The Hall's "three hours" says two hours two minutes on | `fixes0131pages.test.tsx` |
| F-0131-J | The phone menu open; Deck Depot clicked: never drawn open after | `fixes0131pages.test.tsx` |
| F-0131-K | Watching room A's game; room B: A's game is drawn in no commit after | `fixes0131pages.test.tsx` |
| F-0131-L | The real game: seven Goblins die, "Yes to all", and the watcher in the page sees no Boggart yes window, 3 of 3 at CI speed | `match-many-triggers.spec.ts`, stack B |
| F-0131-M | The page JavaScript and re-renders per update the same or better | `match-speed.spec.ts` (1x), stack B |
| F-0131-N | eslint 7.1.1 with the two rules passes with no warning | gates |

Each test is bitten (TEST-004): the old code put back (the effect, `Date.now()`, the blink's line), the test fails, with the stale frame it saw.

## Decisions for the owner

None open.

## As built

Built 2026-12-02 on branch `react-fixes` (from 5616de49).

**The checker (RUN).** `eslint-plugin-react-hooks` 7.1.1 from npm (its new dependencies come with it: `@babel/core`, `@babel/parser`, `hermes-parser`, `zod`, `zod-validation-error`); `eslint.config.js` names `react-hooks/rules-of-hooks` (error) and `react-hooks/exhaustive-deps` (warn). `npx eslint . --max-warnings=0` passes. 7.1.1's `exhaustive-deps` asked for the new `useQuestionState` setters in the callbacks that use them (it only knows `useState`'s setters are stable); they are listed, and are stable, so no callback changes identity.

**How "one paint" was tested (RUN).** The tests record every commit React makes: a `Profiler`'s `onRender` runs as each commit lands, the page already changed, and reads what is drawn then. A Profiler above the routes is not told of a navigation (it is passed by; only the routes under it draw again), so the page tests add a probe that reads the page in a layout effect on each location. Every one of the 13 rows is one of: tested on the real component (rows 1-5, 7, 10, 11, 12, 13, and `useQuestionState` itself for rows 1-4), or checked by reading (row 6: no stale paint existed; its extra render shares one flush with the other effects of a new question, so on the screen it is not a commit of its own, 2 commits per new question both before and after; row 8: unchanged; row 9: the seat was already redrawn by the room's clock, so what a player sees within 15 s is the same, and no test can tell the two apart).

**Bites (RUN, TEST-004)**, each the old code put back, then restored:

| Test | Old code put back | Failed with |
| --- | --- | --- |
| F-0131-A | `listOpen` as `useState` + the clearing effect | commits `["true", "false"]`: B drawn once with A's list open |
| F-0131-B | `sameTarget` as `useState` + the re-ticking effect | `[false, true]`: unticked for one commit |
| F-0131-C | `naming` as `useState` + the clearing effect | `[true, false]`: "Naming Grizzly Bears…" on B once |
| F-0131-D | the hand drawn from the kept picks (`discardPicked`) | `[1, 0]`: picked once after the discard was cleared |
| F-0131-E | the clear on "no question" off; the keying off | "Set{ 'card:1' }" after the question went; `['card:5']` on B's first render |
| F-0131-F | the `copyAnswered` line out of `answeredForYou` | "copy with 1 left: a yes window was drawn", commits `[0, 0, 0, 0, 1]` |
| F-0131-G | `shownBoard` without `!catching` | the held board drawn once after the catch-up began |
| F-0131-H | `ChatPanel` with `Date.now()` and no clock | "Pat, away for five minutes" not found (still three) |
| F-0131-I | `HallPage` with `Date.now()` | "three hours" two minutes on |
| F-0131-J | the menu closed by the old effect | commits `["true", "false"]` |
| F-0131-K | the room reset in the old effect | commits `["m-a", "none", "m-b"]`: room A's game under room B once |

vitest: **2,058 tests, 0 failures** (2,045 before; 13 new).

**The strict browser test bites (RUN, stack B).** The image rebuilt with the page fix taken out (`copyAnswered` never matching; the source restored at once after the build): `match-many-triggers.spec.ts` at CI speed **failed 2 of 2**, "a Boggart Shenanigans yes window was drawn after Yes to all", the watcher's notes `[{"how":"added", "from":"Boggart Shenanigans"}, {"how":"frame", ...}]` both times: the bubble put in and seen on the next frame, 5-6 ms apart. With the fix it passed 3 of 3 (below).

**Re-renders per game update (RUN, `match-speed.spec.ts` 1x, stack B, two runs; GameScreen / a plate).** Before: the study's two runs on this PC of 5616de49, 2026-12-02 (`compiler-study`, baseline). Same or better everywhere; idle renders and repaints 0, both tests passed.

| Moment | Before (two runs) | After (two runs) |
| --- | --- | --- |
| hover (renders/s) | 18.9; 19.4 | 20; 20.1 |
| cast | 1.1 / 0.4; 0.9 / 0.4 | 0.8 / 0.3; 0.9 / 0.4 |
| combat | 0.8 / 0.3; 0.9 / 0.4 | 0.8 / 0.4; 0.9 / 0.4 |
| end | 1.4 / 0.8; 1.2 / 0.7 | 1.0 / 0.7; 1.0 / 0.7 |
| page JS (cast; combat, ms/s) | 24.1, 24.6; 32, 31 | 27.4, 25.6; 28.2, 31.1 |

**Browser specs on stack B (RUN, 127.0.0.1:8081, built from this branch).** `match-many-triggers.spec.ts` (strict) **3 of 3 passed at CI speed** (`ci/ci-speed.mjs --alone`, CPU 4x): each time four Boggart copies, one click on "Yes to all four", Pat's life 20 to 16, and the watcher in the page saw **no** Boggart yes window (`[]`); the act button's words went "Putting triggers on the stack" / "Resolving" with no "Your answer" between copies (the React 18 CI logs had one there). `match.spec.ts`, `lobby.spec.ts`, `battlefield.spec.ts`, one worker: **24 passed, 1 skipped** (`match.spec.ts`'s `fixme`, as on main). `match-speed.spec.ts` 1x twice, above.

**Seen (RUN, TEST-011).** `test-results/seen/yes-to-all.png`: the bubble "Boggart Shenanigans: four copies on the stack · Use Boggart Shenanigans's triggered ability? · At Pat · No / Just this one / Yes to all four", the act button "Your answer". `after-yes-to-all.png`: no window on the table, Pat at 16 with "−1", the last trigger resolving in the middle, the act button "Passing".

**Gates (RUN, on 1dc6da4c with these documents).** Every step PASS: worker tests forward and reversed; server ktlint + detekt + tests; `npm ci`, tsc (app and e2e), eslint (`--max-warnings=0`), prettier, vitest, vite build, doc refs, check-deltas, as-sent traces, test switch.
