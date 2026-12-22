# Troubleshooting — Foundation

PHASE_01 §1.98. Every entry here is a failure that was actually hit
while building Phase 1, or one the specification names. Where a cause
was non-obvious, the symptom is written as it appears — because the
expensive part is never the fix, it is the hour spent looking in the
wrong place.

**First question, always: what did it actually say?** This project's
status endpoints are built not to lie. They answer only from inside
the container: `docker compose exec arena-server wget -qO-
http://127.0.0.1:8080/api/health/ready` is faster than guessing.

That command prints the JSON only when every check passes (a check
that reads `unconfigured`, such as no database on a bare development
run, does not count as failing). When one fails the server answers 503, and the image's wget (BusyBox) prints
just `wget: server returned error: HTTP/1.1 503 Service Unavailable`,
not the body. Sign in as an administrator and open **Server and Checks**
in Admin (`/admin?tab=server`; the old Status page went with spec 0244): it
reads `/api/system/status`, which answers 200 even when a check fails,
and shows the database and the Forge worker in its own words --
the Rules engine row "Ready", "Not configured", "Missing", "Unreachable",
"Version mismatch", "Data files missing" (the readiness words `ok`,
`unconfigured`, `missing`, `unreachable`, `incompatible`,
`resources-missing`; `admin.ts`, `workerText`), the Database row
"Ready", "Not configured" or "Unavailable". It has **no data-folder indicator**: readiness
also checks `dataRoot`, so a 503 while it shows Database
and Rules engine "Ready" means `/data` is not writable (see
`DECK_IMPORT.md`, "`dataRoot` is not `ok`"). The Forge worker's state
is also in the server log: `forge worker probe: <state>`, and when it
can't be used a warning `WORKER_PROBE_FAILED` follows with the reason and
the last of what the worker wrote (spec 0241).

---

## Docker will not start

**`docker` is not a recognised command**, or `docker version` shows a
Client but no Server.

- Docker Desktop is installed but has never been launched. Start it
  from the Start menu, accept its terms, and wait for the tray icon
  to stop animating. First launch builds its WSL distribution and
  takes a few minutes.
- `com.docker.service` shows `Stopped` — the machine has not been
  rebooted since installing. Reboot.
- A shell opened **before** Docker was installed has a stale `PATH`.
  Open a new one.

**`wsl --status` prints usage text and exits 50** — WSL is not
installed. `wsl --install --no-distribution` in an admin shell, then
reboot.

## The database is not ready

```bash
docker compose exec arena-server wget -qO- http://127.0.0.1:8080/api/health/ready
```

The words below are `checks.database` in the JSON. With the database
down the command shows only the `503`, and Admin can't help:
every signed-in request checks the session in the database, so signing
in fails and the page offers "Sign in" (one already open shows the
database as unavailable). Read the server log instead (`Database.kt`
`health`, worded by `Database.describeFailure`):

```text
database health check failed: PSQLException (SQL state 08006; caused by ConnectException)
```

That is the kind of error, the database's own standard error code (the
SQL state, when one is given) and the kind of error underneath (when
there is one), and nothing more: the exception's message can carry the
host or credentials, so no message text is ever logged. The first two
characters of the SQL state say which family the failure is in:

| SQL state | Meaning |
| --- | --- |
| `08xxx` | Connection: the database is down, not reachable on that host and port, or dropped the connection (`08001` could not connect, `08006` connection failed). |
| `28xxx` | Sign-in refused: the user name or password in `.env` is wrong (`28P01`). |
| `53xxx` | Out of resources: too many connections, or the disk or memory is full (`53300` too many connections). |

