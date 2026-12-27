# 0120 — Phase 11: the game pauses while a player's connection is down

**Status:** Draft for the owner (2026-11-26). Nothing is built. Phase 11, step 7 of the recommended order, beside P11-D6. **Depends on spec 0119** (catch-up after a stall): the returning player's catch-up, the resume point and the "caught up" signal are 0119's. Built after 0119, never before it. **Owner, 2026-11-26 (by prompt: "Approve both"): approved**, with the answers below; built after 0119, as its own change. *As of 2026-11-28 (a documentation check):* built 2026-11-27, with Amendments 1-2 ("As built" below); "Nothing is built" was the draft's state. *(2026-12-07, a documentation check: released in 1.77.0; v1.77.0 is the first tag holding the build, b80a661f, and its CI fixes 41749ee3 and 98c6d824.)*
**Owner decisions:** already made, in `docs/history/phases/phase-11/PHASE_11_EFFICIENCY_LOCKED.md`, "Owner decisions on the draft (2026-11-19)":

- **Decision 6** (canvas `Proxic canvases/pause-1119.html`, plan `Phase 11 disconnect pause plan.md`): catch-up is still needed. **Q1 B**: a quiet dim, the act button "Connection dropped · Bob · game paused", a sign on Bob's plate, **plus a window** explaining the pause. **Q2 A**: look, chat and concede; every game move refused. **Q3 A**: the game starts again after the returning player's catch-up and 2 s steady (8 s at most). **Q4 B**: "Bob is back" as a 1 s look only. **Q5 A**: "End the game · you win" after 10 minutes (spec 0054); its window wide enough that "Peek · or hold Space" never wraps. **Q6 B**: a 10-minute pause budget per player per game. **Q7 B**: 5 s of silence is a drop (2 s heartbeat). Also: "away" counts from the game connection, not the lobby (D8); no per-click confirm mode (D9); the response window and the stack's rest start again after a pause (D10); spectators see the pause sign (D11).
- **Decision 7** (later the same day): a hidden or frozen tab counts as connected while its connection is open; the game pauses only if the connection actually drops.

The open questions are under "Decisions only the owner can make" (asked as prompts, ESC-001).

## Why (researched)

Read at origin/main aae55cce (2026-11-26). SOURCE = read in the code; RUN = run on the first local stack built from this worktree; INFERENCE = reasoned. Spec 0119's "Why" holds the slow-link facts this spec shares.

- **Nothing pauses today** (SOURCE). `LiveMatch.answer` refuses an answer only for reasons about the question itself (`NOT_PENDING`, `STALE_DECISION`, `NOT_YOURS`, `PASS_NOT_ALLOWED`, `DUPLICATE`, `UNREACHABLE`). A match connection closing only removes it from `MatchHub.watchers` (`MatchSocket.kt`, the `finally`). The worker moves on its own between questions: the not-asked pass in `MatchController.java` (`host.stops().shouldAsk`), the passed step's `Thread.sleep(PriorityStops.STEP_PAUSE_MS)` (400 ms, in `MatchController.java` where a passed step waits) and the stack's rest (`StackRests.REST_MS` 2,500 ms, `REST_NEXT_MS` for the next in a run; spec 0105, built in 1.74.0 — the plan said "not built yet"; it is now, so G2 below must hold it).
- **When the server learns a player is gone** (READ, the Ktor 2.3.13 jar in the Gradle cache, by `javap`). `Application.kt` installs `WebSockets` with `pingPeriod` 15 s and `timeout` 30 s (`Limits.WS_PING_SECONDS`, `WS_TIMEOUT_SECONDS`). Ktor's pinger (`PingPongKt.pinger`) waits the period, sends a Ping on the raw session's outgoing inside `withTimeoutOrNull(timeout)`, waits for the matching Pong, and on a timeout closes the session with "Ping timeout". **RUN** (2026-11-26, the 0119 slow-reader spike): a match connection that never read again was closed by the server with `java.io.IOException: Ping timeout` exactly 45.0 s after it opened (`101 Switching Protocols ... in 45007ms`): 15 s to the first ping plus 30 s waiting for its pong. So a silent drop is noticed 30-45 s late today, as the plan inferred. Both values are per session in 2.3.13 (`DefaultWebSocketSessionImpl.setPingIntervalMillis`, `setTimeoutMillis`, READ), so the game socket can have its own without touching the lobby's.
- **The heartbeat must be the connection's own pings** (P11-E13 As built, "For the hard pause"; owner decision 7). A page timer or a page reply would pause the game for every hidden tab (Chromium runs its timers once a minute after 5 minutes hidden) and every frozen one. The browser answers protocol pings while the page's thread is held (RUN in E13: a page held 40 s kept its lobby socket past the server's 30 s timeout). So: the server pings each **player's** match socket every 2 s and closes it when 3 s pass without the pong (5 s of silence after the last pong, Q7 B); the page sends nothing for it. **The plan's `BEAT_BACK` page reply is dropped** (it is decision 7's option (b), which the owner did not choose).
- **"Away" today counts from the lobby** (SOURCE). `LiveMatch.endForAway` takes `offlineSince` from the lobby's presence (`LobbyHub` / `OfflineClock`); the page's `theyAreGone` / `goneSince` (`GameScreen.tsx`) read lobby presence, trusted only while `lobbySeesMe`. The away window (`AwayWindow.tsx`, `.gs-away-win` 420 px wide, `game.css`) offers Keep waiting / End the game · you win / Peek.
- **The away window's footer wraps today** (SOURCE): `.gs-win-peek-hint` has `flex-wrap: wrap` (spec 0057 item 2: "in a narrow window 'or hold Space' goes under Peek"), and at 420 px with two buttons beside it the hint goes to two lines (INFERENCE from the widths; to be measured in the build's first test). The pause canvas draws the window 500 px wide (`.awin`), and decision 6 Q5 asks that it never wraps.

## What the player sees

Alice is seat 1, Bob seat 2. It is Alice's turn 7, Main 1. Bob has nothing he could cast, so the game never needs to ask him anything while Alice plays (the worst case for a drop). Every look below is the canvas's, section named.

