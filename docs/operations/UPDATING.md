# Updating the server

**Two clicks. No terminal, no git, no build.**

```text
a release is published         (scripts/upkeep/release.py, with the owner's OK)
   -> the server sees it within ~10 minutes and holds: no new rooms or games
   -> Admin -> Server and Checks: "Update 1.83.0 is ready -- safe to update now:
      no games, no rooms" (and one email to the administrators)
Unraid -> Docker -> Compose -> proxic-arena
    CHECK FOR UPDATES        (arena-server shows an update)
    UPDATE STACK             (pulls and recreates)
```

That is the whole procedure.

## An update never ends a game (spec 0146)

**Releases only.** Unraid pulls `:latest`, and `:latest` moves only when
a version is released: `scripts/upkeep/release.py` publishes the GitHub release,
and `.github/workflows/release.yml` retags that commit's tested image
(`:<sha>`) as `:latest` and `:<version>`. Every other green push to main
moves `:main` (and `:<sha>`), which Unraid never pulls, so Check for
Updates is quiet between releases. A draft or pre-release moves nothing.
To put a release on `:latest` again by hand: Actions, Release, Run
workflow, with its tag (and "Only say what would move" off).

**The server notices.** Every 10 minutes (`PROXIC_RELEASE_CHECK_MINUTES`;
0 turns it off) the server asks GitHub for the newest published release
(nothing about the server or its players is sent). When that is newer
than itself, **Update coming** turns on by itself:

- no new room opens and no new game starts; every page shows the blue
  Update notice, top right, "An Update Is Coming" (spec 0153), until the
  hold ends;
- games being played carry on to the end;
- a room with no game gets 10 minutes (its players see the count), then
  closes and its players are told why.

**Safe to update.** Admin, Server and Checks, "Before an Update" lists the games and
rooms still open, then says "Update 1.83.0 is ready -- safe to update
now: no games, no rooms". The administrators (accounts with the
administrator role and an email address) get one email when it becomes
safe, if the Email Account tab's account is set up. Then press Check for Updates
and Update Stack.

The same switch, **Hold New Games**, holds by hand (with no release), and
switching it off cancels the automatic hold for that release (a newer
release holds again).

**Safety net: up to 2 hours.** If the server is told to stop while a game
is running anyway (Update Stack pressed early, a restart), it holds and
waits for the games to end, up to 2 hours (`PROXIC_STOP_WAIT_MINUTES`),
then stops as before (the players of a game still running are told, and
it counts as no result). `stop_grace_period: 2h5m` in
`docker-compose.yml` and `docker-compose.unraid.yml` lets Docker wait
that long; Compose Manager's window spins while it waits. **Not yet seen
on the owner's Unraid:** it needs one real test there (start a game,
press Update Stack, and watch the container stay up until the game ends
or the 2 hours pass). The local and CI stacks set both settings to 0, so
tests never ask GitHub and a restart never waits. What follows is why it works, how to
confirm it worked, and what to do when it does not.

> **One update is not two clicks: PostgreSQL 16 to 18** (spec 0130
> step 10). A new major version of the database cannot open the old
> one's files, so it is a backup, a move and a restore, done once, by
> hand, with the site down for a while:
> [`POSTGRES_18_UPGRADE.md`](POSTGRES_18_UPGRADE.md). Do not `git pull`
> the compose files for that release without it: the database refuses
> to start (and loses nothing) until the runbook's steps are done.
> *(2026-12-21, a documentation check: the live server made this move on
> 2026-12-02 (`POSTGRES_18_UPGRADE.md`); the warning now matters only for a
> server or local stack still on PostgreSQL 16.)*

---

## Why it used to need a terminal

The host built the image itself, from source it had to fetch first:

```text
git pull                     on the right checkout
docker compose up -d --build 3-10 minutes, ~4 GB of array
                             and hope Compose recreates the container
```

Three ways that went wrong in practice, all of them real:

- **`git pull` in the wrong copy.** The sources updated somewhere the
  build never read.
- **`up --build` left the old container running.** Compose decides
  whether to replace a container from a config hash, and the service
  definition had not changed — only the image contents behind the
  same tag. The build succeeded, the stack went green, the host kept
  serving old code.
- **No way to tell.** `/api/version` reported `buildId: null`, so
  answering "what is actually deployed?" meant comparing frontend
  bundle hashes and asking the image to grep itself.