A line that fails before the database answers at all, such as
`SQLTransientConnectionException (caused by ConnectException)`, has no
SQL state. The pool's own start-up line, `could not create the
connection pool: ...`, uses the same words. For the reason itself, read
the database's own log (`docker compose logs postgres`) and check
`PROXIC_DATABASE_URL` and the credentials in `.env`.

| `checks.database` | Meaning |
| --- | --- |
| `unconfigured` | No `PROXIC_DATABASE_URL`. Expected on a bare development run; the server works without one. |
| `unreachable` | Configured and not answering. The database is down, the credentials are wrong, or the URL points somewhere else. |
| `ok` | A `SELECT 1` round trip just succeeded. |

`unreachable` is reported per request, not cached, so a database that
recovers is picked up automatically — no server restart.

**A database that goes down while the server runs does not stop it.**
That is by design: liveness does not depend on dependencies (§1.23), so
Docker will not restart a healthy server because PostgreSQL blinked.
Readiness answers 503 and the log names the kind of error.

**A database update that fails stops the server at startup** (owner
2026-12-06). Every start applies the waiting updates (Flyway
migrations) first; if one fails -- or the database cannot be reached
within the pool's 10 seconds to apply them -- the log's last line is

```text
Database update failed: <what> (<the error's class, SQL state and cause>). The Arena will not start until this is fixed.
```

and the process exits with code 1. Compose's `restart: unless-stopped`
starts it again (Docker waits longer between each try, up to a minute),
and each start says the same line, so the loop is harmless while you
fix the cause. `<what>` is one of: "the update V0NN__name.sql could not
be applied" (that file's SQL failed; Flyway's own line above it says
which statement), "the updates already applied do not match this
version's" (see the checksum mismatch below), "the database refused the
sign-in" (the credentials in `.env`), "the database could not be
reached", or "an unexpected error". The server used to carry on
"degraded" against a half-updated schema instead.

**Flyway reports a checksum mismatch** — a migration that already ran
has been edited. Never edit an applied migration; add a new one. In
development, reset the volume (README, *Database reset*).

## The frontend cannot reach the API

- **In development**, Vite proxies `/api` and `/ws` to Ktor on 8080.
  If the server is not running the proxy returns 500s. Start it.
- **In production**, there is no proxy: Ktor serves the page and the
  API from the same origin. If `/api` 404s from the page but works
  from `curl`, something is rewriting the path.
- **Never hardcode a host in frontend source** (§1.47). Same-origin
  `/api` and `/ws` are the contract, and a hardcoded `localhost:8080`
  works on your machine and nowhere else.

## Ktor is not serving the frontend

**Every page returns `FRONTEND_NOT_BUILT` with a 503** ("This page isn't
working right now. Try again in a moment."; `/api` still
answers). The server is
looking at `PROXIC_STATIC_ROOT` and finding no `index.html`; the log's
`FRONTEND_NOT_BUILT` line names the folder (spec 0241). Either
the frontend was never built (`cd frontend && npm run build`) or the
path is wrong. The error is deliberate: an unbuilt frontend is a
different problem from a missing route, and a 404 would have told you
the wrong thing.

**A script tag 404s, or the browser reports a syntax error inside the
bundle.** A missing asset under `/assets/` returns a JSON 404, never
`index.html` — if it returned HTML the browser would report it as a
syntax error in your JavaScript. Its words are "That file is no longer
available. Reload the page." ("That picture is no longer available."
for a missing picture there), the only 404 the global "That page
doesn't exist." does not replace (owner 2026-11-29,
`PlayerWords.missingAsset`). Usually a stale cached page asking for a hashed
file that a rebuild replaced. Hard-refresh.

## A React route returns 404

`/play`, `/decks` and friends have no file behind them; the SPA
fallback serves `index.html` for them. If one 404s:

- The request path starts with `/api` or `/ws`, which are excluded
  from the fallback on purpose. An API typo must stay a 404 instead of
  quietly becoming an HTML page.
- The static root has no `index.html` — see above.

## The WebSocket will not connect

- Admin's **Live connection** row (Server and Checks) reads
  `Reconnecting…` while the page retries a dropped socket by itself, and
  `Disconnected` only when the session is over and no retry can help
  (`lobby.ts`, `ConnectionState`; *2026-12-21, a documentation check:* the
  old indicator's `Unavailable` is gone). The browser's network panel
  shows what the upgrade answered.
- A proxy in front must forward the `Upgrade` and `Connection`
  headers. A proxy that handles plain HTTP perfectly and silently
  drops WebSockets is common; the API working is not evidence that
  the socket will.
- `wss://` is required from an `https://` page. A browser refuses a
  plain `ws://` from a secure page and says little about why.

**Frames arrive but are rejected as malformed.** Every frame must
carry `protocolVersion`. This was a real bug: the default JSON
serializer omits properties equal to their default, so the server's
own HELLO was rejected by its own client parser. Both sides use
`encodeDefaults = true`. *(2026-12-22, a documentation check: the page's
envelope parser is gone since spec 0260 item 9. The server's `/ws/system`
socket still answers `MALFORMED_MESSAGE` and `PROTOCOL_VERSION_MISMATCH`;
the game and Lobby pages act on no frame of another `protocolVersion` and
show "Proxic Arena has been updated" with Reload instead (`protocol.ts`
`otherProtocol`). A player who sees that notice after an update only needs
to reload.)*

## The Forge runtime is not ready

`checks.forgeWorker` distinguishes five states, because the operator
action differs for each:

| State | Meaning | What to do |
| --- | --- | --- |
| `unconfigured` | No worker jar configured | Expected in Phase 1. Set `PROXIC_FORGE_WORKER_JAR`. |
| `missing` | Configured, file not there | Build it: `cd forge-worker && mvn package`. Check the path. |
| `unreachable` | Started and never spoke, or died first | Run it by hand (below) and read stderr. |
| `incompatible` | Answered with the wrong commit or protocol | You are running a jar built against a different Forge. Rebuild. |
| `resources-missing` | Runs, but Forge's data files are not usable | Set `PROXIC_FORGE_RES`. Run the worker by hand (below) to see which directory. |

A ready worker is `ok`. A sixth word, `unprobed` (a jar is there but no
handshake was made), comes only from health checks built without a
worker, as some server tests build them: the running server always
probes once at start-up (`ForgeWorker.probe`, `HealthChecks`).

Readiness and Server and Checks carry only the state's word, never a
detail; the server log adds the reason on its `WORKER_PROBE_FAILED`
warning (for `incompatible` the two commits, for `resources-missing`
what is missing), with the last of the worker's stderr (spec 0241).
Or run the worker directly — it is a normal program and will tell you
what it thinks (with a Java 25 `java`: the worker is Java 25 bytecode
since spec 0130 step 3b, and an older Java stops it at once with
`UnsupportedClassVersionError`):

```bash
echo '{"type":"VERIFY_RESOURCES"}' | java -jar forge-worker/target/forge-worker-0.1.0.jar /path/to/forge-gui/res
```

## Protocol version mismatch

A player's page shows "Proxic Arena has been updated" with Reload (the
game and Lobby pages act on no frame of another `protocolVersion`), and
Admin's server checks say **Version mismatch**. Only the server's
`/ws/system` socket closes with `CANNOT_ACCEPT`.

