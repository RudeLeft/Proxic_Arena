# Forge worker runtime

PHASE_06 §6.178. The process that runs one Forge game. Written from
`forge-worker/`, `MatchWorker.kt`, the `Dockerfile` and
`forge-pin.properties`. No secrets are involved: the worker has no
database, no network, and no credentials.

---

## Pinned Forge

```text
forge.commit   583714b8bfbd9cb04f8bc39ad95861190caf7691
forge.release  forge-2.0.16
```

`forge-pin.properties` is the single source. The image build clones the
release tag and **fails if the tag does not resolve to the pinned
commit**. `/api/version` reports the commit the running server was built
with, to an administrator (since spec 0114 a player's answer carries no
engine fields); the worker reports its own at startup and the server refuses a
mismatch (below).

**Patches:** two, owner-approved, applied in order at image build only
(`forge_patches/0001-leyline-last-known-state.patch`,
`forge_patches/0003-combat-tax-refund.patch` (spec 0217); AGENTS VEND-002,
`forge_patches/README.md`). A second, `0002`, was dropped at the move to
forge-2.0.16 (owner 2026-11-29, spec 0129). The local Forge checkout
`spikes/forge-phase0a/forge-upstream` (a git-ignored clone, not in the
repository) is never edited (VEND-001); `scripts/records/check-integrity.py`
checks it is at the pinned commit with no change (the main checkout's
copy is still forge-2.0.15, so the script reports it there;
`docs/operations/SOFTWARE_INDEX.md`). That script reads the commit from `forge-pin.properties`
(`forge.commit`), as the builds do (it read the first 40-character hash
in `PHASE_00_ACCEPTED_DECISIONS.md` until 2026-11-04, owner).

## Build

Multi-stage `Dockerfile`, `worker` stage (Maven, Temurin 25; the worker's own classes are Java 25
bytecode since spec 0130 step 3b, so the jar runs on Java 25 only; Forge 2.0.16's
jars inside it stay Java 17 bytecode):

1. clone the pinned Forge release, verify the commit;
2. `git apply` every `forge_patches/*.patch` (a patch that does not
   apply fails the build);
3. `mvn install` forge-core, forge-game and forge-ai (the last for two
   checks, "can this be paid now?" and each spell's current cost,
   PHASE_07 §7.61 B8; *as of 2026-11-18, a documentation check:* three,
   since 2026-11-08 also which creatures and artifacts could pay a
   convoke or improvise cost while it is only checked --
   `PHASE_00_ACCEPTED_DECISIONS.md`, "Forge packaging model");
4. `mvn package` the worker -- one shaded jar.

The runtime image carries `/app/forge/forge-worker.jar` and Forge's
resources at `/app/forge/res` (`PROXIC_FORGE_WORKER_JAR`,
`PROXIC_FORGE_RES`). The worker is built **once per image** and promoted
with it; nothing compiles on the host (docs/operations/UPDATING.md).

## Launch

One process per match (§6.162), started by the server
(`MatchWorker.start`):

```text
java -jar /app/forge/forge-worker.jar /app/forge/res
```

Only when the server runs with `PROXIC_TEST_DEALS=true` (the local and CI
stacks, spec 0098) is `--lab-deal` added, which lets `START_GAME` carry a
seat's `labDeal`; a worker started without it refuses one with
`ERROR LAB_DEAL_REFUSED` (`workerCommand` in `WorkerLaunch.kt`).

stdout is the protocol; stderr goes to
`<dataRoot>/match-logs/<matchId>.log`. With `PROXIC_TEST_TIMING=true` in
the server's environment (the local stack only, when asked for; Phase 11
P11-D0), the worker, which inherits it, also writes a `proxic-timing` line
there for each answer read, each board round and seat's board, and each
frame written (`game/lab/Timing.java`); the server writes its own to its log
(`match/worker/MatchTiming.kt`). Nothing sent changes. The worker opens **no network
socket** -- verified in its code and inside the production container
(P6-BL, `docs/build-and-test/evidence/p6-bl-worker-privacy.md`).

## Internal protocol

Newline-delimited JSON over stdin/stdout. Every frame carries
`protocolVersion` (1) and `type`; a successful reply (PONG,
DECISION_ACCEPTED, DECISION_OPTIONS, CONCEDE_ACCEPTED, ...) carries the
`messageId` of the frame it answers -- except `WORKER_READY`, which has
none whether it answers `VERSION` or is sent unprompted at start. An
`ERROR` never does (the request's `decisionId`, where there is one, says
what it answers), and a frame the worker sends on its own
(WORKER_READY, DECISION_REQUEST, MATCH_SNAPSHOT, ...) has none. Never exposed to a browser.