1. **Bob's wifi dies** (canvas "Q1", option B). For up to about 5 seconds the server can't know. Alice plays a Mountain, taps it and casts Lightning Bolt at Bob: all accepted, and all go into Bob's catch-up (spec 0119). Then the server pauses the game. The Bolt's "Resolving" ring stops and turns grey with "Paused". Nothing on Alice's screen changes yet.
2. **1.5 seconds later the pause shows** (so a quick refresh of Bob's shows nothing):
   - the table dims a little (the rail does not; the cards stay readable);
   - the act button, where "Bob's move" normally is: a pause sign, **"Connection dropped"**, and under it **"Bob · game paused · 0:04"**, the clock counting up;
   - Bob's plate: a small "dropped" sign on his picture, his picture greyed, a pill under his name;
   - **a window beside Bob's plate** (the away window's look): "Bob · connection", **"Bob's connection dropped"**, "The game is paused until he's back. You can look at cards, chat or concede." (wording: question 1), with Peek · or hold Space and **OK**.
3. **Alice clicks Goblin Guide to attack.** Refused: the card gives a little shake, the act button nudges, nothing moves (canvas "Q1", 5.2 s). The same for Shock (canvas "Q2", option A). She can still hover, open the close look, open piles, Peek, chat ("you there?") and concede.
4. **Bob's own screen, while his line is down** (canvas "Your choices: Bob comes back", Bob's screen): today's "Reconnecting to the game…" notice, its second line now **"The game is paused until you're back."**; the act button greyed, **"Reconnecting…" / "The game is paused"**.
5. **Bob is back** (about 40 s later). His page reconnects on its own. His three missed moves (Mountain, tap, Bolt cast) play at 3× with "Catching up… · Tap to skip" (spec 0119), then **"Back in the game"** for a moment. Meanwhile Alice's act button says **"Bob is back" / "Catching up · paused"** (a fast-forward sign) and the pill on his plate turns green: "Catching up".
6. **The game goes on** (Q3 A, Q4 B). Once Bob's table is live and his line has held for 2 seconds, the server un-pauses. Alice sees **"Bob is back" / "The game goes on"** in the act button for 1 second, a green glow round his plate, the pill "Back"; the dim lifts. The Bolt's 2.5 s rest starts again from the beginning, so both of them watch it resolve (20 → 17).
7. **Bob never comes back** (canvas "Q5", option A). Ten minutes after the drop, today's window beside his plate: "Bob has been gone 10 minutes", Keep waiting or End the game · you win, with Peek; now wide enough that "Peek · or hold Space" stays on one line.
8. **Bob keeps dropping** (canvas "Q6", option B): 4, 3, 2.5 and 2 minutes. Half a minute into the fourth drop his pauses reach 10 minutes in all, and Alice is offered End the game at once.
9. **Bob switches to another tab, or his browser freezes it** (decision 7): not a drop. His connection is still open and his browser still answers the server's pings, so nothing pauses. His page catches up the moment he looks again (spec 0119).
10. **Carol is watching** (D11): she sees the same act-button words and plate sign. A spectator dropping pauses nothing.

## Scope

In:
- the drop rule (2 s pings, 5 s silence, or the last player connection closing) on the server;
- the pause: answers refused (G1), the worker held (G2), the look on the page (G3);
- the resume rule (Q3 A) and its looks (Q4 B);
- the away clock from the game connection (D8), the budget (Q6 B), the away window's width (Q5);
- spectators shown the sign (D11).

Out (and why):
- **Catch-up itself**: spec 0119.
- **A per-click confirm mode** (D9): the owner chose none.
- **Changing what spec 0054 offers** (Keep waiting / End the game): only when it is offered changes (D8, Q6).
- **The lobby's own liveness** (E13, built).

## The change

### Detection (server)

- **Each player's match connection** sets `pingIntervalMillis = 2_000` and `timeoutMillis = 3_000` on its session as it opens (`MatchSocket.kt`). Ktor then closes a connection whose pong has not come 5 s after the last one (Q7 B). Spectators' connections and the lobby keep the global 15 s / 30 s. New constants `Limits.MATCH_PING_MS`, `MATCH_PONG_WAIT_MS`.
- **A seat is dropped** when its user has no open player connection to the match (`MatchWatchers.of` empty): the last tab closed, a refresh, a ping timeout. Two tabs: either one open keeps the seat. A new `SeatLinks` in `LiveMatch` keeps, per seat, `connectedSince`, `droppedSince` and the paused time used this game; the hub calls it on `open` and `close`.
- **The pings stay behind nothing** (INFERENCE, from 0119): Ktor's ping goes on the raw session's outgoing, behind frames already handed to the socket. Spec 0119's per-connection queue keeps that short, and a whole game after P11-D2 and D4 is about 90-96 KB a seat on the wire (D4 As built), so a 1 Mbit/s link carries a whole game's bytes in under a second: a ping is never held back 3 s by our own frames on the supported link. A false drop past that is measured in the browser test (F-0120-F), not assumed.

### The pause (server, G1)

