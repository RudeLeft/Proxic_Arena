# Forge worker runtime

The process that runs one Forge game. The code is `forge-worker/`, the server's `match/worker/MatchWorker.kt`, the `Dockerfile` and
`forge-pin.properties`. No secrets are involved: the worker has no database, no network and no credentials.

---

## Pinned Forge

```text
forge.commit   583714b8bfbd9cb04f8bc39ad95861190caf7691
forge.release  forge-2.0.16
```

`forge-pin.properties` is the single source. The image build clones the release tag and **fails if the tag does not resolve to the
pinned commit**. `/api/version` reports the commit the running server was built with, to an administrator only (a player's answer
carries no engine fields). The worker reports its own at startup, and the server refuses a mismatch (below).

**Patches:** two, approved by the owner and applied in order at image build only: `forge_patches/0001-leyline-last-known-state.patch`
and `forge_patches/0003-combat-tax-refund.patch` (AGENTS VEND-002, `forge_patches/README.md`).

The local Forge checkout `spikes/forge-phase0a/forge-upstream` (a git-ignored clone, not in the repository) is never edited
(AGENTS VEND-001). `scripts/records/check-integrity.py` checks that it is at the pinned commit with no change. The main checkout's copy
is still forge-2.0.15, so the script reports it there (`docs/operations/SOFTWARE_INDEX.md`).

## Build

Multi-stage `Dockerfile`, `worker` stage (Maven, Temurin 25). The worker's own classes are Java 25 bytecode, so the jar runs on
Java 25 only; Forge's jars inside it are Java 17 bytecode.

1. Clone the pinned Forge release and verify the commit.
2. `git apply` every `forge_patches/*.patch`. A patch that does not apply fails the build. Then every
   `computer-player/patches/*.patch` (none today); one that changes a file outside `forge-ai/` fails it too.
3. `mvn install` forge-core, forge-game and forge-ai (the last for the computer opponent and three checks of what can be paid:
   `PHASE_00_ACCEPTED_DECISIONS.md`, "Forge packaging model").
4. `mvn package` the worker, with `computer-player/` compiled in: one shaded jar.

The runtime image carries `/app/forge/forge-worker.jar` and Forge's resources at `/app/forge/res` (`PROXIC_FORGE_WORKER_JAR`,
`PROXIC_FORGE_RES`). The worker is built **once per image** and promoted with it; nothing compiles on the host
(`docs/operations/UPDATING.md`).

## Launch

One process per match, started by the server (`MatchWorker.start`):

```text
java -jar /app/forge/forge-worker.jar /app/forge/res
```

Only when the server runs with `PROXIC_TEST_DEALS=true` (the local and CI stacks) is `--lab-deal` added, which lets `START_GAME`
carry a seat's `labDeal`. A worker started without it refuses one with `ERROR LAB_DEAL_REFUSED` (`workerCommand` in
`WorkerLaunch.kt`).

stdout is the protocol. stderr goes to `<dataRoot>/match-logs/<matchId>.log`.

With `PROXIC_TEST_TIMING=true` in the server's environment (the local and test stacks only, when asked for), the worker, which inherits it, also
writes a `proxic-timing` line there for each answer read, each board round and seat's board, and each frame written
(`game/lab/Timing.java`). The server writes its own to its log (`match/worker/MatchTiming.kt`). Nothing sent changes.

The worker opens **no network socket**: verified in its code and inside the production container
(`docs/build-and-test/evidence/p6-bl-worker-privacy.md`).

## Internal protocol

Newline-delimited JSON over stdin/stdout, never exposed to a browser. Every frame carries `protocolVersion` (1) and `type`.

- A successful reply (PONG, DECISION_ACCEPTED, DECISION_OPTIONS, CONCEDE_ACCEPTED, ...) carries the `messageId` of the frame it
  answers. `WORKER_READY` has none, whether it answers `VERSION` or is sent unprompted at start.
- An `ERROR` never carries one; the request's `decisionId`, where there is one, says what it answers.
- A frame the worker sends on its own (WORKER_READY, DECISION_REQUEST, MATCH_SNAPSHOT, ...) has none.
- Anything Forge prints goes to stderr, and so to the match log (`WorkerMain.main`); the server also skips a line that does not start with `{`.