```text
server → worker                 worker → server
PING                            PONG
VERSION                         WORKER_READY  forgeCommit, forgeRelease, workerVersion,
                                              javaVersion, pid, resourcesUsable,
                                              resourceProblems? (only when not usable)
VERIFY_RESOURCES                RESOURCES
RESOLVE_CARDS                   CARDS_RESOLVED      (import, Phase 2); printingMatters? on a
                                                    card whose printing changes it (spec 0024);
                                                    typeLine?, rulesText? (the printed card's,
                                                    for the Deck Depot's words, spec 0233)
BUILD_DECK                      DECK_BUILT          (preflight, Phase 5)
CARD_POOL                       CARD_POOL           cards (name, faces, section?, printings
                                                    "EDITION NUMBER"), editions, setCodes:
                                                    every card and printing this Forge
                                                    resolves (spec 0021, the deck rules);
                                                    each card's printings in Forge's
                                                    preferred order (spec 0022), real since
                                                    editions load once (spec 0023);
                                                    printingMatters? (spec 0024)
START_GAME  matchId, players    GAME_STARTED        the running milestone
                                MATCH_SNAPSHOT      one per seat, per change
                                DECISION_REQUEST    authorisedSeat, actedForSeat, kind, options...
DECISION_RESPONSE               DECISION_ACCEPTED / ERROR DECISION_REFUSED
DECISION_SEARCH                 DECISION_OPTIONS / ERROR SEARCH_REFUSED
                                MATCH_STEP          a step nobody is asked at (public;
                                                    PHASE_07 Amendment 13)
CONCEDE  seat                   CONCEDE_ACCEPTED  seat; or ERROR CONCEDE_REFUSED
                                                    (PHASE_07 §7.55; spec 0054's End
                                                    the game is a CONCEDE too;
                                                    before the first turn it is
                                                    refused NOT_STARTED and the
                                                    server ends the game with no
                                                    winner, spec 0128; with no
                                                    game, ERROR NO_GAME)
WATCHED  on                     (no reply)          spec 0047: build the public view,
                                                    sent as MATCH_SNAPSHOT seat 0;
                                                    spec 0067: its playLog is the
                                                    public log, from line 1
REPORTS_CLOSED seat, upTo       (no reply)          spec 0088: that seat closed its
                                                    report window; its reports up to
                                                    the stamp `upTo` are gone from its
                                                    next snapshots (nothing in the game
                                                    changes, no snapshot is sent for it)
HOLD / GO                       (no reply)          spec 0120: the game is paused (a
                                                    player's connection dropped) / goes
                                                    on. No seat named. Only Arena's own
                                                    waits stop (DecisionGate#waitOut:
                                                    the not-asked pass, the passed
                                                    step's 400 ms, the stack's rest);
                                                    after GO each runs again in full
                                                    (a rest: StackRests#again). A
                                                    concession still runs while held;
                                                    an open question is untouched
GAME_RESULT (diagnostics)       GAME_RESULT
                                GAME_ENDED          outcome, winningSeat? (a win only), turn,
                                                    detail?, reason?, concededSeat?,
                                                    lossReason?, and the question counters
                                                    (stubsReached, costsReached, asked)
                                GAME_LOG            entries: [{type, message}] -- Forge's
                                                    game log since the last question; for
                                                    the game record only (PHASE_07 §7.56)
SHUTDOWN                        SHUTTING_DOWN
                                ERROR               errorCode, detail
```

Every frame each way is also written, in order and timed, to the
match's **game record** (`<dataRoot>/match-records/<matchId>.jsonl.gz`,
PHASE_07 §7.56), with the server's own refusals as notes. It holds both
players' hidden information, so only an administrator can download it
(`GET /api/admin/matches/{id}/record`); records are deleted after
`PROXIC_MATCH_RECORD_DAYS` (30 by default), and the worker's own log with
them (spec 0246).

`START_GAME` carries each seat's display name and its deck as **card
names and printings**, resolved by the server from the stored import;
the worker never sees a deck id or the database (§6.107).

- Any new timed wait that Arena itself adds on the game's thread must go through
  `DecisionGate.waitOut`, never a plain sleep, or it keeps running while the game is paused.
  That wait counts to a deadline, not down in pieces, because summed pieces can stop short of
  the end forever.

## Bootstrap and handshake

The worker sends `WORKER_READY` first. The server checks, before
anything else is believed (P6-AU, P6-AV):

- `protocolVersion` equals its own, else `WORKER_INCOMPATIBLE`;
- `forgeCommit` equals the pin, else `WORKER_INCOMPATIBLE` -- a worker
  built against another Forge would play a different game.

Then `START_GAME`. Forge loads its card database (~34,000 cards) from
the resources directory, builds both decks with the exact printings
asked for (P6-BD), and runs the pregame (mulligans, play or draw).

