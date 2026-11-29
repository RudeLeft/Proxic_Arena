# Phase 11 Exit Gate

**Status: PASSED (accepted by the owner 2026-11-29) — Phase 11 is
COMPLETE.** The owner accepted it on 2026-11-29 ("I accept phase 11",
P11-O), after playing the final build, main at `f7e11475`, on the local
server. It is accepted with the items and conditions marked **NOT MET**
below still open: the owner's acceptance closes the phase; it does not
turn them into passes. The release that carries the work since 1.76.0 is
**1.77.0, not yet made**: it waits for the owner's own OK. This document
is history from here on.

**Asked again, 2026-11-29 (owner, by prompt: "Release now, rest later").**
The coordinator had reported Phase 11 as fully built; this gate found five
items never built (A7, A8, A9, A10, B8) and the targets marked NOT MET
below. Told so, the owner kept the acceptance as it is: 1.77.0 is released
now, and the five items, the missed or unmeasured targets (C3, C4, C6 /
gate 2, D2 / gate 3, E2, E4, E5, E9, F1 / gate 6b, gates 5, 6a, 7, 10) and
the eight Open flake rows go on the Phase 12 list, to be placed when
Phase 12 starts.

Phase 11 (`PHASE_11_EFFICIENCY_LOCKED.md`, locked 2026-11-19): efficiency
-- the screen redraws only what changed, the game sends only what changed,
every page loads as fast as it can, in every major browser; plus catch-up
after a stall, a hard pause while a player's connection is down, and the
Phase 10 leftovers. Its work started after 1.74.0; 1.76.0 (2026-11-25)
carried steps 1-4; everything since is on main for 1.77.0.

```text
53 items (A1-A10, B2-B9, C1-C6,      32 done, 6 closed or changed by the owner,
  D0-D7, E1-E17, F1-F4)              15 not met (5 of them never built)
13 exit-gate conditions              4 passed, 1 changed by the owner, 8 not met
                                     (most in part: the detail is below)
7 rules (P11-R1 to R7)               5 held, 2 not met
13 steps of the recommended order    11 done, 2 not finished
12 feature specs                     0117-0128, every one approved and built, on main;
                                     none released yet (1.77.0)
CI run 46230081706                   green on main at f7e11475 (every job, Firefox and
                                     WebKit included), first attempt, no flaky test
```

---

## Not met (plainly)

Each is open at acceptance; none is passed by it.

- **A7, A8, A9, A10, B8: never built** -- no spec, As built or commit; not
  dropped by the owner either (exit gate 1).
- **B3 / exit gate 8:** 8 rows of ROADMAP's Flakes table are still Open.
- **C3:** the glide pass is 4.3-4.6 ms per update at 4x when one card
  moves, against 2 ms.
- **C4:** tapping one land draws 18 components, against 10.
- **C6 / exit gate 2:** at 4x the worst frame is over 50 ms (cast 50.2,
  combat 83.6 once each); combat p95 met in 2 of 3 runs.
- **D2 / exit gate 3:** permessage-deflate through the live site's proxy
  (Cloudflare, the Unraid box) was never checked and recorded.
- **E2:** on slow 4G a real avatar comes 1.1 s (Chromium) / 0.5 s (WebKit)
  after the Hall's row on a first in-app visit and after usable cold,
  against 100 ms and 300 ms.
- **E4:** the lobby's first visit is 213 KB (target 200) and the game
  page's about 650 KB (target 500); no brotli.
- **E5:** cold on slow 4G, Status in Chromium 2,758 ms and the room in
  WebKit 2,138 ms (later 2,206), against 2.0 s; sign-in cold 1,082 ms
  against 800.
- **E9:** sign-in's server time on the Unraid box (target ≤ 300 ms) was
  never measured and recorded; locally it is 108-124 ms.
- **F1 / exit gate 6b:** CI's Firefox and WebKit job runs and is green,
  but it is `continue-on-error` and not in `publish`'s needs, so it is not
  the gate; its "one short game" is started and loaded, never played to
  its end.
- **Exit gate 5:** the throttled link and the two drops are proven, but in
  separate browser tests, never as the one game the gate names.
- **Exit gate 6a:** the Firefox loading numbers are printed by CI, one run,
  never taken as medians of 3 against the targets; the targets named
  above (E2, E4, E5) are short; in a hidden tab Admin's two timers still
  fire (reading nothing) and a question's answer window keeps its clock.
- **Exit gate 6b:** the brand check by hand was done (F2), with no
  versions recorded.