- `LiveMatch.paused`: the dropped seats and since when (one atomic value). Set **at once** on a drop (the safe side), cleared only by the resume rule.
- `LiveMatch.answer` refuses with a new **`DecisionRefusal.PAUSED`** as its **first** check, before the `forwarded` claim. The refusal goes only to the user who sent the answer. `DECISION_SEARCH` (looks only), `CONCEDE`, `REPORTS_CLOSED`, `END_FOR_AWAY` and chat stay allowed.
- **The race** (the plan's R1-R5, kept): an answer read before the flip is forwarded and its boards go into Bob's kept list (0119); one read after is refused. `forwarded` allows one forward per question, so at most one answer can cross the flip.
- `MATCH_PAUSED {seat, since, endNow?}` to every player and spectator connection still open; `MATCH_RESUMED {seat}` the same. `since` is the server's time; the page turns it into a clock with 0119's skew.

### Holding the worker (G2)

- New frames on the pipe, server → worker: **`HOLD`** and **`GO`**. They name no seat.
- `DecisionGate` gets a `held` flag. While held:
  - the not-asked pass in `MatchController.java` waits before returning its pass;
  - the passed step's 400 ms sleep and the stack's rest become one helper, `gate.waitOut(ms)`, which stops counting while held and, on `GO`, **starts the wait again from its full length** (D10): the Bolt's rest is a full 2.5 s again after the pause;
  - a question already open is untouched (it can't be answered anyway: G1);
  - `CONCEDE` (`DecisionGate.interject`) still runs, so a concession ends a held game.
- The worker stops at the next priority point after `HOLD`: within milliseconds (measured, F-0120-B).

### Resuming (Q3 A)

The server un-pauses when **all** hold:
1. every dropped seat has an open connection again;
2. that connection's page has sent `CAUGHT_UP` (spec 0119: its table is live), **or** 8 s have passed since it opened (a cap, so a broken page can't hold the game);
3. that connection has been open, with its pings answered, for 2 s;
4. no other seat is dropped.

Then `GO` to the worker and `MATCH_RESUMED {seat}` to everyone. Moves are accepted from that moment.

### The away clock and the budget (D8, Q6 B)

- `END_FOR_AWAY` counts from `SeatLinks.droppedSince` of the other seat (the game connection), not the lobby's `offlineSince`. The page's `goneSince` comes from `MATCH_PAUSED.since`, not from lobby presence.
- Each seat's paused time is added up for the game (Karn's restart is the same match: it carries on). Once a seat's total reaches the away setting (`RoomTimeouts.active.away`, 10 minutes), its next `MATCH_PAUSED` carries `endNow: true` and `endForAway` accepts at once (canvas "Q6", option B).

### The page (G3)

