# Troubleshooting matches

PHASE_06 §6.175. Symptoms, what they mean, and what to do. How it works
is `docs/architecture/MATCH_RUNTIME.md`.

## Where to look

```bash
# the server: launches, failures, restarts
docker logs proxic-arena-arena-server-1 2>&1 | tail -200

# one match's Forge log (its stderr), by match id; kept 30 days (spec 0246)
docker exec proxic-arena-arena-server-1 ls -t /data/match-logs | head
docker exec proxic-arena-arena-server-1 tail -100 /data/match-logs/<matchId>.log

# what is deployed (signed in: open it in the browser, or the Version row on the Admin page's Server and Checks tab)
https://proxic.barnflix.net/api/version
```

A player's own view of their match: `GET /api/matches/current` while
signed in.

## "Pat's move" (or "One moment") and nothing happens

- **The other player is being asked something.** Only the player Forge
  is waiting on sees a question. Check the other screen.
- **A player's connection dropped** (spec 0120). The act button says
  "Game paused" with "<name> dropped" and a clock counting up, that
  player's picture is greyed with "Dropped" (then "Away N min", spec
  0242; `pause.tsx`), and the game is paused --
  the server takes no answer from either seat -- until they are back. After
  10 minutes away the one still there may end the game (spec 0054). How it
  works: `docs/features/0120-p11-hard-pause.md`.
- **The match died.** If the server restarted, every running match is
  ended (`FAILED_RUNTIME`, `SERVER_RESTARTED`) and the page says the game
  stopped; refresh. A match does not survive a restart by design. Since
  spec 0146 a server told to stop first waits up to 2 hours for running
  games to end (`PROXIC_STOP_WAIT_MINUTES`, `ServerStopping.kt`), so this
  is a stop that ran out of time, or one with the wait set to 0.
- **Truly stuck.** Either player can press **Abandon Game**: no winner
  is recorded and the room comes back. Then look at that match's log.

## "Something went wrong, so this game has no winner."

*(2026-12-21, a documentation check: the words since spec 0172, Decision
33, "Something went wrong, so this game has no winner. The admins have
the details." (`resultWords.ts`, `FAILED_WORDS`); before, "The game
stopped before it finished. Nobody won it.")*

The worker process ended under the match (`FAILED_RUNTIME`). Look at the
match log. The most common cause is a Forge question Proxic does not
yet implement:

```text
UnsupportedOperationException: Forge asked for <method>, which this
adapter does not implement -- turn N, <player>'s <step>, ... [asked: {...}] [declined: N]
```

That is deliberate (AGENTS STUB-002): an unbuilt question fails loudly
rather than being answered for the player. Note the card that was being
played and the method name; it is built when a real game reaches it
(none is unbuilt today -- Phase 8 built them all,
`forge-worker/src/test/resources/forge-questions.tsv` -- so this means a
question a newer Forge added). Out of memory
is the other cause: allow ~1 GiB per concurrent match.

## A match never starts

`FAILED_STARTUP`, the room comes back, and the page says why:

| failure_code | Meaning | Do |
| --- | --- | --- |
| `WORKER_UNCONFIGURED` | no worker jar configured | the image is incomplete; redeploy |
| `WORKER_MISSING` | the jar is not where configured | same |
| `WORKER_UNREACHABLE` | the worker would not start or stopped talking | match log; memory |
| `WORKER_INCOMPATIBLE` | wrong protocol version or wrong Forge commit | an image built from mismatched parts; redeploy a CI-built image |
| `GAME_START_TIMEOUT` | Forge said nothing for 180 s with no question open | match log; host load |

A pregame question a player is slow to answer does **not** time out.

## Launch refused

| code | Meaning |
| --- | --- |
| `MATCH_HOST_REQUIRED` | only the host starts it |
| `MATCH_ALREADY_LAUNCHED` | the other click won; the match is starting |
| `UPDATE_WAITING` | an update is coming (spec 0146): no new game starts until it is done (`MatchLaunch.kt`) |
| `SETUP_NOT_READY` | prepare the match again |
| `LAUNCH_REVALIDATION_FAILED` | a seat's deck or account changed since preparing; that player picks again |

## A card picture is missing

Expected for: a **token** when neither deck brought a picture for it
(a decklist's `// Tokens` section, spec 0022; it shows as a named chip),
and a **transformed card's back face** when the deck brought no picture
for that face (spec 0008). Otherwise check that the deck was imported
with its artwork (Deck Depot), and was sent again after spec 0053 if it
should show each printing's own picture.

## Confusing but correct

- **Spells you cannot pay for are offered.** Forge offers them and puts
  the spell back when the payment fails. They are shown dimmed (§7.54),
  and a number you can't pay for is marked (Phase 9 W-11).
- **The game stops at every step** (upkeep, draw...). It should not:
  one stops rule decides where play stops for everyone (spec 0035). A
  stop at every step is a bug worth a report.
- **An attack or block that won't go.** Forge refused it -- usually a
  creature that must attack (a Legion Warboss token) was left home. The
  page says which one can't go there and keeps the rest selected
  (Phase 9 W-14).

## Checking a deployment end to end

```powershell
powershell -ExecutionPolicy Bypass -File scripts\upkeep\run-production-check.ps1
```

Plays one real game on the live site as RudeLeft and Pat; see
`docs/operations/UPDATING.md`.