- **Exit gate 7:** four runs in a row on main are green on the first
  attempt with no flaky test, not five.
- **Exit gate 10:** the owner accepted; the parts the gate also names (the
  release, a poor connection, every page on the live site in Chrome and in
  Firefox) are not recorded. He played the final build on the local
  server, before 1.77.0.
- **P11-R3:** the 8 Open flakes have no cause found yet. **P11-R6:** no
  Firefox medians; "poor with compression on" never run; the loading kit
  enforces nothing.

---

## The exit-gate conditions

The paper's "Exit gate", condition by condition.

| # | Condition | Result | Evidence |
|---|---|---|---|
| 1 | Every item decided and built, each with its As built; only the owner drops one | **NOT MET** | 48 of 53 items decided and built or closed by the owner (the items below). A7, A8, A9, A10 and B8 have no spec, As built or commit; the owner has not dropped them |
| 2 | Redraw targets (C1's harness, fixed machine, 3 runs, 1x and 4x) | **NOT MET**, in part | by target, below |
| 3 | Network targets (D1's measure) | **NOT MET**, in part | by target, below |
| 4 | Hidden information holds (P11-R4): rebuild-and-compare and the hidden checks in CI, every Lab and browser game, both seats and spectators | **PASSED** | `scripts/check-deltas.py` in CI's Lab jobs replays every seat's stream and the public one, then every hidden check over the rebuilt boards (432 traces, the same counts: spec 0117); every browser game checks each delta's `whole` against the page's rebuild (`DELTA_MISMATCH`, `watchDeltas`); CI turns spectator deltas on (`docker-compose.ci.yml`); 0119's resumes (369 in three Lab scenarios) rebuilt equal. `check-hidden-information.py` added to the list (owner 2026-11-25, "Add it"). Green in CI run 46230081706 |
| 5 | Slow and patchy links: a game on about 1 Mbit/s, 300 ms, two drops, finishes; both pages back on the server's board after each; a forced resync recovers; the other player never slows | **NOT MET** as written; each part proven in its own test | `match-slow-link` (spec 0119): a real game with the guest on the poor link (1 Mbit/s, 300 ms, one 3 s stall) and a second tab that stops reading; both pages end on the server's board exactly, the host's slowest reply 18 ms. `match-pause` (0120): a silent drop and a clean close in one game, each followed by catch-up and the server's board -- on a plain relay, not the poor link. `match-deltas`: a dropped delta asks for the whole board. `match-catchup`: a stall replayed. The one game the gate names (poor link and two drops together, F-0119-F) was not built |
| 6 | The jump check passes on every Lab game at the release | **CHANGED BY THE OWNER** | Not run in full. Owner 2026-11-21: targeted checks only, never the full run (`docs/features/0119-p11-d6-slow-links-and-catch-up.md`, "owner rule: never the full run"); owner again 2026-11-29: targeted checks only. Each look-changing or motion-touching item ran the jump check over C3's 30 chosen Lab traces, both seats: C3/C4, C2, C5, D3, D4 and 0119, each report identical to the one before (the known flags only) |
| 6a | Loading targets, every page, in Chromium, Firefox and WebKit, medians of 3 | **NOT MET**, in part | by target, below |
| 6b | Every major browser: CI's smoke set and E1's subset green on Firefox and WebKit; F2 on each brand with versions; the support list in AGENTS | **NOT MET**, in part | The support list is AGENTS UI-007 (F4). CI's `engines` job (Firefox, WebKit: the loading measure on the local and slow-4G links, `hidden-tab`, `match-webp-pictures`) is green in run 46230081706, but `continue-on-error` and outside `publish`'s needs, and its game is started and loaded, not played to its end (F1). F2: done by the owner by hand 2026-11-29 in Chrome, Edge, Firefox, Brave, Opera and Vivaldi, "they all seem to work properly"; no versions or per-item results recorded; no Safari (no Mac or iPhone, owner 2026-11-28, so the gate's "if the owner has one" does not apply) |
| 6c | Engine allowance: WebKit on Windows gets 3x on the local-only targets; a target still missed after E2-E8 is raised for the owner, never loosened | **PASSED** (applied) | WebKit's two first visits over 300 ms (Admin 368, Hall 382 ms, quiet 3-run measure on a3aa4020) were raised and the owner accepted the exception 2026-11-25 ("Accept the exception"); nothing was loosened. Firefox was never measured against the targets (6a) |
| 7 | CI green 5 times in a row on main, each a different pushed commit, first attempt, no re-run, no flaky test (owner 2026-11-28, "Sweep + one logged retry"); each Lab second game listed | **NOT MET**: 4 in a row | Runs 46223345611 (5dc5f9af), 46224505619 (6ceaedd6), 46225539454 (b8446264), 46230081706 (f7e11475): green, attempt 1, no flaky-test warning. The run before, 46217707380 (59d2cbff), was green only after two retries (`kept-data` and `match-numbers`, listed as flaky), so it does not count and ends the streak; before it, 46216319837 green and 46214730647 cancelled. The Lab's second games were not listed |
| 8 | Flakes table: no Open row | **NOT MET**: 8 Open rows | B3, below |
| 9 | Gates in CI: `tsc -p tsconfig.e2e.json`; the four Lab scripts run or retired | **PASSED** | B5: `ci.yml`'s checks job runs `npx tsc -p tsconfig.e2e.json --noEmit`. B4: `check-hidden-information.py`, `check-card-owner.py`, `check-semantic-choices.py` in CI (self-tests and the Lab list), `check-x-announcement.py` retired as a duplicate (247212b9) |
| 10 | The owner plays the release, at least once on a poor connection, clicks through every page live in Chrome and Firefox, and accepts (P11-O) | **PASSED** (accepted) -- its details not recorded | Accepted 2026-11-29, "I accept phase 11", after playing main at f7e11475 on the local server. Not recorded: a game on a poor connection, and every page on the live site in Chrome and Firefox (the live site runs 1.76.0; 1.77.0 is not made) |

### Exit gate 2, redraw, by target

| Target | Result | Evidence |
|---|---|---|
| Tapping one land ≤ 10 component renders | **NOT MET** | 63 before C4, 18 after (C3/C4 As built; the same 18 in C6's replayed table) |
| ... and a repaint within that land and its plate | **PASSED** on C1's 40-a-side table | C5: 1.9 / 3.7 thousand px outside the land's box at 10 / 40 a side (its lift shadow's corners); at 100 a side 28 thousand px outside, the neighbours re-spacing (an approved move) |
| GameScreen ≤ 1 render per update | **PASSED** on the replayed table | 1 (C4); the real game counts per message, 0.76-1.3, with the page's own state changes in it |
| Plates 0 renders when unchanged | **PASSED** | 0 on the replayed table (C4) |
| Glide pass ≤ 2 ms at 4x when one card moves | **NOT MET** | 4.3-4.6 ms (C3); nothing when no card moved: met |
| Idle 0 renders and 0 paints | **PASSED** | C1, C5 (with flyers too) |
| Cast and combat frames at 4x: p95 ≤ 16.8, worst ≤ 50 ms | **NOT MET** | C6 after, 3 runs: cast p95 3 of 3, combat 2 of 3 (16.9 once); worst cast 50.2 once, combat 83.6 once |
| `scriptMsPerSecond4x` cast 80, combat 70, enforced and passing | **CHANGED BY THE OWNER** | Not met (cast 86.7/45.3/80.1, combat 84.4/88.0/88.5). Owner 2026-11-25, "Work per update": retired; the 4x budget is the page's own JavaScript per update, cast 12 ms, combat 8.5 ms, enforced off CI, passing 3 runs in a row (C6 follow-up, 5b4e9e75). The game end's frame (200 ms) judged in a headed window: owner 2026-11-26, "Time it in a window", 3 headed runs in a row |

### Exit gate 3, network, by target

| Target | Result | Evidence |
|---|---|---|
| Median bytes per update per seat ≤ 10% of the full board | **PASSED** | D4 (spec 0117): 256 bytes in a real game (2.1% of D1's board), Lab 143 (all 432) / 152 (fixed 16) |
| permessage-deflate on through the production proxy | **NOT MET** (unverified) | On in our server (D2, `SocketCompression.kt`); through Cloudflare and the Unraid box: the header check was left to the owner (D2 "Owed"; CHANGELOG 1.76.0) and no result is recorded |
| History sent once | **PASSED** | D3: board bytes -13% to -25%, the hidden and jump checks unchanged |
| Messages per combat measured and reduced (D5) | **CHANGED BY THE OWNER** | Measured (D1, D0). Not reduced: D5 closed as measured, owner 2026-11-26 ("Close it"), reopened only if bundling would cut more than 10% of a combat's time or bytes |
| Server time per board not worse | **PASSED** (within the runs' spread) | D2 +0.07 ms (+3%) on one build, inside 2.05-2.41 off; D4 3.38 -> 3.88 ms, both inside their 3-run spreads (2.23-5.22, 2.50-4.38) |

### Exit gate 6a, loading, by target

Slow 4G is 150 ms and 1.6 Mbit/s. Chromium and WebKit are RUN on the
owner's PC (3 runs, medians); Firefox only in CI (one run, printed). No
target below has a Firefox median of 3, so none holds "in all three" as
written.

| Target | Result | Evidence |
|---|---|---|
| In-app revisit ≤ 100 ms, any link | **PASSED** (Chromium); WebKit within its allowance | E8: 42-51 ms slow 4G; WebKit 172-211 (≤ 300) |
| In-app first visit ≤ 300 ms, slow 4G | **CHANGED BY THE OWNER** for WebKit | Chromium 46-243 ms; WebKit Admin 368, Hall 382: the owner's exception, 2026-11-25 |
| Reload ≤ 900 ms slow 4G, ≤ 100 ms local | **PASSED** (Chromium, WebKit on slow 4G) | E5: 384-609 ms for the lobby, Hall, Deck Depot, Account, Admin, Status, room; game and spectate 548-694 after spec 0122; Chromium local 28-64. WebKit local (allowance 300): the pages 177-262, game 385 and spectate 647 (E5, before 0122) |
| Cold: sign-in ≤ 800 ms slow 4G | **NOT MET** | 1,082 ms (E5; 1,445 on 2026-11-19) |
| Cold: every signed-in page ≤ 2.0 s slow 4G | **NOT MET** for two | Met: lobby, Hall, Deck Depot, Account, Admin and its tabs, both engines (E5, E7). Not: Status in Chromium 2,758 (its poll's rhythm), the room in WebKit 2,138 (E5; 2,206 in E6) |
| Cold: game and spectate ≤ 2.0 s live-like | **PASSED** | Spec 0122: game 1,819 / 1,888, spectate 1,840 / 1,892 (Chromium / WebKit) |
| Sign-in click to a usable lobby ≤ 600 ms local | **PASSED** | E9: 277-293 ms (1,427-1,431 before: a reverse DNS lookup) |
| Login server time ≤ 300 ms on the Unraid box | **NOT MET** (unverified) | 108-124 ms locally; on the Unraid box owed to the owner (E9 "Owed"), not recorded |
| Admin: first click ≤ 300, revisit ≤ 100, tab click ≤ 50, cold by address ≤ 2.0 s, 0 requests while hidden | **PASSED** (Chromium); **CHANGED BY THE OWNER** in part | E7, Chromium: 235, 42, 17-26, 1,825-1,890 ms. WebKit first 368 (exception above), tab click 107-114 (≤ 150). Hidden: the 30 s refresh reads nothing; opening Admin's one-time read-ahead of the other tabs may land while hidden: kept by the owner 2026-11-29 |
| Avatars: no swap | **PASSED** | E2 (Hall, Account, Admin, shares), E5 (the room's other seat): 0 in every run, both engines |
| Avatars: ≤ 100 ms after the row (reload, visit), ≤ 300 ms after usable (cold) | **NOT MET** on slow 4G | Met locally and on slow-4G reloads; a first in-app Hall visit and a cold Hall 1.1 s (Chromium) / 0.5 s (WebKit): the portraits share the link with the Hall's other pictures (E2) |
| Avatars: Account on-screen ≤ 500 ms, ≤ 40 fetched up front | **PASSED** | E2: 1 fetched; 2-415 ms |
| Bytes: every text answer compressed | **PASSED** | E4 (gzip for HTML, CSS, JS, JSON, SVG over 1 KB; BREACH checked per route) |
| Bytes: game page first visit ≤ 500 KB, lobby ≤ 200 KB | **NOT MET** | Game 697 KB (E4), 647 / 665 KB cold live-like (E6); lobby 213-214 KB (E4, E5) |
| Hidden tab: 10 minutes keeps its lobby socket, all three engines | **PASSED** | E13: `hidden-tab.spec.ts`, Chromium and WebKit RUN, Firefox in CI's `engines` job (green in run 46230081706). During a game: decision 7 as first written (spec 0120 Amendment 2, 2026-11-27) |
| Long session: heap within the margin after each game; no timer but the socket's in a hidden tab | **PASSED** for the heap; **NOT MET** for the timers | E15: heap within 5% after game 1, nodes and listeners the same after every game. Hidden: one timer (the lobby's beat) on every page but Admin, whose 30 s refresh and Update poll still fire and read nothing; a question's answer window keeps its clock (E15, "Kept running, with the reason") |

---

## The items

**Goal 1 -- efficient redraw (C)**

| # | Result | Evidence |
|---|---|---|
| C1 | **DONE** | The redraw measure (`frontend/tools/measure/redraw.spec.ts`, `probes.ts`, `node ci/measure.mjs redraw`): the replayed table steady to ±10% over 3 runs on every count; the 4x real game not steady by nature, so the owner made the replayed table the yardstick (2026-11-21) |
| C2 | **DONE** | Its three targets met (an unchanged card the same object from the socket on, 0.17 us a card; each card derived once); equivalence over all 432 Lab traces, 16 of 16 mutants caught; jump check identical |
| C3 | **NOT MET** | Nothing when no card moved: met. ≤ 2 ms when one moves: 4.3-4.6 ms; the changed query was measured, gave nothing and was put back (93ddc009); the next step touches how cards move |
| C4 | **NOT MET** in part | GameScreen ≤ 1 and plates 0: met. One land tap ≤ 10 renders: 18 (from 63) |
| C5 | **DONE** (with B2) | A repaint measure; the land tap within its land at 10 and 40 a side (not at 100: neighbours re-space); idle 0 paints; the effects overlay its own layer; jump check identical |
| C6 | **NOT MET** in part | 80/70 not met; replaced by the owner's per-update budget (2026-11-25), passing; the end frame judged headed (2026-11-26). The 4x frame targets (worst ≤ 50) not met |

**Goal 2 -- better net code (D)**

| # | Result | Evidence |
|---|---|---|
| D0 | **DONE** | The end-to-end timeline (`timeline.spec.ts`, worker and server marks behind `PROXIC_TEST_TIMING`), 4 moments, 3 runs, 1x and 4x; its finding moved C3/C4 up (owner 2026-11-22) |
| D1 | **DONE** | Bytes per board per seat in real games (`wire.ts`), messages per second, server CPU per board (~1.9 ms); `scripts/measure-wire.py` over a fixed set of 16 Lab traces |
| D2 | **NOT MET** in part | Our own permessage-deflate (`SocketCompression.kt`, a 1 MB inflate limit), 3.1-4.0% of the bytes on the wire; the check through the live proxy not recorded |
| D3 | **DONE** | History once (`BoardHistory.kt`, `kept`), -13% to -25% per board |
| D4 | **DONE** | Spec 0117, `MATCH_DELTA`, P11-R4's gate in CI; spectators built and in CI with the switch on, off in production until a later release (owner decision 2) |
| D5 | **CLOSED BY THE OWNER** | 2026-11-26, "Close it" (spec 0119): no page work or time to gain, ~15% of small-message bytes, real risk |
| D6 | **DONE** | Spec 0119: each connection its own queue (`SendQueue.kt`), catch-up at 3x or "While you were away", resume from the board the page holds. Owed in 0119: F-0119-G (Karn's restart during a stall), F-0119-I (10-minute hidden game page), F-0119-K (spectator catch-up, switch off by default) |
| D7 | **DONE** (closed as measured, as its row said) | D0: the pipe 0.0-0.6 ms and the server 0.2-3.9 ms a moment |

**Goal 3 -- loading (E)**

| # | Result | Evidence |
|---|---|---|
| E1 | **DONE** | The loading measure (`loading.spec.ts`, the relay `link.ts`), every page x cold / reload / in-app x 4 links, Chromium and WebKit here, Firefox in CI; 363 of 376 times steady to ±10% |
| E2 | **NOT MET** in part | Avatar names with the data (`/api/auth/me`, `/api/hall`, admin, shares, then rooms in E5); 0 swaps; Account fetches 1. The slow-4G Hall timings not met. Owner 2026-11-22: the default face stays while unknown (no empty circle) |
| E3 | **DONE** | Sign-in reload 204 KB of code -> 0 |
| E4 | **NOT MET** in part | gzip on; first visits about half; the byte targets (200 KB lobby, 500 KB game) not reached; brotli not added (Ktor 2 has no encoder) |
| E5 | **NOT MET** in part | The start-up chain started together (`early.ts`, modulepreload); reload ≤ 900 met everywhere (game and spectate after 0122); cold Status (Chromium) and room (WebKit) over 2.0 s |
| E6 | **CHANGED BY THE OWNER** | 2026-11-25, "Ship it, accept as is": the 1.0 s after Start match (5.2-5.5 s: the server's and Forge's start) and the 2.0 s cold recorded as missed (the cold one later met by spec 0122); mana pictures as files: met |
| E7 | **CHANGED BY THE OWNER** in part | Chromium all met; WebKit's first visit accepted as an exception (2026-11-25); paging not built, with reasons; the one-time read-ahead kept (2026-11-29) |
| E8 | **CHANGED BY THE OWNER** in part | Chromium all met (revisits 42-51 ms); WebKit's Hall first visit within the 2026-11-25 exception |
| E9 | **NOT MET** in part | Cause found (a reverse DNS lookup in `clientSource`), sign-in click 277-293 ms locally; the Unraid figure not recorded |
| E10 | **DONE** | `HallCache.kt`: a lobby join 3.8-5.5 ms at any number of games (37 ms at 10,000 before) |
| E11 | **DONE** | Spec 0121, WebP at quality 80 (owner 2026-11-27); 3.14 -> 2.02 MB and 2.78 -> 1.89 MB for two real decks. Owed (P11-R5): the one-time pass's CPU on the Unraid box |
| E12 | **DONE** | Spec 0122: the research (Cloudflare offers WebSocket over HTTP/2 to no engine), then the game's connection beside "who am I"; its targets met; the lobby's list ~330 ms later on the game page in Chromium (order confirmed by the owner 2026-11-27) |
| E13 | **DONE** | `lobby.ts`'s late-beat check; `hidden-tab.spec.ts` in all three engines (Firefox in CI). Decision 7: spec 0120 Amendment 1 withdrawn by Amendment 2 (2026-11-27) |
| E14 | **DONE** | One set of fonts, the 700 preloaded (one face, not two, with its reason); screenshot compare identical |
| E15 | **DONE** | Heap margin set and met; `shownTimer.ts`; Admin's timers left firing with their reason (exit gate 6a above) |
| E16 | **DONE** | `/api/hall` once, `/api/version` on the minute and on focus; spectate was already once (its second read is its poll) |
| E17 | **DONE** | Every `/api` answer `private, no-store`; proven with two people |

**Group F -- every major browser**

| # | Result | Evidence |
|---|---|---|
| F1 | **NOT MET** in part | Firefox and WebKit installed (here and in CI); CI's `engines` job (2026-11-21) runs and is green, but is not the gate; its game is not played to its end; Firefox never starts on the owner's PC ("mozglue", decision 11 corrected 2026-11-21), so it is CI-only; the Firefox avatar comparison is not recorded |
| F2 | **DONE by the owner** | By hand 2026-11-29, Chrome, Edge, Firefox, Brave, Opera, Vivaldi; no versions, no per-item results, no Safari (no Mac or iPhone) |
| F3 | **DONE** | The brand table in the paper (2026-11-21); its WebSocket-over-HTTP/2 row corrected by the E12 note (2026-11-27) |
| F4 | **DONE** | AGENTS UI-007 (owner decision 9, 2026-11-19) |

**Group A -- small look fixes**

| # | Result | Evidence |
|---|---|---|
| A1 | **DONE** | Spec 0119 (`carry.ts`: a board skipped during a hold gives its moves to the board drawn) |
| A2 | **DONE** | Spec 0123 (owner 2026-11-27, "As it leaves") |
| A3 | **CLOSED BY THE OWNER** | 2026-11-27, "Close it": already fixed by spec 0099; a guard test (`fixes0123.test.tsx`); the held-board case given to A1 |
| A4 | **DONE** | Spec 0124 (owner "Every step", "Bob's move"; 2026-11-28 "Ordinary button") |
| A5 | **DONE** | Spec 0124: the audit closed; the ante notice a report window, two words removed, 31 kept with reasons |
| A6 | **DONE** | Spec 0125 (owner "At the refusal", "On the life shield") |
| A7 | **NOT MET** | Never built: a countered copy of a trigger (Stifle on Strionic Resonator's copy) still leaves in one frame, as far as the record goes |
| A8 | **NOT MET** | Never built: no "Not now" reason for a graveyard or exile spell with nothing to target |
| A9 | **NOT MET** | Never built: a counterspell with nothing to counter; not checked against spec 0116 |
| A10 | **NOT MET** | Never built: Thought Scour in the same turn as Screeching Skaab's mill, not reproduced or fixed |

**Group B -- reliability**

| # | Result | Evidence |
|---|---|---|
| B2 | **DONE** | Measured with C5: the busy board does not stutter (p95 16.7-16.8 at 1x and 4x, no long task), so nothing was calmed, as its row said |
| B3 | **NOT MET** | The 2026-11-19 six fixed or closed (the admin tests' precaution, the speed test's end frame, Lab `unreachable` (ante), the 0089 poison test, `match-outcomes`' shield; the Leyline one-off closed, not reproduced) except `DeckBuilderApiTest`, still Open; the sweep and the one logged retry (owner 2026-11-28); spec 0126. **Open at acceptance (8):** `match-stolen-picture`, `match-reading-card`, the four CI-speed pregame timeouts (`match-away`, `match-big-combat`, `match-opening-hand`, `match-reports-comfort`), `StandingsSourceTest`, `match-moments` before its game, `match-damage-tray`, `DeckBuilderApiTest`, and the suspected reconnect early in turn 1 |
| B4 | **DONE** | Three Lab scripts into CI, one retired (247212b9) |
| B5 | **DONE** | 11 errors fixed; the e2e type check in CI |
| B6 | **DONE** | The count over 442 Lab games; `check-moments.py` (`class`, `dispute`, `jailer`); `match-moments.spec.ts`. A Class's level not shown: owner 2026-11-28, "Phase 12 list" |
| B7 | **DONE** | `e2e/match-helpers.ts` (`hitPoint`, `clickAt`, `settle`), `ci/ci-speed.mjs` |
| B8 | **NOT MET** | Never built: 0109's reveal guard (`ActionReports.quiet`) still has no failing Lab game |
| B9 | **CHANGED BY THE OWNER** | The stale comments and troubleshooting entries fixed (5ea2a6c8, 325bc189); the database health log adds the SQL state and root cause (owner 2026-11-29, "Add the error code", 6af0cfe7). The audit ran passes 11-14 and was **stopped by the owner after pass 14** (2026-11-29, 5dc5f9af), not run until a pass found nothing. Its findings: specs 0127 and 0128, six small fixes (a2df3522), the sign-in limit left as it is ("Leave it"), the read-ahead kept |

## The feature specs built under Phase 11

Each approved by the owner, built, on main; none released yet. They go out
in 1.77.0 when the owner says.

| Spec | What | Item |
|---|---|---|
| 0117 | Only what changed (`MATCH_DELTA`), P11-R4's gate | D4 |
| 0118 | The body limit counts every byte (owner, 2026-11-25; found in the phase, not an item) | -- |
| 0119 | Slow links never slow the other player; catch-up after a stall; a held spell keeps its moves | D6, A1 |
| 0120 | The game pauses while a player's connection is down (Amendments 1-2) | owner decisions 6, 7 |
| 0121 | Card pictures as WebP at quality 80 | E11 |
| 0122 | The game's connection starts beside "who am I" | E12 |
| 0123 | A drawn card lifts off the Library; the glow guard | A2, A3 |
| 0124 | "Nothing to play" re-checked; the word-pill audit closed | A4, A5 |
| 0125 | Menace at the refusal; "prevent the next N" on the life shield | A6 |
| 0126 | A silent deck check asked once more, and logged | B3 |
| 0127 | "End the game" refused is told to the player who pressed it | B9 (audit pass 14) |
| 0128 | Away before the first turn: "End the game" ends it with no winner | B9 (follows 0127) |

## The rules

| Rule | Result | Evidence |
|---|---|---|
| P11-R1 nothing a player sees changes without a canvas and approval | **HELD** | Every visible change had its spec approved and the owner's answers by prompt, with a canvas where the look changed (0119-0128; the E11 WebP canvas; the Class-level canvas); C, D and E items that changed no look were checked by the jump check over C3's 30 traces and a normal-speed clip (C2, C3/C4, C5) |
| P11-R2 speed measured before and after | **HELD** | Every As built carries its numbers; the Unraid figures (D2, E9, E11) are owed, not guessed |
| P11-R3 a random failure fixed at its cause | **NOT MET** | 8 Open rows without a cause; the one logged retry (TEST-013 item 4, 2026-11-28) makes every retry a recorded flake |
| P11-R4 the update format keeps HID, with a gate | **HELD** | Exit gate 4; the amendment of 2026-11-25 |
| P11-R5 measured on the same machine and scenario, 3 runs | **HELD** | The owner's PC named in each As built; WebKit's overlapped E7/E8 runs taken again quietly (a3aa4020) |
| P11-R6 loading on every page, fixed links, every engine | **NOT MET** in part | Chromium and WebKit, 3 runs, every page and link; Firefox one run in CI, printed; "poor with compression on" never run; the kit enforces nothing |
| P11-R7 nothing slower in any browser | **HELD** | Each As built lists what came out slower, with both numbers (E2, E5, E6, E7, C6); the brands by hand (F2); Firefox's own costs measured only by CI's printout |

## The recommended order

| Step | Result |
|---|---|
| 1. B5, B7, C1, D1, E1, F1, F3, F4 | **DONE** (F1's CI part only, above) |
| 1b. D0 | **DONE** |
| 2. D2, E3, E4, E9, E14, E16, E17 | **DONE**, released in 1.76.0 (E4's byte targets and the Unraid checks not met) |
| 3a. C3, C4 | **DONE** (their render and glide targets not met) |
| 3. E2, E13 | **DONE** |
| 4. D3, E5 | **DONE** (1.76.0 carried steps 1-4) |
| 5. B4, D4, E7, E8 | **DONE**; B8 ("with B4") not |
| 6. C2, C5, C6, E6 | **DONE** (C6 and E6 by the owner's answers) |
| 7. D5, D6, A1, E10, E15 | **DONE** (D5 closed by the owner) |
| 8. D7, E11 | **DONE** |
| 9. E12 | **DONE** |
| 10. A2+A3, A4+A5, A6 | **NOT FINISHED**: A2-A6 done; A7-A10 (order 17, beside A6) not built |
| 11. B3, F2, B6 | **NOT FINISHED**: F2 and B6 done; B3's Open rows remain |

## The owner's decisions

The paper's eleven decisions, as answered: (1) a full board on join,
reconnect, a new game, request and every turn, with a server switch
(2026-11-19); (2) spectators the same, switched on after the players' --
built, on in CI, off in production; (3) after a stall the missed moments
at 3x, 20 updates or 6 s, then "While you were away"; (4) net code first;
(5) the order; (6) Firefox and WebKit installed; (7) a hidden or frozen tab
counts as connected while its connection is open (spec 0120 Amendment 2);
(8) WebP (quality 80, 2026-11-27); (9) the support list (UI-007); (10) the
signed-in code stays private; (11) Firefox is CI-only. Later: C6 judged on
the replayed table (2026-11-21), C3/C4 moved up and the deliberate pauses
kept (2026-11-22), the default face stays (2026-11-22), P11-R4's amendment
and WebKit's exception (2026-11-25), the per-update speed budget and the
end frame (2026-11-25, 2026-11-26), D5 closed (2026-11-26), the one logged
retry (2026-11-28), the Class level and the non-mana cost to Phase 12
(2026-11-28, 2026-11-29), the audit stopped after pass 14, the six audit
fixes and the read-ahead kept (2026-11-29).

## Not brought up to date in the locked paper

The locked paper is frozen as it stands (PHASE-002); these are known and
deliberately not fixed there:

- Its Group A table lists A1-A5 twice, once with the owner's notes and
  once without; the later rows (with A6-A10) are the complete ones.
- F3's "WebSocket over HTTP/2 or HTTP/3" row and E2's reason why Firefox
  looked instant are corrected by the 2026-11-27 note under E12
  (Cloudflare offers it to no engine).
- The "Count it as a drop" note under P11-D6's catch-up is withdrawn by the
  note after it (spec 0120 Amendment 2).
- Exit gate 6a's bracketed "today" figures are the 2026-11-19 ones; E1's
  As built corrects the in-app ones (Admin's first click was 526 ms, not
  863).
- B9's row says the audit runs "until a pass finds nothing"; the owner
  stopped it after pass 14 (above).
- D4's "Left for the owner" says P11-R4's text was not changed; the owner
  added the amendment the same day.

## Still to do

1. **The 1.77.0 release** (specs 0117-0128 and Phase 11 steps 5-11) --
   only on the owner's OK.
2. Carried, for the owner to place: A7, A8, A9, A10, B8; the 8 Open flakes;
   the live-proxy and Unraid checks (D2's header, E9's sign-in time, E11's
   CPU); F1's gate and its played game; spectator deltas on in production;
   0119's owed F-0119-G, I, K; the targets not met above.
3. **Phase 12** (card statuses, with a Class's level and a spell's extra
   non-mana cost on its button) when the owner says go.

On acceptance: this paper and `PHASE_11_EFFICIENCY_LOCKED.md` move to
`docs/history/phases/phase-11/` unedited, and Phase 11 is marked complete
in `AGENTS.md`, `CLAUDE.md`, `ROADMAP.md` and `README.md` -- done with
this document.