- `match.ts`: `MATCH_PAUSED` / `MATCH_RESUMED` into the state (`paused: {seat, since, endNow} | null`, both seats possible); `DECISION_REFUSED` with `PAUSED` is handled quietly (no error words: the pause look is the answer).
- **Answers are not sent while paused**: the page refuses the click itself (the shake and nudge, canvas "Q1" 5.2 s, "Q2" option A). The server's G1 is the gate; the page's refusal is only the look.
- **The response window** ("Resolves in 5", spec 0005, `RESPONSE_WINDOW_MS`): its countdown stops on `MATCH_PAUSED` and starts again at 5 on `MATCH_RESUMED` (D10).
- **The look** shows 1.5 s after `MATCH_PAUSED` (`useSettled`, as the reconnect notice), or at once if Alice clicks a move meanwhile. Its parts are the canvas's "Q1" option B, listed under "What the player sees" 2.
- **Bob's page while disconnected**: the reconnect notice's line and the greyed act button (canvas "Your choices: Bob comes back", Bob's screen).
- **Bob's return on Alice's page**: "Bob is back" / "Catching up · paused" with the plate's green "Catching up", from the moment Bob's seat has a connection again until `MATCH_RESUMED`; then "Bob is back" / "The game goes on", the green glow and "Back" for 1 s (question 3 asks what a click on the act button does in that second).
- **Flapping**: a new `MATCH_PAUSED` within 10 s of `MATCH_RESUMED` shows the look at once and no "Bob is back" flash meanwhile (the plan's awkward-moments table).
- **Spectators** (D11): the act-button words and the plate sign; nothing is refused because they never act.

### Messages

```text
server -> page    MATCH_PAUSED      seat, since, endNow?     players and spectators
server -> page    MATCH_RESUMED     seat                     players and spectators
server -> page    DECISION_REFUSED  reason PAUSED            only to who answered
page   -> server  CAUGHT_UP         (nothing)                spec 0119; read as "this connection's table is live"
server -> worker  HOLD / GO         (nothing)                no seat named
```

`MATCH_BEAT` and the resume point are spec 0119's. The plan's `BEAT_BACK` is not built (decision 7).

### Documents changed with the build

`protocol/README.md` and `docs/architecture/MATCH_PROTOCOL.md` ("Reconnect", the message tables, "End and failure"); `docs/architecture/MATCH_RUNTIME.md` (the pipe's `HOLD`/`GO`); spec 0054's As built gets a dated note (D8 changes where "away" counts from; PHASE-002: an amendment to an approved spec, for the owner); the paper's As built; `ROADMAP.md`.

## Rules and boundaries

- **The server decides who may act** (AGENTS' one-line version). G1 is the gate; the page only shows it.
- **§6.111: a disconnect never passes, concedes or picks.** Unchanged: the pause refuses moves, it never makes one.
- **PROTO-004 (Mindslaver):** the pause is about the **authorised** player's link. One Lab case checks it.
- **PROTO-005:** `PAUSED` is refused before anything reaches Forge, like the other refusals.
- **VEND / no rules workarounds:** `HOLD` stops our own waits and our own not-asked pass; it changes no rule and no Forge code.
- **Decision 7:** detection is the browser-answered ping only (above).
- **FMT-005:** `paused` holds a set of seats; four seats need nothing new.
- **P11-R1:** every look is on the approved canvas (list under "What the player sees"); the open looks are questions below.
- **No "Forge" in player text:** none in any word above.

## Hidden information (HID-001, HID-005)

- `MATCH_PAUSED` / `MATCH_RESUMED` carry a seat number and a server time. Who dropped is public already (the lobby's presence, the plate's "Away"). They name no card, question or zone.
- `HOLD` / `GO` name no seat.
- A `PAUSED` refusal goes only to the user who answered and says nothing about the other seat.
- The dim and the shake change no card, count or zone (HID-005): the dim is one layer over the whole table, the same for every board.
- **Whether the game was waiting for Bob** was already on Alice's screen ("Bob's move"); the pause shows the same look either way, so it adds nothing.
- Catch-up resends to Bob only what was already built for Bob's seat (spec 0119's argument and gate). P11-R4's gate runs over paused games too (F-0120-F).

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0120-A | Server, `SeatLinks` with a fake clock: connected; a clean close drops at once; two tabs (one closes: not dropped); spectators never count; paused time added up; the budget's `endNow`; `endForAway` from the game connection | unit |
| F-0120-B | Server, `LiveMatch.answer` → `PAUSED` first; **the race**: an answer just before the flip is forwarded and is in the seat's kept list (0119), one just after refused; 1,000 answers racing the flip from another thread: each refused or forwarded once, never lost, never twice | unit |
| F-0120-C | Server, the resume rule: steady 2 s; `CAUGHT_UP` or the 8 s cap; both seats dropped resume only when both are back; a flap restarts the 2 s | unit |
| F-0120-D | Worker (beside `DecisionGateTest`): `HOLD` during a passed step's pause, during a not-asked pass, during the stack's rest; `GO` restarts the rest at its full 2,500 ms; `CONCEDE` while held ends the game; an open question untouched; time from `HOLD` to the hold taking effect measured | unit (worker) |
| F-0120-E | Mechanics Lab: one scenario sends `HOLD`/`GO` around an unanswered spell (the Lab has no server); its trace shows the rest held and run again in full | Lab |
| F-0120-F | **Browser, a real game** (0119's helpers): a clean drop (the guest's socket closed by `routeWebSocket`) pauses the host within 1 s; a silent drop (the guest's `context.setOffline(true)`, which RUN in 0119's `net-tools` spike leaves the socket open while frames vanish both ways) pauses between 3 and 6.5 s (and measures it); **the race** (the host plays a land 4 s after the guest's silent drop: it is in the guest's catch-up and the guest's table ends equal to the server's); an 8 s stall pauses and resumes with nothing replayed; a refresh within 1.5 s shows the host nothing; both drop; the 10-minute window with the away setting at 1 minute (as `match-away`); 0119's slow link (a relay at about 1 Mbit/s and 300 ms: Chrome's own emulation does not reach WebSocket frames, RUN in 0119) never pauses a live game; every hidden check and P11-R4's browser gate pass | browser |
| F-0120-G | Decision 7: the guest's page thread held 20 s (as `hidden-tab.spec.ts` holds it) does **not** pause the game; the socket is the same one when it wakes | browser |
| F-0120-H | Page (Vitest, fake timers): the look after 1.5 s, at once on a click; the countdown frozen and restarted at 5; `PAUSED` handled quietly; "Bob is back" 1 s; no flash on a flap within 10 s; `endNow` opens the away window at once; spectators get the words and the sign only | unit |
| F-0120-I | The away window's footer: "Peek · or hold Space" is one line (its box one line high) at 1920×1080 and at 125% and 150% scaling | browser |
| F-0120-J | TEST-011: screenshots of the pause look with its window, Bob's return on both screens, "Bob is back", the 10-minute window, on the real app, for the owner | owner |

**TEST-004 (bites):** `PAUSED` checked after the `forwarded` claim (the race test fails); `GO` resuming the rest where it stopped (F-0120-D fails); the resume rule without the 2 s (F-0120-C fails); the ping settings left at 15/30 (F-0120-F's silent drop fails); the away clock from the lobby (F-0120-A fails); a page timer instead of the ping (F-0120-G fails).

## Risks

- **A false pause on a weak link.** 3 s without a pong closes the socket. The supported link (1 Mbit/s, 300 ms) is tested (F-0120-F); a worse one is best effort (decision 4 of the draft).
- **A browser that does not answer pings in a frozen tab** (one of the brands). Then decision 7 cannot hold there and the game pauses. F2's hand check covers it per brand.
- **The worker held at the wrong moment.** `HOLD` only stops our own waits; a Forge wait we don't own is not held (none is known: SOURCE, the only waits are `STEP_PAUSE_MS` and `StackRests`).
- **Spec 0054 changes where "away" counts from** (D8). Its own test (`match-away`) changes with it.

## Decisions only the owner can make

Asked as prompts (ESC-001), each with a game example and the canvas section that shows it.

1. **The pause window's words say "he".** The canvas window reads "The game is paused until he's back." The game doesn't know whether Bob is he, she or they. Recommended: "The game is paused until Bob is back. You can look at cards, chat or concede." Canvas: "Q1", option B (the window beside Bob's plate).
2. **The pause window's OK, and when it goes.** Alice clicks OK: the window closes, the dim and the act button stay. Does it come back if Bob drops again later in the game? Recommended: yes, once per drop; and it is replaced by the away window at 10 minutes (the same place beside his plate). Canvas: "Q1", option B, and "Q5" for the away window.
3. **The 1 second of "Bob is back": what does a click on the act button do?** The game is live, so Alice could act, but her act button is showing "Bob is back / The game goes on". Example: Alice clicks the act button at once to go to combat. Recommended: the cards on the table work at once; a click on the act button in that second ends the look and shows her own button, without acting, so nothing is done by a click she aimed at the words. Canvas: "Q4", option B.
4. **The pill on Bob's plate during a long pause.** The canvas shows "Dropped" in "Q1" and "Away · N min" in "Q5" (today's plate pill since spec 0054). Recommended: "Dropped" for the first minute, then "Away · 1 min", "Away · 2 min"…, so the plate says how long. Canvas: "Q1" and "Q5".
5. **A refresh: catch up or start fresh?** The two approved canvases disagree. The catch-up canvas ("The awkward moments", "A refresh"): "Not a stall. The page starts fresh with today's full table and the play log." The pause canvas ("The awkward moments", "A refresh"): "The page keeps its last update number, so a refresh catches up like a reconnect." Example: Bob presses F5 while Alice's Mountain is on its way. Recommended: start fresh (the catch-up canvas): a reloaded page has no table to replay from; the Mountain is in its table and its play log at once, and, with question 5 of spec 0119, the "While you were away" window lists it when Bob's page knows its last update (kept in the tab).
6. **Spectators: the dim too?** D11 says spectators see "the same act-button words and plate sign". Example: Carol is watching when Bob drops. Recommended: words and sign only, no dim and no window (she can't act, so "nothing will happen" needs no emphasis). Canvas: none draws a spectator; this would need a small addition to "Q1".
7. **"Bob's connection dropped" or "Connection dropped" when the game was waiting for Bob anyway?** The canvas's awkward-moments table says Alice sees "Bob's connection dropped" instead of "Bob's move"; its "Q1" scene shows "Connection dropped / Bob · game paused · 0:04". Recommended: the "Q1" look always (one look for every pause). Canvas: "Q1" and "The awkward moments", "A drop while the game is asking Bob".

## Owner answers, 2026-11-26 (by prompt, canvas `Proxic canvases/questions-0119-0120.html`)

1. **"The game is paused until Bob is back."** The player's name, never a pronoun.
2. **The pause window shows for every drop**; at 10 minutes the away window replaces it in the same place.
3. **A click during "Bob is back" only ends the look** and shows the player's own act button, without acting; cards on the table work at once.
4. **The plate says "Dropped" for the first minute, then "Away · N min".**
5. **A refresh starts fresh** (no catch-up for a reloaded page).
6. **Spectators get the act button's words and the plate sign only**: no dim, no window.
7. **One standard pause look, always** (owner: "we need the drop to be standardized so it always looks the same and has the same behavior regardless of which player drops"). Every drop shows the same dim, act button words ("Connection dropped / <name> · game paused · 0:04"), plate sign and window, whatever the game was doing and whichever seat dropped; no special wording for any case. The returning player's catch-up is the only difference, because their screen could not receive anything while down.

## Where the plan and the owner's answers differ (the answer wins)

- **Q1:** the plan recommended A (no window); the owner chose **B** (plus a window). Built: B.
- **The heartbeat:** the plan had the page answer each beat (`BEAT_BACK`), and its "Bob switches to another tab" row said a frozen tab "stops answering and the game pauses, which is right". Decision 7 says a hidden or frozen tab counts as connected while its connection is open. Built: the connection's own pings, answered by the browser; no `BEAT_BACK`; a frozen tab does not pause the game (P11-E13's note says the same).
- **The stack's rest** was "not built yet" in the plan; it is built (spec 0105, 1.74.0), so G2 holds it now, not "with it".
- **The two plans' "A refresh" rows disagree** (question 5).

## Rough size

M on the server (`SeatLinks`, `paused`, `PAUSED`, the resume rule, the ping settings, D8), S on the worker (`HOLD`/`GO`, `waitOut`), M on the page (the look, the window, Bob's return, the countdown, the away window's width), M in tests (a real game with drops, the race). About 1.5 times spec 0105's build.

## Amendments

**Amendment 1, owner 2026-11-27 (by prompt: "Count it as a drop"):** decision 7 rested on the browser keeping a frozen tab's connection open and answering pings. **It does not** (RUN, 2026-11-26/27, the probe `frontend/e2e/probe-frozen.spec.ts`, commit 65cc8c9c on `p11-pause`: Edge driven over raw DevTools, since every page Playwright drives reports itself visible). A tab only **hidden** kept one connection for 10.5 minutes of a live game (beats arriving, longest gap 6.9 s, the server's queue never over 3 ms). A tab really **frozen** (`Page.setWebLifecycleState frozen`) had both its sockets, the lobby's and the game's, failed by Edge itself at the instant of the freeze ("Page entered Back-Forward Cache"), 3 of 3 runs; it then answers no pings. So the server cannot tell a frozen tab from a dropped connection. **The rule now:** a tab that is only hidden never pauses the game; a tab the browser freezes counts as a drop, with the standard pause look (answer 7), the 10-minute away clock and the pause budget like any drop; when the player returns, the tab wakes, reconnects with `resume`, catches up (0119), "<name> is back" for 1 s, and play goes on. Decision 7's text and this spec's item 9 are read with this amendment; F-0120-G becomes two checks: a hidden tab does not pause, and a frozen tab pauses and comes back cleanly. Not measured: the brands' own savers (Edge sleeping tabs, Chrome Memory and Energy Saver; F2's hand check) and WebKit (no hidden or frozen page through Playwright). Also corrected: P11-E13's "the browser answers pings while frozen" was measured on a busy script thread, not a real freeze; a frozen lobby tab's socket fails too.