The browser is running an older build than the server — almost always
a cached page after a deploy. Hard-refresh. If it persists, the client
bundle and the server really were built from different commits.

This is its own state rather than a generic failure on purpose: the
server is healthy and reachable, and reporting "unavailable" would
send you debugging the wrong machine.

## Wrong Forge commit

`forgeWorker: incompatible` (run the worker by hand to see the two
commits; readiness shows only the word).

The server compares the worker's reported commit against
`forge-pin.properties` and refuses a mismatch (§1.61). A jar built
months ago against another checkout is otherwise indistinguishable
from a current one, and would quietly become the production build.

Rebuild the worker from a checkout at the pinned commit. Do **not**
"fix" this by editing the pin — see the README's Forge update warning.

## Missing Forge resources

`forgeWorker: resources-missing` (run the worker by hand to see which
directory; readiness shows only the word).

Forge needs `languages`, `lists`, `cardsfolder`, `tokenscripts`,
`editions` and `blockdata`. The check is up front because the
alternative is worse: a missing `tokenscripts` does not fail at
startup, it fails much later inside Forge with a
`NullPointerException` that looks like a Forge bug.

A directory that exists but is empty reports `empty`, not `ok`.

## PostgreSQL restart-loops: "directory exists but is not empty"

```text
initdb: error: directory "/var/lib/postgresql/data" exists but is
not empty
```

`initdb` will not touch a non-empty data directory — correctly, since
the alternative is destroying a database it does not recognise.

On Unraid this happens with a directory you believe is empty.
Something in the compose tooling writes `name` and `project_name`
files into appdata subdirectories, and two 8-byte files are enough.

**Look before deleting.** If the directory holds `PG_VERSION`,
`base/`, `global/` or `pg_wal/`, that is a real database — possibly
another deployment's — and clearing it is unrecoverable.

```bash
ls -la /mnt/user/appdata/proxic_arena/v2/postgres
```

If it holds only those two metadata files, use a dedicated
subdirectory rather than clearing them, because whatever wrote them
will write them again.

Since PostgreSQL 18 (spec 0130 step 10) the folder is mounted at
`/var/lib/postgresql` and `initdb` makes its own subfolder in it,
`18/docker`, so files at the top of `v2/postgres` no longer stop it.

## PostgreSQL 18 will not start: "Error: in 18+, these Docker images are configured to store database data in a format..."

```text
Error: in 18+, these Docker images are configured to store database data in a
       format which is compatible with "pg_ctlcluster" ...
       Counter to that, there appears to be PostgreSQL data in:
         /var/lib/postgresql
```

The 18 image found a PostgreSQL **16** database where it expected its
own (`PG_VERSION` at the top of the mount, or a mount at the old
`/var/lib/postgresql/data`). It refuses rather than start an empty
database beside it: nothing has been changed or lost, and the server
waits for a healthy database, so the site is down.

Cause: the compose files were updated to 18 (a `git pull`) without the
upgrade steps. Before refusing, the image made one empty folder,
`18/docker`, inside the 16 folder (seen in the rehearsal); after
`docker compose down`, `rmdir` it (`v2/postgres/18/docker`, then
`v2/postgres/18`) so the 16 folder is as it was. Either do them now, from the start
(`docs/operations/POSTGRES_18_UPGRADE.md`: back up, move the 16 folder
aside, restore into 18), or go back to 16 for now with that runbook's
Rollback section (the 16 folder is still where it was, so only the
compose files go back).