## Startup milestone and time budget

`GAME_STARTED` (the first priority window) turns the match `RUNNING`.

Pregame questions are **players' decisions, not startup** (§6.29):

- the worker's own budget (120 s, `proxic.startBudgetSeconds`) counts
  only while nobody is being asked;
- the server fails a start (`GAME_START_TIMEOUT`, 180 s) only on
  **silence with no question open**.

Measured: room setup to first question 12.9-13.9 s (P6-AY).

## Health

One reader thread per match pumps stdout and routes each frame
(`MatchWorker.startPump`, `dispatch`; `MatchDecisions` runs on it), and
nothing slow is done on it -- a slow consumer would fill the pipe and
block Forge on its own output.
End of stream or process death raises `WorkerEvent.Stopped` →
`FAILED_RUNTIME` (MATCH_RUNTIME.md). Forge's own diagnostics go to the
match log; a question Forge asks that the adapter does not implement
**fails the match loudly** with the method named (`UnsupportedOperation
Exception: Forge asked for X`), and `GAME_ENDED` carries the counts of
questions asked and of unbuilt controller and cost methods reached
(`asked`, `stubsReached`, `costsReached`; `WorkerMain.addCounters`) --
never a silent default (AGENTS STUB-002).

## The worker's own loop guards

- Forge's limit on repeated priority turns works only for its computer player, so for a real
  player a choice that never takes effect is offered again forever, at full CPU with no error.
  The worker therefore carries its own guards, and they must stay: 50,000 priority windows ends
  the match with an error, and a payment that has not moved after 8 answered choices stops.

## Traps when reading Forge

- Forge moves a resolved spell's card off the stack after it says the spell resolved, while that
  spell is still the top entry. That move must not be read as a new effect starting, or the next
  spell is reported as countered.
- Forge moves no card and gives no reason when an ability is countered, so the worker tells the
  page (`left`). The page must never guess a counter from an entry disappearing, because a
  resolved ability disappears the same way.
- A search of Forge's card scripts does not prove that a question or cost can never come up:
  Forge builds some of them in Java from a keyword (Specialize's colour cost).
- Offer Pass on a question only where Forge can take "nothing" as the answer. While an ability
  resolves, some of Forge's code uses the answer unchecked, and a null ends the match
  (cumulative upkeep paid from a single graveyard).
- An empty card name does not mean the card is face down: a Room with both doors locked has an
  empty name and is face up. Ask Forge whether the card is face down.
- When a card carries two marks under one name, `Card.getSVar` returns the earliest. Read how a
  permanent was cast (dash, blitz, warp) from `getCastSA()`.
- Read each card state on its own through `States.read`, so one that Forge cannot answer is left
  out and logged without losing the others.
- Use Forge's `getRegisteredPlayers()`, not `getPlayers()`, for anything sent or counted per
  player: Forge removes a player who has lost from `getPlayers()`, so the final board would
  reach only the winner and show only the winner.

## Temporary directories

One, briefly: each worker makes an empty `proxic-custom-editions*`
folder in `/tmp` for Forge's custom editions (spec 0023) and removes it
as soon as Forge has read it (owner 2026-11-04: it was left for
`deleteOnExit`, which never runs for a worker the server ends with
`destroyForcibly()`, so one piled up per game; `CardPoolTest`). Otherwise
the worker writes nothing but its stderr log; the server's only other
per-match file is the game record above (§6.30, P6-BA).

## Shutdown

After `GAME_ENDED` or on abandon/failure the server stops the process
with `destroyForcibly` and waits up to 10 s: a JVM inside a Forge game is
not reliably interruptible. `MatchLauncherTest` proves no worker
outlives its match (mutation-tested). On a server restart the child dies
with its parent (MATCH_RUNTIME.md, P6-AZ).

## Crash behaviour

A worker killed mid-game takes only its own match: `FAILED_RUNTIME`, no
winner, room released, players told; other matches keep playing (P6-AX,
SIGKILL among three).

## Resource measurements (P6-AY, 2026-10-20)

```text
worker memory       824-940 MiB each      2.66 GiB for three matches
server memory       498 MiB
CPU to first question   19-21 CPU-seconds per worker
start to first question 12.9-13.9 s
```

Capacity planning: roughly 1 GiB per concurrent match on top of the
server. *(2026-12-07, documentation pass 32: not re-measured since
forge-2.0.16, spec 0129, and Java 25, spec 0130.)*

## What the worker does not do

It does not decide legality, hide information on a client's behalf, or
answer for a player. Forge decides; the worker's `MatchController` asks
the player every question Forge asks a human (a port of Forge's own
`PlayerControllerHuman` where needed) and builds each viewer's snapshot
(docs/game/MATCH_STATE_VISIBILITY.md).
