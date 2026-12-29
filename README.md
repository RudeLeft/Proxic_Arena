# Proxic Arena

A browser-played Magic: The Gathering table, with **Forge** as the
authoritative rules engine. Players open a page, build a deck
in its Deck Builder, and play a real game of Magic
adjudicated by Forge — not by a hand-written approximation of the
rules.

Two players play a real game of Magic, run by Forge, on a graphical
battlefield in the style of MTG Arena: cards are clicked to play, target,
attack and block, and each player sees only what Forge lets them see.
Around the game are the pages: sign in, Lobby, Deck Builder, Deck Depot,
Hall of Champions, Account and Admin.

The release number is in `VERSION`, what changed in each release is
`CHANGELOG.md`, and what is next is `ROADMAP.md`. Who
applies each Magic rule, and the proof, is `docs/game/RULES_COVERAGE.md`.
A CI gate checks that every question Forge can put to a player is
answered, so none can be skipped.

**Everything requires a session** (owner's choice). A visitor who is not
signed in is sent the sign-in screen and nothing else: not the version,
not a health check, not the other pages' code. The health checks answer
only from inside the server's own container. Accounts come by invitation:
an administrator sends one from the Admin page and the person creates
their own account. An administrator can also create one with
`arena-admin create` (the server has a create route,
`POST /api/admin/accounts`, that no page uses). There is no open sign-up.
See `docs/architecture/AUTHENTICATION.md`, and
`docs/operations/troubleshooting/AUTHENTICATION.md` when a login will not
work.

**There are no join codes.** A host sees who is signed in and invites
them by clicking their name, or a player asks to join a listed room and
the host says yes. Nobody gets in without the host. Every signed-in player sees the list of rooms and
who sits in them, never their decks, but cannot walk into one uninvited.
There is no matchmaking. See `docs/architecture/LOBBY_ARCHITECTURE.md`,
and `docs/operations/troubleshooting/LOBBY.md` when a room misbehaves.

**Decks are private.** Each belongs to the player who put it in Deck
Depot, and is visible to nobody else until its owner shares it with a
player (the deck's Share panel lists every other active account to choose
from). In a room, the other player learns that you have chosen a deck,
never which one. An administrator has no privileged access. See
`docs/game/DECK_DEPOT.md` and `docs/architecture/DECK_AUTHORIZATION.md`.

**One play mode: Open Format.** 60 to 100 cards, at most 4 copies of any
one card (basic lands unlimited), a sideboard of up to 15 only when a
card uses it, 2 players. Commander and Two-Headed Giant are not built and
not offered; both are planned in `ROADMAP.md`. See
`docs/game/OPEN_FORMAT.md`.

---

## Supported screens

A desktop or laptop at **1920×1080 or bigger** (owner's choice): full
screen or in a browser window, and bigger screens up to 4K and
ultrawide. Smaller screens, phones and tablets may work but are not
supported or tested (AGENTS UI-006).

## Architecture

```text
Browser  ──────────────────────────────┐
  React DOM + SVG (PixiJS a written    │  same origin: /api and /ws
  contingency, not installed — see     │
  docs/architecture/BATTLEFIELD_RENDERING.md)
                                       ▼
                              ┌──────────────────┐
  Cloudflare Tunnel  ───────► │   arena-server   │  Kotlin / Ktor
                              │  HTTP, WS, state │
                              └────────┬─────────┘
                                       │
                   ┌───────────────────┼───────────────────┐
                   ▼                   ▼                   ▼
           ┌──────────────┐   ┌────────────────┐   ┌──────────────┐
           │  PostgreSQL  │   │  /data volume  │   │ forge-worker │
           │ private net  │   │ decks, images  │   │ one JVM per  │
           └──────────────┘   └────────────────┘   │    match     │
                                                   └──────────────┘
```

Three rules shape all of it:

1. **The server is never a second rules engine.** It owns HTTP,
   WebSocket, sessions and worker lifecycle. It does not depend on
   Forge at all — the worker does, behind a process boundary.
2. **Forge is pinned by commit and not edited in place.** Two small
   owner-approved patches (0001 and 0003) are applied to a fresh clone of
   the pin when the image is built; the vendored checkout stays
   unmodified. See `forge_patches/README.md`.
3. **Never send a viewer data they are not entitled to.** Filtering
   in the UI is not filtering.

## Technology

| | |
| --- | --- |
| Server | Kotlin 2.0.21 (K2), Ktor 3.2.4 (Netty 4.2.21; kotlinx-coroutines 1.10.2, kotlinx-serialization 1.8.1, kotlinx-io 0.7.0; Ktor 3.2 is the newest line built with a Kotlin 2.0 can read), Java 25 (Temurin 25.0.5.1; compiled to Java 17 bytecode), Gradle 9.9.3 (runs on Java 17: Kotlin 2.0.21 cannot run inside Java 25); the image runs the Temurin 25 JRE on Alpine 3.24 with Alpine's newest security fixes taken at build time (AGENTS ENV-003's exception) |
| Database | PostgreSQL 18.7 (moving a 16 database: `docs/operations/POSTGRES_18_UPGRADE.md`), Flyway 13.13.0 (supports PostgreSQL 12-18), HikariCP 7.1.0, PostgreSQL JDBC driver 42.7.15 |
| Frontend | React 19.3.1, React Router 8.5.3 (the `react-router` package; `react-router-dom` ended at 7), Vite 8.4.1 (Rolldown), TypeScript 5.9.3; board is DOM + SVG. PixiJS is a written contingency, not installed (`docs/architecture/BATTLEFIELD_RENDERING.md`) |
| Worker | Java 25 (built with it, runs on it; Java 25 bytecode, so it needs Java 25 to run; Forge 2.0.16's own jars are Java 17 bytecode), Maven 3.10.3 (the image's build; a developer's 3.9 still builds it), Gson 2.15.0 for the protocol, `forge-core` + `forge-game`, and `forge-ai` for three checks (can this be paid now? what does it cost now? which cards could convoke or improvise it?) |
| Tests | Vitest 5.1.2 with jsdom 31.0.1, JUnit 5.14.5 (JUnit 6 needs Kotlin 2.2), Testcontainers 2.0.5, Playwright 1.66.1 |
| Analysis | ESLint 10.16.0 (typescript-eslint 8.74.0; `eslint-plugin-react-hooks` 7.1.1 with only its two 5.x rules), Prettier 3, ktlint 1.8.0 (Gradle plugin 14.2.0), detekt 1.23.8 |

The server container runs as non-root with every Linux capability
dropped, `no-new-privileges` and a read-only root filesystem. PostgreSQL
also drops every capability and has `no-new-privileges`, but adds back
the five its entrypoint needs to step down from root to the postgres
user (CHOWN, DAC_OVERRIDE, FOWNER, SETGID, SETUID). On Unraid a
short-lived `init-data` container runs as root, with every capability
dropped but the three its chown needs (CHOWN, FOWNER, DAC_OVERRIDE) and
`no-new-privileges`, only to set the data folder's owner.

Every library and base image version is pinned exactly, and listed in
`docs/operations/SOFTWARE_INDEX.md`. The one
exception is the app's own image, which the compose files take as
`ghcr.io/rudeleft/proxic_arena:latest`: `latest` moves only when a
version is released, to the image CI built and tested on
that release's commit after every required check passed (Firefox's included;
Safari's engine is checked too, but stops nothing); every
green push to main that changes more than documents moves `main` instead.

## Prerequisites

- **Docker Desktop** (Engine 29+) with the WSL2 backend
- **Java 25** (a JDK, for building outside Docker), plus **Java 17** to
  run Gradle 9.9.3 (Kotlin 2.0.21, which compiles the server and runs
  detekt inside Gradle, cannot run on Java 25): `JAVA_HOME` the 17,
  `JAVA_HOME_25_X64` the 25 (`gradle.properties`). The Forge worker is Java 25 bytecode, so **Maven and the Mechanics Lab scripts need Java 25**:
  `JAVA_HOME` the 25 when you run `mvn`, and the `java` on your `PATH`
  the 25 when you run `scripts/lab/check-*.py` or `scripts/engine/play-a-game.py`
  (on Java 17 the worker stops at once with `UnsupportedClassVersionError`).
  One shell for both: `JAVA_HOME` and `PATH` the 25, and Gradle pointed
  at the 17 with `GRADLE_OPTS=-Dorg.gradle.java.home=<the 17>`.
- **Node 24** (for the frontend outside Docker)
- **Maven 3.9** (for the Forge worker)
- A local checkout of upstream Forge at the pinned commit, **if you
  want the worker to do anything** (see below)
- **Python 3** (for the Mechanics Lab checks in `scripts/`, not for a
  build)
- For the tests and releases, not for a build: **Bash** (Git Bash on
  Windows) for `ci/run/`, **Microsoft Edge** for the browser tests
  (`PROXIC_E2E_CHANNEL=chrome` uses Chrome), libwebp's **`dwebp`** on the
  `PATH` for the server's deck tests (they skip without it), and the
  **GitHub CLI** (`gh`), signed in, for `ci/run/test-first.mjs` and
  `scripts/upkeep/release.py`

Nothing else. If a build needs something not listed here, that is a
bug in this README.

### Building the Forge worker

The upstream Forge checkout is ~1 GB and belongs to upstream, so it
is deliberately not in this repository (`.gitignore`). Without it the
server, the frontend, the database and the Docker stack all build and
run; the server's tests that need the built worker or Forge's card data
skip, saying why (as the database tests skip without Docker). The
worker's own tests need Forge's card data and stop without it.

To build it:

```bash
git clone https://github.com/Card-Forge/forge.git third_party/forge
cd third_party/forge
git checkout 583714b8bfbd9cb04f8bc39ad95861190caf7691
for patch in ../../forge_patches/*.patch; do git apply --whitespace=nowarn "$patch"; done
mvn install -DskipTests -pl forge-core,forge-game,forge-ai -am
cd ../..
(cd forge-worker && mvn package -Dforge.res=../third_party/forge/forge-gui/res)
```

`mvn package` runs the worker's tests too; `forge.res` tells them where
Forge's card data is. The server's tests look for it in
`spikes/forge-phase0a/forge-upstream/forge-gui/res` instead; `ci/run/preflight.mjs` puts it there.

Then, from the project's folder, point the server at the jar and at Forge's data files:

```bash
export PROXIC_FORGE_WORKER_JAR=$PWD/forge-worker/target/forge-worker-0.1.0.jar
export PROXIC_FORGE_RES=$PWD/third_party/forge/forge-gui/res
```

Readiness should then report `forgeWorker: "ok"`. Any other value is
explained in `docs/operations/troubleshooting/FOUNDATION.md`.

> A fully cold run of this sequence has not been repeated since it was
> written, so treat the first run on a new machine as its test.

## Development startup

```bash
cp .env.example .env     # then fill it in; see Secrets below
docker compose -f docker-compose.dev.yml up -d
./gradlew :server:run
cd frontend && npm ci && npm run dev
```

`./gradlew :server:run` does not read `.env` (that file is for Docker
Compose). Without settings it runs in development mode with no
database. For one, give the host server the dev database's address in
its environment, e.g. `PROXIC_DATABASE_URL=jdbc:postgresql://127.0.0.1:5432/proxic`,
`POSTGRES_USER=proxic` and `POSTGRES_PASSWORD` set to the value in your
`.env` -- the dev database takes its password from there (`changeme` as
copied from `.env.example`, unless you changed it; `devonly` only with no
`.env`). `.env.example`'s `postgres` host name only works inside
Compose.

PostgreSQL runs in Docker; the server and Vite run on the host, where
a rebuild is seconds rather than an image build. Vite serves the page
on <http://localhost:5173> and proxies `/api` and `/ws` to Ktor on
8080, so the browser talks to one origin and no CORS config exists.

## Production-style local startup

```bash
docker compose -f docker-compose.yml -f docker-compose.local.yml up -d --build
```

Serves the whole stack on <http://127.0.0.1:8080>: Ktor serving the
compiled React app, PostgreSQL on a private network with no published
port, and named volumes for both.

The override is what publishes the port. `docker compose up` on its
own publishes **nothing**, so the safe configuration is the default
rather than the one you have to remember.

A new server has no accounts, and every page needs one. Make the first,
an administrator; it asks for the password twice:

```bash
docker compose exec arena-server /app/bin/arena-admin create you@example.com --name You --admin
```

Live, the
Unraid file publishes host port 8765 for the tunnel, which runs outside
the stack (see "Cloudflare Tunnel deployment" below).

## Shutdown

```bash
docker compose down
```

Stops and removes the containers. **Volumes survive**, so your
database and `/data` are intact when you bring it back up.

```bash
docker compose down -v
```

> **`-v` DESTROYS the persistent volumes.** Every imported deck, every
> stored card image and the entire database go with it, and nothing
> asks for confirmation. There is no undo. Use it when you want a
> genuinely clean slate and never as a routine stop.

## Tests

```bash
./gradlew :server:test                       # server tests (JUnit)
cd frontend && npm test                      # unit tests (Vitest)
cd frontend && npm run e2e                   # browser tests (Playwright)
./gradlew :server:ktlintCheck :server:detekt # Kotlin analysis
cd frontend && npm run lint                  # ESLint (types: npx tsc --noEmit, then npx tsc -p tsconfig.e2e.json --noEmit for the browser tests, as CI does)
python -I scripts/lab/check-blocks.py <worker.jar> <forge res>  # Mechanics Lab games (menace, reasons)
python -I scripts/records/check-software-index.py    # every version in the code is in docs/operations/SOFTWARE_INDEX.md
```

Run the server suite and the browser tests **one at a time**: the
browser tests start real Forge games and the server suite dozens of
throwaway databases, and together they can exhaust Docker Desktop.

The database tests start a throwaway PostgreSQL through
Testcontainers, so they never touch development data. The browser
tests run against whatever `PROXIC_E2E_URL` points at — by default
the production stack on 8080.

**The browser tests need a test stack**, not the stack you play on: they
sign in with test accounts and delete those accounts' decks. This builds
one beside yours, with its accounts, on port 8081:

```bash
bash ci/run/test-stack.sh b
node ci/tests/ci-decks.mjs     # the test decks, once
cd frontend
PROXIC_E2E_URL=http://127.0.0.1:8081 PROXIC_E2E_CONTAINER=proxic-arena-b-arena-server-1 npm run e2e
```

`docs/build-and-test/PREFLIGHT.md` runs the right ones for a change by
itself, and is the usual way.

Tests that cannot run **skip with a reason**; they never pass
silently. If you see `SKIPPED: Docker is not available`, that is the
suite telling you the truth rather than flattering you.

## Logs

```bash
docker compose logs -f arena-server     # server
docker compose logs -f postgres         # database
```

A worker's stdout is the protocol channel, and its stderr never reaches
the server's log: a match worker's goes to
`<dataRoot>/match-logs/<matchId>.log` (kept 30 days, as the game's
record is); the deck-check worker (name lookups and deck checks alike,
`deck/check/CardResolver.kt`) keeps the last few KB of it and logs them only
when it gives no answer (`deck/check/CheckerProcess.kt`,
`StderrTail`); the startup probe keeps a tail too and logs it on
`WORKER_PROBE_FAILED` when the probe fails (`ForgeWorker.kt`). `docker compose logs arena-server` shows no
worker output.

Every server line carries `req`, `conn`, `sess`, `match`, `player` and
`err` fields, empty where they do not apply. To follow
one request end to end, grep its `req=` id.

## Database reset — development only

```bash
docker compose -f docker-compose.dev.yml down -v
docker compose -f docker-compose.dev.yml up -d
```

This destroys the **development** volume and lets Flyway rebuild the
schema from scratch on next start.

> Never run this against production. The two stacks are separated
> deliberately: different compose files, different Compose project
> names (`proxic-arena-dev` and `proxic-arena`) and different
> volumes, so a muscle-memory `down -v` in a development shell cannot
> reach the real database. The project names are not cosmetic —
> without them Compose derives the name from the directory, both
> files define a `postgres` service, and starting the dev stack
> replaces the production container. On the Unraid host, restoring
> from backup is the procedure (`docs/operations/BACKUP_AND_RESTORE.md`);
> there is no reset.

## Forge version

The pinned commit lives in `forge-pin.properties`, read by both build
systems and by `scripts/records/check-integrity.py`:

```text
forge.commit=583714b8bfbd9cb04f8bc39ad95861190caf7691
forge.release=forge-2.0.16
forge.maven.version=2.0.16
```

The server reports it to an administrator at `/api/version`. The worker reports its own,
and the server **compares the two** — a worker built against a
different checkout is refused rather than used.

> **Updating Forge is never a routine dependency bump.** What the app
> relies on (the bootstrap order, the AI-only priority guard, the ~105
> `PlayerController` methods, how Forge hides information) was measured
> against this exact commit. Changing it invalidates that evidence until
> it is measured again. It needs the owner's decision, written down
> (AGENTS VEND-005), and the gates that depend on it must be run again.

## Cloudflare Tunnel deployment

Production is reached at `https://proxic.barnflix.net` through a
Cloudflare Tunnel that terminates TLS at the edge. Live, `cloudflared`
runs as its own Unraid container, outside this stack, and reaches the
server on host port 8765 (`docker-compose.unraid.yml`). PostgreSQL is
never exposed. `docs/operations/UNRAID_INSTALL.md` Step 9 checks this from
outside.

## Updating a base image

Every base image is pinned by **digest**, not only by tag, in
`Dockerfile`, `docker-compose.yml`, `docker-compose.unraid.yml` and
`docker-compose.dev.yml` (the app's own image is `:latest`, above). A tag is a moving
pointer — `postgres:18.7-alpine` can be republished — so a tag-only
pin means the build that worked yesterday is not necessarily the one
that runs today.

To move to a new image, change the tag and refresh its digest:

```bash
docker buildx imagetools inspect postgres:18.7-alpine | head -2
```

Take the `Digest:` line and write `tag@sha256:...`. Keep the tag
alongside the digest: a bare digest tells a reader nothing about what
the image is.

These are manifest-**list** digests, so they still resolve per
architecture — amd64 here and on the Unraid host.

> **One exception: the runtime image's Alpine packages** (AGENTS
> ENV-003, owner's choice). A publisher rebuilds its image only now and
> then, so a current digest can still carry operating-system packages
> that Alpine has since fixed. The `Dockerfile`'s runtime stage therefore
> runs `apk upgrade` at build time, keyed on the commit so a build cache
> cannot reuse an old one, and CI checks every candidate image with
> `sh ci/run/check-os-fixes.sh <image>` (nothing may be left
> `apk list --upgradable`). The database image is used as published, so
> it moves only when its digest does.

> This does not apply to the Forge pin, which is a different kind of
> decision entirely. See the Forge update warning above.

> **PostgreSQL's MAJOR version is not a digest swap either.** A minor
> release (16.15 to 16.16) reads the same data files; a major one (16 to
> 18) cannot open them, and needs the database dumped and restored. That
> is a runbook, rehearsed first: `docs/operations/POSTGRES_18_UPGRADE.md`.

## Secrets

`.env` is gitignored and must stay that way. `.env.example` holds
placeholders only.

In production the server **refuses to start** when the session secret
is missing or still holds a placeholder (`changeme` and the like), or
the database address is missing — exit code 78. The database password
is not checked that way: `scripts/upkeep/unraid-setup.sh` generates it. That is
deliberate: a server that boots with an insecure default is worse
than one that does not boot.

Generate a session secret with `openssl rand -hex 32`.

- A setting that holds a secret is a private field read through a function, and its class writes
  its own `toString` that says only `<set>` or `<unset>`. The one Kotlin generates for a data
  class would print the secret the first time anyone logged the settings.

## Folder layout

```text
AGENTS.md                  operating contract: read first
ROADMAP.md                 what is next, what was left over, how work happens
CHANGELOG.md               plain-English notes per release
VERSION                    the release number; the server build reads it
forge-pin.properties       the pinned Forge commit (no app version: a release leaves it alone)

server/                    Kotlin/Ktor: HTTP, WS, sessions
forge-worker/              Java/Maven: Forge, one JVM per match
frontend/                  React + Vite; the board is DOM + SVG
  e2e/                     Playwright, against a running stack
protocol/                  the wire (README.md) and the shared fixtures: test decks, delta boards,
                           recorded Lab games
database/                  see its README; migrations are NOT here
config/                    detekt configuration
docs/
  game/                    the rules and screens: Open Format, who sees what, the words, Deck Depot, the Hall
  architecture/            how the app is built
  development/             binding standards: screen, capitals, fonts; where new code goes
  build-and-test/          testing standard, preflight (PREFLIGHT.md), Mechanics Lab ledger and evidence
  features/                the specs being worked on, and their template
  decisions/               the owner's decisions and the canvas index
  operations/              Unraid install, updating, rollback, backup and restore, Discord setup, the PostgreSQL 18 move, software index
    troubleshooting/       FOUNDATION, DECK_IMPORT, AUTHENTICATION, DECK_DEPOT, LOBBY, MATCH_RUNTIME
  register/                rules fidelity and discrepancies, card register, compliance matrix
  assets/                  logo, icon, brand images
forge_patches/             owner-approved Forge fixes; see its README
scripts/lab/               Mechanics Lab scenarios (check-*.py) and what they share
scripts/card-groups/       proof that each behaviour group works
scripts/traces/            checks that read the Lab's recorded games
scripts/records/           checks that the documents match the code
scripts/engine/            tools for a new Forge version
scripts/upkeep/            releases, version and Scryfall watches, Unraid setup
scripts/decks/             test deck makers
Test Deck/                 Mechanics Lab corpus (read-only input)
spikes/                    Forge's list of questions, read by a script; home of the local Forge copy
ci/tests/                  which test runs where, skip lists, decks, flake report
ci/look/                   the checks of the owner's standards (AGENTS UI rules)
ci/run/                    preflight, test-first, test stacks, release promotion
ci/speed/                  the measuring kit and the daily speed run's judge
```

- This project names no licence of its own (owner's choice). Notices that belong to other
  people's work, such as the fonts' licence files, stay.

## Where to start reading

1. `AGENTS.md`: the operating contract, and the map of the documents.
2. `docs/architecture/PHASE_00_ACCEPTED_DECISIONS.md`: the facts about
   Forge the architecture rests on, and why.
3. `ROADMAP.md`: what is next.
4. `docs/operations/troubleshooting/FOUNDATION.md`: when something will
   not start.
5. `docs/architecture/DECK_PACKAGE_FORMAT.md`: the deck package Arena's
   import reads, and `docs/architecture/DECK_IMPORT_PIPELINE.md` for how
   an import runs.
6. `docs/architecture/AUTHENTICATION.md`: who someone is, and
   `docs/architecture/AUTHORIZATION.md`: what they may then do. When a
   login will not work, `docs/operations/troubleshooting/AUTHENTICATION.md`
   starts with the one thing that catches everybody: sign in through the
   tunnel, not the LAN port.
7. `docs/operations/UPDATING.md`: two clicks, how to tell what is
   deployed, and how to roll back.
8. `docs/operations/UNRAID_INSTALL.md`: installing on the host and
   checking it from outside through the tunnel.
9. `docs/operations/SOFTWARE_INDEX.md`: every piece of software we use,
   its version, where it is set, what is held and why, and how to check
   each layer for updates.