**Amendment 2, owner 2026-11-27 (by prompt: "Keep it this way"): Amendment 1 is withdrawn; decision 7 stands as first written.** Amendment 1's finding was wrong: a re-run with a logging proxy between a frozen Edge tab and the server (RUN, 2026-11-27, stack A at b80a661f) showed the browser's network process answering every ping while the tab was frozen -- the game socket's 77 pings at 2 s, the lobby's at 15 s, each ponged at once, for the whole 153 s freeze; the connection ended only when the tab woke (a close frame, then FIN). What Edge fails at the freeze is the page's own WebSocket objects ("Page entered Back-Forward Cache"), not the connection under them. The earlier "answers no pings" was an inference, and the 22-32 s closes it rested on were not ping timeouts (they cannot come sooner than 30 s under the old 15 s / 30 s settings); what closed them is not known (their logs went with the old containers). **So:** a hidden or frozen tab counts as connected while its connection is open, and the game pauses only if the connection actually drops (decision 7). While Bob's tab is frozen, Alice plays on and a question for Bob waits for him, as before; when the tab wakes, it reconnects with `resume`, catches up and draws the server's exact board (checked). If a browser does let a frozen tab's connection go, that is a drop like any other. F-0120-G checks this: a hidden tab never pauses, and a frozen tab comes back cleanly (pausing only if the browser lets go).

## As built (2026-11-27)

Built on branch `p11-pause` from origin/main 105bb618 (Amendment 1), with the
owner's answers above. Four commits: the probe (before the build), the
worker's HOLD/GO, its deadline fix (found by ci-speed, below), then the server
and the page.

**First, the frozen tab (RUN, before building; Amendment 1 came of it).**
Playwright keeps every page it drives `visible`, so the probe drives a plain
Edge over raw DevTools (`frontend/e2e/frozen-tab.ts`). A tab only hidden kept
its one game connection for 10.5 minutes of a live game; a tab really frozen
(`Page.setWebLifecycleState frozen`) had both its sockets failed by Edge at
the instant of the freeze ("Page entered Back-Forward Cache."), 3 of 3 runs.
The owner chose "count it as a drop" (Amendment 1).