The Compose plugin's own Update buttons could not help, because they
read **registries** — and said `not checked` next to a locally built
image, which is exactly right and completely useless.

## What happens now

```text
node ci/run/test-first.mjs: the commit runs on a test branch, test/<sha> (spec 0280)
   -> build the candidate image          ghcr.io/...:ci-<sha>
   -> static analysis + the frontend tests
   -> the server tests                   against that image's Forge
   -> the browser tests and the          against that image, running
      Mechanics Lab checks
   -> all green? main moves to that commit, and main's run only retags the
      tested image main and <sha>
   -> a release (scripts/upkeep/release.py): retag that commit's image latest
      and <version> (release.yml, spec 0146)
   -> Unraid: Check for Updates -> Update Stack
```

**How the run is laid out** (owner's "Faster CI Plan", 2026-11-05;
nothing tests less): the server tests' three parts on two machines, the
Lab's two timing benchmarks after part 1 on its machine (spec 0152
Amendment 2), parts 2 and 3 after the browser machine "other 2/2" has run
its specs (spec 0260 item 2), the Mechanics Lab on four (three until 2026-12-13, when Phase
12 Gate 9 added the groups scenarios; dealt by measured time since
spec 0152 Amendment 1: `ci/tests/lab-shard.py`, times in
`ci/tests/lab-durations.json`), and the browser tests on thirteen: everything that is
not a game spec on two, the game specs (`match*.spec.ts`) over eleven
(six until 2026-11-29, when the deal had grown to ~18 min a machine;
eight until spec 0152, twelve for one run, eleven since its Amendment 1,
2026-12-05), each dealt by measured time (`ci/tests/browser-shard.mjs`, times in
`ci/tests/browser-durations.json`). GitHub runs at most 20 jobs of a free
account at once and this wave is exactly 20 (server 1, Lab 4, engines 2,
browser 13; `node ci/run/preflight.mjs --self-test` counts it): add no machine
without taking another away, or a job waits. *(The Lab's fourth machine
made it 21 on 2026-12-13; spec 0260 put the two shortest jobs, browser
"other 2/2" and server tests 2/2, on one machine.)* A green run takes about half an hour
(27-43 minutes, the runs on main of 2026-12-21 and 2026-12-22; 18-20 in
mid-November). Since 2026-11-28 a
browser test gets one retry, and a test that passed only on it is listed
as a flake in the run's summary, never a quiet pass (AGENTS TEST-013).
Two more machines ("Other engines", Phase 11 P11-F1) load every page,
check a hidden tab and the WebP pictures, and play a game to its end in
Firefox and WebKit. A failure in Firefox stops a release; one in WebKit
(Safari) does not (AGENTS UI-007).

**Before committing a new or changed browser spec**, run it at CI speed
on the local stack: `node ci/speed/ci-speed.mjs <spec> ...` (from the project
folder; P11-B7). It slows every page's CPU 4x and runs each spec after
the one that runs before it on its CI machine, the way CI does; `--whole`
runs that machine's whole list, `--dry` prints the plan. A runner is
several times slower than this machine, and the CI-only failures of
2026-11-15..20 were all timing. One run at a time on a stack: it uses
that stack's shared test accounts (`PROXIC_E2E_URL` points it at
another stack, below).

**Before every push, the preflight** (spec 0152, quick since spec 0280):
`node ci/run/preflight.mjs` builds the image once, runs the gate, then the
browser spec files the change itself edits, on one test stack. `node
ci/run/test-first.mjs` then runs everything on GitHub, and moves main only
when it is green. `docs/build-and-test/PREFLIGHT.md` says how.

**A second local stack** (owner 2026-11-21) lets two test runs go at
once: one run per stack, each with its own database and test accounts.

    bash ci/run/local-stack-b.sh

(builds it, waits for it, and creates the same test accounts CI does;
`bash ci/run/test-stack.sh <letter>` does the same for stack c, d, e...).

Point a run at it with `PROXIC_E2E_URL=http://127.0.0.1:8081` and, for
the specs that reach into the server, `PROXIC_E2E_CONTAINER=proxic-arena-b-arena-server-1`.
The first stack keeps 8080 and the project name `proxic-arena`.