| Server to worker | Worker to server | What it is |
| --- | --- | --- |
| `PING` | `PONG` | |
| `VERSION` | `WORKER_READY` | `forgeCommit`, `forgeRelease`, `workerVersion`, `javaVersion`, `pid`, `resourcesUsable`, `resourceProblems?` (only when not usable) |
| `VERIFY_RESOURCES` | `RESOURCES` | |
| `RESOLVE_CARDS` | `CARDS_RESOLVED` | For an import. `cardName?` is the card's own name, however the list wrote it (copies are counted by it); `printingMatters?` on a card whose printing changes it; `typeLine?` and `rulesText?` are the printed card's, for the Deck Depot's words |
| `BUILD_DECK` | `DECK_BUILT` | The check before a match is made. `names`: each written name with the card's own |
| `CARD_POOL` | `CARD_POOL` | Every card and printing this Forge resolves, for the deck rules: cards (name, faces, `section?`, printings as `"EDITION NUMBER"` in Forge's preferred order, `printingMatters?`), editions, `setCodes` |
| `START_GAME` `matchId`, players | `GAME_STARTED` | The running milestone |
| | `MATCH_SNAPSHOT` | One per seat, per change |
| | `DECISION_REQUEST` | `authorisedSeat`, `actedForSeat`, `kind`, `options`... |
| `DECISION_RESPONSE` | `DECISION_ACCEPTED`, or `ERROR DECISION_REFUSED` | |
| `DECISION_SEARCH` | `DECISION_OPTIONS`, or `ERROR SEARCH_REFUSED` | |
| | `MATCH_STEP` | A step nobody is asked at (public) |
| `CONCEDE` `seat` | `CONCEDE_ACCEPTED` `seat`, or `ERROR CONCEDE_REFUSED` | "End the game" is a CONCEDE too. Before the first turn it is refused `NOT_STARTED` and the server ends the game with no winner. With no game: `ERROR NO_GAME` |
| `WATCHED` `on` | none | Build the public view too, sent as `MATCH_SNAPSHOT` seat 0. Its `playLog` is the public log so far (its last 2,000 lines) |
| `REPORTS_CLOSED` `seat`, `upTo` | none | That seat closed its report window: its reports up to the stamp `upTo` are gone from its next snapshots. Nothing in the game changes, and no snapshot is sent for it |
| `REST_OVER` `seat`, `entry` | none | The act button was clicked while `entry` rested on the stack: the rest ends now. Only the one person at a table with computers may end it |
| `FIGHTS_SEEN` `seat`, `wave` | none | That seat's page has shown the attacks of damage wave `wave`. When every person still in the game has, the wait for them ends |
| `HOLD` / `GO` | none | The game is paused (a player's connection dropped) / goes on. See below |
| `GAME_RESULT` | `GAME_RESULT` | Diagnostics |
| | `GAME_ENDED` | `outcome`, `winningSeat?` (a win only), `turn`, `detail?`, `reason?`, `concededSeat?`, `lossReason?` (with 3 or 4 players: of the last to go out), `losses?` (with 3 or 4: `[{seat, reason, turn}]`, in the order they went out), and the question counters (`stubsReached`, `costsReached`, `asked`) |
| | `GAME_LOG` | `entries: [{type, message}]`: Forge's game log since the last question, for the game record only |
| `SHUTDOWN` | `SHUTTING_DOWN` | |
| | `ERROR` | `errorCode`, `detail` |

**A paused game (`HOLD`, `GO`).** No seat is named. Only Arena's own waits stop (`DecisionGate#waitOut`: the not-asked pass, the
passed step's 400 ms, the stack's rest). After `GO` each runs again in full (a stack rest without its arrival allowance, so at most 2.5 s: `StackRests#again`). A concession still runs while
held, and an open question is untouched.

- Any new timed wait that Arena itself adds on the game's thread must go through `DecisionGate.waitOut`, never a plain sleep, or it
  keeps running while the game is paused. That wait counts to a deadline, not down in pieces, because summed pieces can stop short of
  the end forever.

**The game record.** Every frame each way is also written, in order and timed, to `<dataRoot>/match-records/<matchId>.jsonl.gz`, with
the server's own refusals (a game's first 500) as notes. It stops at 2,000,000,000 characters, and its last line says so. It holds both players' hidden information, so only an administrator can download it
(`GET /api/admin/matches/{id}/record`). Records are deleted after `PROXIC_MATCH_RECORD_DAYS` (30 by default), and the worker's own log
with them.

**What the worker is told.** `START_GAME` carries each seat's display name and its deck as **card names and printings**, resolved by
the server from the stored import. The worker never sees a deck id or the database.

## Bootstrap and handshake

The worker sends `WORKER_READY` first. The server checks, before anything else is believed:

- `protocolVersion` equals its own, else `WORKER_INCOMPATIBLE`;
- `forgeCommit` equals the pin, else `WORKER_INCOMPATIBLE`: a worker built against another Forge would play a different game.

Then `START_GAME`. Forge loads its card database (about 34,000 cards) from the resources directory, builds both decks with the exact
printings asked for, and runs the pregame (mulligans, play or draw).