On a **local** stack the same message means its named volume still
holds a 16 database. The same runbook works there; for a stack holding
only test data, `docker compose -p <project> down -v` and recreating its
test accounts (`ci/local-stack-b.sh` for stack B) is quicker.

## Starting the dev stack broke the production stack

Symptom: `docker compose -f docker-compose.dev.yml up` succeeds, and
the production server immediately reports `database: unreachable`.

Compose derives its project name from the DIRECTORY, so both files
shared one project, and both define a service called `postgres`.
Starting the development stack therefore **replaced** the production
`postgres` container rather than creating a second one.

Fixed by giving each file an explicit `name:` — `proxic-arena` and
`proxic-arena-dev`. They now run side by side.

No data was lost when this happened: the volumes were always
distinct (`postgres-data` vs `postgres-dev-data`), so only the
containers collided. If you are on an older checkout, remove the
stale project first:

```bash
docker compose -p proxic_arena down
```

**After this, force-recreate the server if its port looks
unpublished** (`docker ps` shows `8080/tcp` rather than
`127.0.0.1:8080->8080/tcp`): a container created during a failed
bind keeps the unpublished mapping. The port comes from the local
override, so name both files:

```bash
docker compose -f docker-compose.yml -f docker-compose.local.yml up -d --force-recreate arena-server
```

## Nothing is listening on 8080

`docker compose up` with the base file alone publishes no host port
(§1.51). Live on Unraid, the setup script's `COMPOSE_FILE` adds
`docker-compose.unraid.yml`, which publishes host port 8765, and the
Cloudflare tunnel runs as its own container outside the stack reaching
that port; the stack's own `edge` tunnel is an unused option. To drive
it locally, add the override:

```bash
docker compose -f docker-compose.yml -f docker-compose.local.yml up -d
```

## Port already in use

```bash
netstat -ano | grep ":8080"
taskkill //PID <pid> //F
```

A server that fails to bind logs it and exits; the port belongs to
something else, often a previous run of this one. **Check that the
old process is actually gone before concluding a fix did not work** —
a second instance that dies on bind leaves the first one serving the
old build, which looks exactly like a change that had no effect.

## Cloudflare tunnel disconnected

> Not yet verified in this project. The entries below come from the
> specification, not from a run.

- The token is wrong or expired. It comes from the Unraid
  environment, never from the repository.
- `docker compose --profile edge logs -f cloudflared` — the edge
  service only starts under that profile.
- An empty `CLOUDFLARE_TUNNEL_TOKEN` fails inside the container
  rather than blocking the whole stack from starting. That is
  deliberate: a required-variable marker on a profiled service makes
  `docker compose up` fail for everyone not running the edge.

## proxic.barnflix.net does not reach Arena Server

- On the live host the tunnel's `cloudflared` runs **outside** this
  stack and reaches the server on the host's port 8765 (PHASE 1
  AMENDMENT 2, `docker-compose.unraid.yml`). The tunnel's public
  hostname must point there. (The `edge` profile's in-stack
  `cloudflared`, routing to `arena-server:8080`, is the other shape the
  compose file allows; it is not the one in use.)
- `docker compose ps` — the server must be `healthy`, not merely
  `Up`.
- Test the origin from the host before blaming the edge:
  `curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8765/` should
  print `200` (the sign-in page). The health checks answer only inside
  the container, so test them with
  `docker compose exec arena-server wget -qO- http://127.0.0.1:8080/api/health/live`.

## Public HTTP works but the WebSocket fails

The classic edge misconfiguration, and worth stating plainly: a page
that loads perfectly proves nothing about `/ws`. The tunnel must pass
the `Upgrade` header through. Check the browser's network panel for
the 101 response — if the request returns 200 or 502 instead, the
upgrade never happened.

## A player says the page refused something

Every error reply has the same shape (spec 0229, `ErrorReplies.kt`):
`errorCode` (what the page branches on), `detail` (the sentence the
player read) and `requestId`, which is the request's id in the server
log. Ask for the words, or read the reply in the browser's Network tab,
and find its line:

```bash
docker compose logs arena-server | grep "req=<requestId>"
```

Every warning and error line carries the same fields: `req=` (the
request), `conn=` (a socket), `sess=` (the session), `match=` (the game,
also on a game's background lines), `player=` and `err=`, the line's
error code (`warnCoded`/`errorCoded` in `LogContext.kt`). So
`grep "err=EMAIL_NOT_SENT"` finds every email that did not go, and
`grep "match=<game id>"` everything about one game. A 404 always reaches
the page as `NOT_FOUND` "That page doesn't exist.", whatever the route
said (carry-forward C2: a missing thing and one you may not see are the
same answer).