**What was built** (SOURCE):

- **Worker** (`forge-worker/.../game/`): `DecisionGate` `hold()`, `go()`,
  `waitWhileHeld(over)` and `waitOut(ms, again, over, sleeper)`: a wait in
  pieces of 20 ms (`HOLD_LOOK_MS`); while held the count stops and the
  interjections run (a concession still ends the game); after GO it starts
  again from `again`. `GameHost.stepPause` (the passed step's 400 ms, from
  `MatchController`), `GameHost.holdThePass` (both not-asked passes in
  `MatchController` wait for GO), and the stack's rest
  (`GameHost.restBeforePass`: `StackRests.piece`, run again for
  `StackRests.again(ms)` = a whole `REST_MS`, 2,500 ms, or a run's own 800).
  `WorkerMain`: frames `HOLD` and `GO` (no seat, no reply); a HOLD before the
  game starts holds it from its start. An open question is untouched.
- **Server** (`server/.../match/`): `SeatLinks.kt` (new): each seat's open
  player connections, the drop (`droppedSince`), the paused time used this
  game, the resume rule (`tick`: every dropped seat back with a connection at
  least 2 s old whose page said CAUGHT_UP at least 2 s ago, or 8 s old), the
  away time (`awayAt`: the drop plus the away setting, or sooner with the
  budget spent). `MatchPauses.kt` (new): `MATCH_PAUSED` / `MATCH_RESUMED` to
  every player and spectator connection of the match, `HOLD`/`GO` to the
  worker once per change, a 100 ms ticker for paused matches, the greeting
  (every pause under way, right after `MATCH_HELLO`, players and
  spectators). `LiveMatch.links` (kept across Karn's restart);
  `LiveMatch.answer` refuses `PAUSED` first (`DecisionRefusal.PAUSED`);
  `endForAway` reads `links.awayAt` (D8: the game connection, not the
  lobby). `MatchSocket`: a player's connection is pinged every 2 s and
  closed 5 s after an unanswered ping (3 s in the first build; see the fixes
  below) (`Limits.MATCH_PING_MS`,
  `MATCH_PONG_WAIT_MS`, Ktor's own per-session pinger); opening and closing
  go to `MatchPauses`; CAUGHT_UP to `SeatLinks.caughtUp`. The match socket no
  longer reads the lobby's presence. *(As of 2026-11-28, a documentation
  check: the player connection's pings and its CAUGHT_UP moved from
  `MatchSocket` to `match/socket/PlayerOpen.kt` with spec 0122, 270e4431.)*
- `MatchWorker.hold` sends nothing to a worker that has gone (a game over:
  its players' connections close after it).
- **Page** (`frontend/src/`): `match.ts`: `paused` (by seat: `key`, the
  server's own drop time; `since` and `awayAt` in the page's clock, from the
  message's `now`; `back`) and `resumed`; `DECISION_REFUSED` `PAUSED`
  quietly; a fresh page sends CAUGHT_UP once its first board is in (so a
  refresh goes on 2 s later, not at the 8 s cap). `battlefield/pause.tsx`
  (new): `usePauseLook` (the look 1.5 s after the pause, at once on a move
  tried; a seat back before its look ever showed, a quick refresh, shows
  nothing, then or after; "is back" for 1 s after `MATCH_RESUMED`; a new
  drop within 10 s shows at once), `PauseAct` (the act button: "Connection
  dropped / <name> · game paused · 0:04", "<name> is back / Catching up ·
  paused", "<name> is back / The game goes on", this page's own "Reconnecting…
  / The game is paused"), `PauseWindow`, the plate's words ("Dropped", then
  "Away · N min"; "Catching up", "Back"). `GameScreen`: the dim (over the
  table, players only), the window beside the plate (once per drop: OK closes
  it for that drop; the away window replaces it at `awayAt`), the plate's
  sign, greyed picture and pill, the green glow; answers not sent while
  paused (the card shakes, the act button nudges); the response window's
  countdown stops and starts again at 5; the reconnect notice's line "The game
  is paused until you're back."; the away clock from `MATCH_PAUSED`, no longer
  the lobby. `Board`: a resting spell's ring stops grey with "Paused" and runs
  a whole 2.5 s again after (`REST_AGAIN_MS`). The away window is 520 px wide
  and its Peek hint never wraps.

**Found by ci-speed (RUN) and fixed:** match-numbers, the spec before
match-pause on its CI machine, stood still for 120 s with Arc Lightning
resting on the stack: the worker's first `waitOut` counted what was left by
subtracting each piece's elapsed whole milliseconds, and `StackRests.piece`
returns once under a millisecond is left; at 1 ms left a piece returned at
once, nothing was subtracted, and Forge's thread spun for ever. The Lab and
the unit tests had passed by luck of the rounding. `waitOut` now keeps a
deadline (each piece at least a whole millisecond, rounded up) and `piece`
never asks `Object.wait` for 0. Unit test with pieces spun to end 0.6 ms
short: the counted wait never ends (bitten), the deadline does.

**Not as the spec words it** (no owner question; recorded here):

- `MATCH_PAUSED` carries `awayAt` and `now` besides `since` and `endNow`
  (the page cannot know the budget used, and turns server times into its own
  with `now`), and `back` (sent again when the dropped seat has a connection:
  the "Bob is back / Catching up · paused" look needs a signal).
- **When a frozen tab counts as dropped** (RUN, Edge, F-0120-G): not at
  the freeze, and not within the 5 s. Edge fails the page's own sockets at
  the freeze (the page hears nothing more), but the connection itself stays
  open and its pings are answered until Edge lets it go: after 15, 44 and
  89 s in three runs (a normal close at the server, not its ping timeout),
  and not within 92 s or 3 minutes in two others. Until then the server sees
  the seat connected and the game is not paused (it waits on that player's
  questions, as it always has). When the tab wakes, the page reconnects with
  `resume`, catches up and draws the server's board; if the game had paused,
  it goes on. A hidden tab never paused. So Amendment 1's "a frozen tab
  counts as a drop" holds once the browser closes the connection, which the
  server cannot hurry (see the report for the lead).
- **5 s of silence is counted from the last pong** (Ktor's pinger: a ping 2 s
  after the last pong, closed 3 s after it). So a silent drop pauses 3-5 s
  after the line dies (RUN: 3.1-4.7 s), and a 3 s stall on D6's poor link
  (300 ms each way) can count as a drop when a ping is in flight as it
  starts (INFERENCE: about one stall in four); match-slow-link's 3 s stall
  did not in the runs here. `match-catchup`'s second stall was 4.5 s and is
  now 3 s (a longer one is a drop now).

**Evidence** (RUN, 2026-11-27, stack A built from this branch, Edge):

```text
server SeatLinksTest (13)  a clean close drops at once; two tabs; spectators never count (only players'
                           connections reach it); the budget (4, 3, 2.5 min, then the window 30 s into the
                           4th drop); the away clock from the drop; the resume rule (2 s after CAUGHT_UP,
                           the 8 s cap, both seats, a flap restarting the 2 s and keeping the first drop's
                           time); PAUSED first, the question answerable after; 1,000 answers racing the
                           drop, each forwarded once or refused; MATCH_PAUSED / back / MATCH_RESUMED to
                           the pages and HOLD once, GO once; nothing in them but a seat and times; endNow
server LiveMatchTest       the away test on the game connection's clock
worker DecisionGateHoldTest (7)  a step's pause held midway then 400 again; the rest whole (2,500) after
                           GO; the not-asked pass waits for GO; a concession while held ends it within
                           200 ms; an open question untouched; HOLD takes effect within 20 ms (one piece)
page pauseScreen (13)      the look after 1.5 s (dim, act button and clock, plate, window and its words);
                           a move tried: at once, nothing sent; PAUSED quiet; the countdown stopped and
                           at 5 again; "is back" catching up, then 1 s, a click only ends it; a quick
                           refresh shows nothing; OK for the whole drop; a flap at once; Dropped then
                           Away · 1 min; the away window at its time and at once with the budget spent;
                           a spectator's words and sign only; this page's own line down
Lab check-stack-rests      victim-held (new, F-0120-E): HOLD 1 s into the Victim's rest, GO 3 s later: no
                           board while held, resolved 2,522-2,561 ms after GO (three runs); the seven others OK
Lab check-concede          5/5 OK
```

**Bites (TEST-004)**, each restored after, all caught (25): PAUSED checked
after the forwarded claim; no PAUSED refusal; the resume rule without the 2 s;
without the 8 s cap; one of two tabs closing drops the seat; no budget; the
away clock not from the game connection; HOLD never sent; GO resuming where
the wait stopped; a wait ignoring HOLD; no interjections while held; the look
at once; answers sent while paused; the countdown running on; PAUSED with
words; a click on "is back" acting; no "is back"; a flap waiting its 1.5 s; the
spectator dimmed; the away window from the lobby's 10 minutes; "Away" from
the start; a fresh page never saying CAUGHT_UP; a quick refresh showing the
look; OK not kept across the "back" message; the counted (not deadline)
wait. Not bitten: the ping settings
left at 15/30 (the browser test's 3.1-4.7 s silent drop would wait 30-45 s:
measured before this spec, 0119's "Why") and a page timer instead of the
ping (nothing in the page judges the drop).

**Browser** (RUN, Edge, stack A):

```text
match-pause (new)   a silent drop (the relay reads nothing and answers no ping; while down every
                    new connection is refused): MATCH_PAUSED at the host 3,082-4,699 ms after; the look, the window ("Peek · or hold Space" one line), the spectator's
                    words and sign, no dim and no window for it; 6 s of the host's bot: no board;
                    a raw answer refused PAUSED; real clicks: the act button nudges, OK closes the
                    window (the dim stays); the line back: resume, "<name> is back / Catching up",
                    the window not back, MATCH_RESUMED 2,219-2,799 ms after, "The game goes on",
                    a click ends it; play goes on; the guest's page draws the server's board
                    exactly; a clean close (a close frame, the tab gone): MATCH_PAUSED in 2-8 ms;
                    reopened, the game goes on, the board exact. Silent drops measured over six
                    runs, the return over four, the clean close over three
match-away          now: Dropped, the pause window, then at the away time (sent as 1 minute in
                    MATCH_PAUSED as in MATCH_HELLO) the away window in its place; its footer one
                    line at 1920x1080, 1536x864 and 1280x720 (125%, 150%)
frozen-tab (new,    by hand, PROXIC_FROZEN_PROBE=1, Edge: a hidden tab 94 s as the seat's only
F-0120-G)           connection: no pause; frozen 92 s: not paused (Edge kept the connection); woken:
                    reconnected with resume, its board the server's. Earlier runs of the same steps
                    paused 15, 44 and 89 s after the freeze, and once not within 3 minutes
match-catchup, match-slow-link, match-deltas, match-history   passed (the touched specs)
ci-speed (4x CPU,   match-pause with match-numbers: both passed (1.1 min; silent drop 3,173 ms);
its CI neighbour)   match-away passed (1.3 min); match-catchup with match-casting-dock: both
                    passed (1.2 min). A first run caught the worker's rest that never ended
                    (match-numbers, above); after the fix every one passed
```

**Hidden information (P11-R4)** (RUN): the new messages carry a seat number
and server times, the same to every page; `HOLD`/`GO` name nobody; `PAUSED`
goes only to the user who answered (unit-tested). Lab traces with Arena's
worker jar from this branch, its deadline fix included (the eight
stack-rests scenarios and the five concede ones, 13 traces):
`check-deltas.py` rebuilt 1,202 boards (638 deltas, 162 resumes) equal to
the worker's; `as-sent-traces.py --rebuilt`
then `check-hidden-information`, `check-snapshot-first`,
`check-hidden-hands`, `check-hidden-log`, `check-hidden-tops`,
`check-hidden-mulligans` all OK; both `--self-test`s pass.

**Gates:** server ktlintCheck, detekt, test; worker `mvn -q -o test` both
orders; frontend `npm ci`, `tsc -b`, the e2e tsc, eslint, prettier, vitest,
vite build; root check-doc-refs, check-deltas and as-sent-traces
self-tests, check-test-switch.

**Screenshots** (1920x1080, for the lead and the owner, beside the canvas
crops `0120-q*.png` and `pause-1119.html`): the pause look with its window
(host), the spectator's view, "is back / The game goes on", the away window.

**Not done here, owed:** WebKit and Firefox (no hidden or frozen page through
Playwright; F2's hand check per brand); the brands' own savers; a targeted
jump check (nothing on the board moves differently: the dim is one layer, the
ring's restart is the ring's own animation); the server-side measure of a
3 s stall on the poor link over many runs.

## As built: fixes after CI run 46026863141 (2026-11-27)

Three failures in the first CI run of the pause; fixed on `p11-pause-fix`.

- **A 3 s stall on the poor link counted as a drop** (match-slow-link, "the
  poor link was never cut off": 2 connections). With a 3 s pong wait, a ping
  on its way as a stall began (300 ms each way) went unanswered for 3 s, so the
  connection closed though the line was silent for under 5 s: against the
  owner's rule (decision 6, Q7 B: 5 s of silence is a drop) and spec 0119 (the
  poor link with short stalls is never cut). `Limits.MATCH_PONG_WAIT_MS` is
  now 5,000: Ktor pings 2 s after the last pong and closes when that ping has
  had no pong for 5 s. **The real detection window: a line that dies pauses
  the game 5 to 7 s later** (at least 5 s of real silence, at most a ping's
  2 s more); a stall shorter than 5 s never does. `match-pause` checks the
  silent drop lands between 4.5 and 8 s. The "Not as the spec words it"
  paragraph above (3-5 s, "about one stall in four") is the first build's.
- **A replay played at full speed** (match-reports-comfort, "every replayed
  frame at half speed": read 1). `replay.tsx` slowed each animation with
  `updatePlaybackRate`, whose new rate stays pending (the old one read, and
  played) until the browser's next animation update (RUN, Edge: read 1 right
  after, and still 1 after 300 ms of a busy main thread). Under CI's load the
  layer's animations read 1 at the 250 ms sample. It now sets `playbackRate`
  directly (the current time kept, in effect at once). Guard: the replay
  test's fake animation now keeps an updated rate pending, as Edge does; with
  `updatePlaybackRate` back the test fails (bitten). Why that run hit the
  window and the runs before did not is not proven: nothing in the pause
  touches the replay layer.
- **CI machine 4 hung until its 25-minute limit inside `match-pause`** (its
  last line: the silent drop measured, then nothing). No step had its own
  limit (a click waits for ever by default) and the test's limit was 15 min.
  Every click and navigation in it now has a limit, the test as a whole six
  minutes, and its `finally` ends the game (`clearEverything`, 30 s at most)
  so a paused game left behind never holds the next spec's players.
- **Found by the whole-machine run (machine 4): `match-session` asserted
  the old behaviour.** Its player leaves the game page for 5 s (a real
  drop: the game pauses), comes back, opens a second tab, and both tabs click
  the waiting question at once. The clicks came before the game went on (2 s
  after the returning page is live), so the page sent nothing ("both tabs
  sent an answer": 0). That is the pause working; the test now waits for
  `MATCH_RESUMED` on the returning page before the two clicks.

## As built: after CI run 46054823866 (2026-11-27)

Two failures: machine 5's `match.spec` timed out in its pregame ("The game is
running" never came) and machine 3's `match-numbers` ended its game on turn 28
before a divided spell's targets were asked (`chooseTargetsFor`). Branch
`p11-pause-fix3`. The CI server log is not kept, so what held machine 5's
game is **not proven**; what was checked:

- **A paused game holding the shared accounts: not found.** `clearEverything`
  abandons the player's current match (`runtime.abandon`: out of `live`, its
  worker stopped), and a match whose worker has ended is forgotten by the
  pause; each match has its own worker, and a held one blocks nobody else's
  game. A concession while paused is honoured at once (only an answer is
  refused, `LiveMatch.answer`). Stack A's whole log (every whole-machine run
  of the day): every pause before a game was RUNNING either went on about 8 s
  later or was a game a test ended on purpose; none was left paused.
- **Three narrow holes, closed (server, unit tests bitten).** (1) A match paused
  in the moment between its `LiveMatch` being registered and its worker's
  process starting was taken for a finished game and forgotten: it stayed
  paused for ever, every answer refused. "Gone" is now a worker that was
  started and has ended (`MatchWorker.spawned`). (2) A HOLD the worker could
  not take yet (no process) was dropped; the pause now tells the worker again
  every tick until it takes it, and forgets a resumed match only once GO was
  taken. (3) A seat's connection opened before its match was live was never
  counted, so a second connection of the same seat closing could drop the
  seat; the socket now passes the hub's other open connections for that seat
  (`SeatLinks.closed(stillOpen)`). Each is a real gap; none is shown to be
  CI's: the first window is one process start long.
- **Not a reload.** A browser test that reloaded the host 0, 400 and 1,500 ms
  after Start match never reached a game, on the old build: Start match is
  driven by the page (prepare, then launch), so a reload in between stops the
  launch itself (the log: no launch, or `cancel-prep`). That is not what CI
  did, and the test was dropped.
- **Proof:** `ci-speed --whole` at 4x on the fixed build: machine 5 (17
  tests, `match.spec` included) 16 passed, 16.0 min, 4 pauses (2 went on, 2
  in games ended by their tests). Machine 3 (14 tests, `match-numbers` included) 14 passed, 22.6 min, 2 pauses, both in games ended by their tests (`match-away`'s away player). The pregame stall stays in
  ROADMAP's flake list beside `match-damage-tray`'s (2026-11-26, before the
  pause existed: the same look, the host's Keep never answered); the next
  sighting needs the server log.
