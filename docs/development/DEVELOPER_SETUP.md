# Working on Proxic Arena

How to build, run and test Arena from its source. To install and play it, see `README.md`; where a new file goes is
`CODE_MAP.md` beside this one; what may be changed, and how, is `AGENTS.md`.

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
bug in this guide.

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
cp .env.example .env     # then fill it in; see "Secrets" below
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

That database starts with no accounts, and every page needs one. Once the
server has started against it, make the first, an administrator, in a shell
with the same three settings and both Javas ("One shell for both", under
Prerequisites: the tool needs the 25, Gradle the 17). It asks for the password
twice:

```bash
./gradlew :server:installDist
server/build/install/server/bin/arena-admin create you@example.com --name You --admin
```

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

On the owner's server
the Unraid file publishes host port 8765 for the tunnel, which runs
outside the stack (`docs/operations/UNRAID_INSTALL.md` Step 9). A server
installed from `install/` makes its first account on a page instead.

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

## Updating a base image

Every base image is pinned by **digest**, not only by tag, in
`Dockerfile`, `docker-compose.yml`, `docker-compose.unraid.yml`,
`docker-compose.dev.yml`, and in `install/compose.yaml` and
`install/compose-unraid.yaml` (the app's own image is `:latest`: "The containers", below). A tag is a moving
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

## The containers

The server container runs as non-root with every Linux capability
dropped, `no-new-privileges` and a read-only root filesystem. PostgreSQL
also drops every capability and has `no-new-privileges`, but adds back
the five its entrypoint needs to step down from root to the postgres
user (CHOWN, DAC_OVERRIDE, FOWNER, SETGID, SETUID). With
`docker-compose.unraid.yml` a short-lived `init-data` container runs as root, with every capability
dropped but the three its chown needs (CHOWN, FOWNER, DAC_OVERRIDE) and
`no-new-privileges`, only to set the data folder's owner. A server installed
from `install/` has a `setup` container instead, with the same three: it also
makes the passwords and the setup code.

Every library and base image version is pinned exactly, and listed in
`docs/operations/SOFTWARE_INDEX.md`. The one
exception is the app's own image, which the compose files take as
`ghcr.io/rudeleft/proxic_arena:latest`: `latest` moves only when a
version is released, to the image CI built and tested on
that release's commit after every required check passed (Firefox's included;
Safari's engine is checked too, but stops nothing); every
green push to main that changes more than documents moves `main` instead.

## Licence

This project names no licence of its own (owner's choice). Notices that belong to other people's work, such as the
fonts' licence files, stay.