## Startup milestone and time budget

`GAME_STARTED` (the first priority window) turns the match `RUNNING`.

Pregame questions are **players' decisions, not startup**:

- the worker's own budget (120 s, `proxic.startBudgetSeconds`) counts only while nobody is being asked;
- the server fails a start (`GAME_START_TIMEOUT`, 180 s) only on **silence with no question open**.

The worker waits for the start on a thread of its own. Its main thread is the only one that reads stdin, so waiting there would stop
the answers to the pregame questions from ever arriving.

## Health

One reader thread per match pumps stdout and routes each frame (`MatchWorker.startPump`, `dispatch`; `MatchDecisions` runs on it).
Nothing slow may be done on it: a slow consumer would fill the pipe and block Forge on its own output.

End of stream or process death raises `WorkerEvent.Stopped`, which makes the match `FAILED_RUNTIME` (`MATCH_RUNTIME.md`). Forge's own
diagnostics go to the match log.

A question Forge asks that the adapter does not implement **fails the match loudly**, with the method named
(`UnsupportedOperationException: Forge asked for X`). `GAME_ENDED` carries the counts of questions asked and of unbuilt controller and
cost methods reached (`asked`, `stubsReached`, `costsReached`; `WorkerMain.addCounters`). Never a silent default (AGENTS STUB-002).

## The worker's own loop guards

Forge's limit on repeated priority turns works only for its computer player, so for a real player a choice that never takes effect is
offered again forever, at full CPU with no error. The worker therefore carries its own guards, and they must stay: more than 50,000 priority
windows in a row with no answer from a player ends the match with an error, and a payment that has not moved after 8 answered choices stops.

## Traps when reading Forge

- Forge moves a resolved spell's card off the stack after it says the spell resolved, while that spell is still the top entry. That
  move must not be read as a new effect starting, or the next spell is reported as countered.
- Forge moves no card and gives no reason when an ability is countered, so the worker tells the page (`left`). The page must never
  guess a counter from an entry disappearing, because a resolved ability disappears the same way.
- A search of Forge's card scripts does not prove that a question or cost can never come up: Forge builds some of them in Java from a
  keyword (Specialize's colour cost).
- Offer Pass on a question only where Forge can take "nothing" as the answer. While an ability resolves, some of Forge's code uses the
  answer unchecked, and a null ends the match (cumulative upkeep paid from a single graveyard).
- An empty card name does not mean the card is face down: a Room with both doors locked has an empty name and is face up. Ask Forge
  whether the card is face down.
- When a card carries two marks under one name, `Card.getSVar` returns the earliest. Read how a permanent was cast (dash, blitz, warp)
  from `getCastSA()`.
- Read each card state on its own through `States.read`, so one that Forge cannot answer is left out and logged without losing the
  others.
- Use Forge's `getRegisteredPlayers()`, not `getPlayers()`, for anything sent or counted per player: Forge removes a player who has
  lost from `getPlayers()`, so the final board would reach only the winner and show only the winner.

## Temporary directories

One, briefly: each worker makes an empty `proxic-custom-editions*` folder in `/tmp` for Forge's custom editions and removes it as soon
as Forge has read it (`CardPoolTest`). Do not leave it to `deleteOnExit`, which never runs for a worker ended with
`destroyForcibly()`: one folder per game would pile up.

Otherwise the worker writes nothing but its stderr log. The server's only other per-match file is the game record above.

## Shutdown

After `GAME_ENDED`, or on abandon or failure, the server stops the process with `destroyForcibly` and waits up to 10 s: a JVM inside a
Forge game is not reliably interruptible. `MatchLauncherTest` proves that no worker outlives its match. On a server restart the child
dies with its parent (`MATCH_RUNTIME.md`).

## Crash behaviour

A worker killed mid-game takes only its own match: `FAILED_RUNTIME`, no winner, the room released, the players told. Other matches keep
playing (tested by killing one of three).

## Resource measurements

```text
worker memory           824-940 MiB each      2.66 GiB for three matches
server memory           498 MiB
CPU to first question   19-21 CPU-seconds per worker
start to first question 12.9-13.9 s
```

Plan for roughly 1 GiB per concurrent match on top of the server. These were measured with forge-2.0.15 and an older Java, and not
again since the move to forge-2.0.16 and Java 25.

## What the worker does not do

It does not decide legality, hide information on a client's behalf, or answer for a player. Forge decides. The worker's
`MatchController` asks the player every question Forge asks a human (a port of Forge's own `PlayerControllerHuman` where needed) and
builds each viewer's snapshot (`docs/game/MATCH_STATE_VISIBILITY.md`).