**Local stacks after PostgreSQL 18** (spec 0130 step 10): a stack whose
volume was made by PostgreSQL 16 stops at its database after the
compose files move to 18 (`Error: in 18+, these Docker images are
configured...` in the postgres log; nothing lost). Keep its data with
`POSTGRES_18_UPGRADE.md`, or, for test data only,
`docker compose -p <project> down -v` and make the stack again.

- **A push to main never cancels the run in progress.** It waits; a
  burst of pushes becomes one follow-up run of the newest commit.
- **A push that changes only documentation** (`.md` files and `docs/`,
  never `docs/build-and-test/`, `Test Deck/`, `ci/` or `.github/`) runs the
  checks alone, about three minutes, and publishes nothing: the image
  would be the same. It is compared with the last fully tested commit
  (the revision on `:main`), so a code change folded into it is still
  tested; anything uncertain runs the full suite (`ci/run/changes.py`).

**Nothing becomes `main` until the tests pass, and nothing becomes
`latest` until a release is made from a commit that passed them.** Deploying is two
clicks now, which makes a bad build as easy to ship as a good one —
so the gate stands where the risk moved to.

The image is built once and **promoted by retagging**, never rebuilt
for publication. The bytes you deploy are the exact bytes that
passed; a gate that tests one build and ships another is not a gate.

If a run fails, no new image appears, your Update button stays quiet,
and the server keeps running what it was running. Since spec 0146 the
button is quiet between releases too.

The host pulls a finished image. It never compiles anything and never
needs 4 GB free to deploy. An ordinary update never needs the
repository either; a change to the compose files does (a `git pull`,
below).

The image carries the commit it was built from, so the question that
used to take twenty minutes takes one request.

---

## Confirming an update landed

```text
https://proxic.barnflix.net/api/version
```

Open it in a browser where you are signed in (since 2026-10-24 it
needs a session), or read the **Version** row on the Admin page's
**Server and Checks** tab (spec 0139), which shows the version and a
short build id.

```json
{"proxicVersion":"1.118.0", ..., "buildId":"20ff103895e348ed58f6c7f5ae0730a8c5bf40b2"}
```

`proxicVersion` is the release that is running and `buildId` its commit.
Compare them with the latest release on GitHub: `main` can be ahead of it.

**Three places say the same thing**, so you are never reduced to
comparing bundle hashes again:

| Where | How |
| --- | --- |
| the container log | the server's first own line at startup |
| the API | `/api/version` |
| the image, with nothing running | Docker tab, or `docker inspect` |

The log line is the one to reach for when something is wrong,
because it comes before the server does anything that can fail. Two
things can come first: a startup refusal (a missing or placeholder
secret), which prints its reasons and exits with code 78 before this
line, and Ktor's own startup lines.

```text
Proxic Arena 1.118.0 · protocol 1 · forge-2.0.16 · build 20ff103895e348ed58f6c7f5ae0730a8c5bf40b2
```

A **local** build reports `dev` unless the shell told it otherwise —
honest about being neither published nor reproducible. With the recipe
in `docker-compose.local.yml` (`export PROXIC_BUILD_ID=...`), a local
build made from uncommitted changes reports `-dirty`, which matters more
than the sha: a build that looks like a clean commit and is not is
worse than one that admits it is nothing in particular.

Database migrations apply themselves when the new container starts —
watch for `flyway applied=N` in the log if a release includes schema
changes. If one fails, the server does not start: the log's last line
begins `Database update failed:` and the container restarts and says it
again until the cause is fixed (`troubleshooting/FOUNDATION.md`; owner
2026-12-06). Rolling back to the previous image starts the Arena
again; see Rolling back, below, for what that means for updates
already applied.

---

## Playing one real game against the live site (optional)

To check an update end to end -- two players, a real Forge game,
hidden hands, pictures, a reload mid-game, a normal finish -- run from
the repository on your PC:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\upkeep\run-production-check.ps1
```

It asks for RudeLeft's and Pat's sign-in emails (since spec 0154; or
give them as `-HostEmail` and `-GuestEmail`) and their passwords (not
shown as you type, and never saved), plays one game on
`https://proxic.barnflix.net` with a deck RudeLeft has shared with
Pat, and writes screenshots and `report.json` to
`frontend\test-results\production\`. It deletes nothing, and refuses
to start if either player is already in a room or a match. This is PHASE_06 P6-BK's evidence; the test is
`frontend/e2e/production.spec.ts`.

---

- Never point the ordinary browser tests at the live site: several of them delete every deck the
  signed-in account owns, close its room and abandon its game. Only
  `frontend/e2e/production.spec.ts` is safe there.

## Rolling back

Every build is published under its commit as well as `main`, and every
release under its version as well as `latest`, so a
rollback is a tag change rather than a rebuild. In the Compose
plugin, edit the stack's compose file:

```yaml
image: ghcr.io/rudeleft/proxic_arena:<the previous commit sha>
```

then **Update Stack** (`:<version>`, e.g. `:1.82.1`, works the same).
Put `:latest` back when the fix ships.

Data is unaffected: it lives in `/mnt/user/appdata/proxic_arena/v2/`,
not in the image. **Migrations are the exception** — rolling the code
back does not roll a schema change back, so a release that migrated
the database needs a word first.

---

## When the GUI will not do it

Rare, and each has a plain cause.

**"Check for Updates" says nothing changed.** Usually nothing has been
released: `:latest` moves only when a release is published. Just after
a release, its Release run may still be going or have failed; the
Actions tab on GitHub says which.

**It updated, but the site looks the same.** Check `buildId` first.
If it changed, the server is new and the browser is holding the old
page — hard-refresh with Ctrl+Shift+R. If it did not change, the pull
did not reach the container; use the terminal form below.

**The terminal form, when you want certainty:**

```bash
cd /mnt/user/appdata/proxic_arena/src && docker compose pull && docker compose up -d --force-recreate
```

`--force-recreate` is the part that matters. It is what was missing
the day a correct build sat in a correct image while the old
container kept running.

**The image will not pull** — `denied` or `unauthorized`. The package
must be public for the host to pull without credentials. The first
publish came out public on its own, inheriting the repository's
visibility, and an anonymous pull was verified before this was
written. If that ever changes: GitHub → the repository's
**Packages** → `proxic_arena` → **Package settings** → visibility
**public**.

---

## Icons on the Docker tab

Compose-created containers have no Community Applications template,
which is why they show a blank placeholder where every other
container has a picture. Unraid reads two labels off a container, and
the compose files now set them:

```text
net.unraid.docker.icon   the Proxic Arena badge, served from this
                         repository over raw.githubusercontent
net.unraid.docker.webui  https://proxic.barnflix.net
```

All three containers carry the icon, so the stack reads as one
application rather than three unrelated rows.

The WebUI link points at the **tunnel**, not Unraid's usual
`http://[IP]:[PORT]`. That convention would open a page where signing
in silently fails, because a browser will not keep a `Secure` cookie
over plain HTTP (owner decision D2). Sending people to the address
that works is worth breaking the convention for.

Labels are applied when a container is **created**, so they appear
after the next Update Stack rather than immediately.

**Where the labels live matters.** `arena-server` carries its icon in
the **image**, so it arrives with an ordinary update. `postgres` and
`init-data` run third-party images, so their labels come from the
compose file — which means a change to *those* needs a `git pull` on
the host before Update Stack.

That is the one thing a pull is still for: **image updates need
none; compose-file changes do.** Found the hard way, by pulling a new
image and still getting a blank placeholder.

## What did not change

- **`.env` still lives on the host** and is never published. Secrets
  are not in the image.
- **Data still lives in appdata** and survives every update,
  rollback and container recreation.
- **The first install** is still `UNRAID_INSTALL.md`. This document
  is about the updates after it.
- **Local development still builds from source.**
  `docker-compose.local.yml` adds the build back, because a
  developer wants the code in front of them rather than the last
  thing published.

---

## Making a release

A release tags **the exact commit CI passed**, never "whatever main is
now" (owner, 2026-11-05: ten of twenty releases had gone out before CI
ran, and one sat green for nine hours waiting for a quiet main):

```bash
python3 -I scripts/upkeep/release.py 1.44.0             # says what it would do
python3 -I scripts/upkeep/release.py 1.44.0 --publish   # creates the release
```

It finds the "Version 1.44.0" commit on main and refuses unless a CI
run on exactly that commit finished with the full suite green ("Promote
to main" succeeded; "Promote to latest" before spec 0146), then creates
the GitHub release at that commit with the notes from `CHANGELOG.md`.
Publishing it is what moves `:latest` (release.yml), and every running
server holds new rooms and games for it within about 10 minutes. Pushes made since do not matter.
