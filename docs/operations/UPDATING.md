# Updating the server

This is about the owner's server. How to update one installed from `README.md` is in `README.md`.
To go back a version on one of those (Unraid or Portainer), read "Rolling back" below first, then change `:latest` to the
version, e.g. `:1.154.0`, in both places in its compose file (`setup` and `arena-server`) and update the stack. Never go
older than 1.154.0, the first release these files work with.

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

That is the whole procedure. The rest of this page says why it works, how to
confirm it worked, and what to do when it does not.

## An update never ends a game

**Releases only** (owner's choice). Unraid pulls `:latest`, and `:latest`
moves only when a version is released: `scripts/upkeep/release.py` publishes the GitHub
release, and `.github/workflows/release.yml` retags that commit's tested image
(`:<sha>`) as `:latest` and `:<version>`. Every other green push to main
moves `:main` (and `:<sha>`), which Unraid never pulls, so Check for
Updates is quiet between releases. A draft or pre-release moves nothing.
To put a release on `:latest` again by hand: Actions, Release, Run
workflow, with its tag (and "Only say what would move" off).

**The server notices.** Every 10 minutes (`PROXIC_RELEASE_CHECK_MINUTES`;
0 turns it off) the server asks GitHub for the newest published release
(nothing about the server or its players is sent). When that is newer
than itself, **Hold New Games** (Admin, Server and Checks) turns on by
itself:

- no new room opens and no new game starts; every page shows the blue
  Update notice, top right, "An Update Is Coming", until the hold ends;
- games being played carry on to the end;
- a room with no game gets 10 minutes (its players see the count), then
  closes and its players are told why.

**Safe to update.** Admin, Server and Checks, "Before an Update" lists the games and
rooms still open, then says "Update 1.83.0 is ready -- safe to update
now: no games, no rooms". The administrators (accounts with the
administrator role and an email address) get one email when it becomes
safe, if the Email Account tab's account is set up. Then press Check for Updates
and Update Stack.

The same switch, **Hold New Games**, holds by hand (with no release).
Switching it off cancels the automatic hold for that release; a newer
release holds again.

**Safety net: up to 2 hours.** If the server is told to stop while a game
is running anyway (Update Stack pressed early, a restart), it holds and
waits for the games to end, up to 2 hours (`PROXIC_STOP_WAIT_MINUTES`).
Then it stops: the players of a game still running are told, and
it counts as no result. `stop_grace_period: 2h5m` in
`docker-compose.yml` and `docker-compose.unraid.yml` lets Docker wait
that long; Compose Manager's window spins while it waits. **Not yet seen
on the owner's Unraid:** it needs one real test there (start a game,
press Update Stack, and watch the container stay up until the game ends
or the 2 hours pass). The local and CI stacks set both settings to 0, so
tests never ask GitHub and a restart never waits.

> **One kind of update is not two clicks: a new major version of
> PostgreSQL.** It cannot open the old one's files, so it is a backup, a
> move and a restore, done once, by hand, with the site down for a while.
> [`POSTGRES_18_UPGRADE.md`](POSTGRES_18_UPGRADE.md) is the runbook for
> 16 to 18. The live server is on 18; the runbook matters only for a server or local
> stack still on 16. Do not `git pull` the compose files there without it:
> the database refuses to start (and loses nothing) until its steps are done.

---

## How an update is made

```text
node ci/run/test-first.mjs: the commit runs on a test branch, test/<sha>
   -> build the candidate image          ghcr.io/...:ci-<sha>
   -> static analysis + the frontend tests
   -> the server tests                   against that image's Forge
   -> the browser tests and the          against that image, running
      Mechanics Lab checks
   -> all green? main moves to that commit, and main's run only retags the
      tested image main and <sha>
   -> a release (scripts/upkeep/release.py): retag that commit's image latest
      and <version> (release.yml)
   -> Unraid: Check for Updates -> Update Stack
```

**Nothing becomes `main` until the tests pass, and nothing becomes
`latest` until a release is made from a commit that passed them.** Deploying
is two clicks, which makes a bad build as easy to ship as a good one, so the
gate stands before the button.

The image is built once and **promoted by retagging**, never rebuilt
for publication. The bytes you deploy are the exact bytes that
passed; a gate that tests one build and ships another is not a gate.

If a run fails, no new image appears, your Update button stays quiet,
and the server keeps running what it was running.

The host pulls a finished image. It never compiles anything. An ordinary
update never needs the repository either; a change to the compose files does
(a `git pull`, see "Icons on the Docker tab").

- **A push to main never cancels the run in progress.** It waits; a
  burst of pushes becomes one follow-up run of the newest commit.
- **A push that changes only documentation** (`.md` files and `docs/`,
  never `docs/build-and-test/`, `Test Deck/`, `ci/` or `.github/`) runs the
  checks alone, about three minutes, and publishes nothing: the image
  would be the same. It is compared with the last fully tested commit
  (the revision on `:main`), so a code change folded into it is still
  tested; anything uncertain runs the full suite (`ci/run/changes.py`).

### How the GitHub run is laid out

GitHub runs at most 20 jobs of a free account at once, and the jobs that
start after the build are exactly 20 machines
(`node ci/run/preflight.mjs --self-test` counts them). **Add no machine
without taking another away, or a job waits.**

| Machines | What they run |
| --- | --- |
| 1 | Server tests part 1, the image's Alpine and new-install checks, then the Lab's two timing benchmarks |
| 6 | The Mechanics Lab, dealt by measured time (`ci/tests/lab-shard.py`, times in `ci/tests/lab-durations.json`) |
| 9 | The browser game specs (`match*.spec.ts`), dealt by measured time (`ci/tests/browser-shard.mjs`, times in `ci/tests/browser-durations.json`) |
| 2 | Every other browser spec; the second, "other 2/2", then runs server tests parts 2 and 3 |
| 2 | "Other engines": Firefox and WebKit each load every page, check a hidden tab and the WebP pictures, and play a game to its end |

- A failure in Firefox stops a release; one in WebKit (Safari) does not
  (AGENTS UI-007).
- A green run takes about 25 minutes.
- A browser test gets one retry. A test that passed only on it is listed
  as a flake in the run's summary, never a quiet pass (AGENTS TEST-013).

### Testing on this PC first

**Before every push, the preflight:** `node ci/run/preflight.mjs` builds the
image once, runs the gate, then the browser spec files the change itself
edits, on one test stack. `node ci/run/test-first.mjs` then runs everything on
GitHub, and moves main only when it is green. See
`docs/build-and-test/PREFLIGHT.md`.

**Before committing a new or changed browser spec**, run it at CI speed
on the local stack: `node ci/speed/ci-speed.mjs <spec> ...` (from the project
folder). It slows every page's CPU 4x and runs each spec after
the one that runs before it on its CI machine, the way CI does; `--whole`
runs that machine's whole list, `--dry` prints the plan. A runner is
several times slower than this PC, so failures seen only on CI are
usually timing. One run at a time on a stack: it uses that stack's shared
test accounts.

**A second local stack** lets two test runs go at once: one run per stack,
each with its own database and test accounts.

```bash
bash ci/run/local-stack-b.sh
```

It builds the stack, waits for it, and creates the same test accounts CI does;
`bash ci/run/test-stack.sh <letter>` does the same for stack c, d, e...
Point a run at it with `PROXIC_E2E_URL=http://127.0.0.1:8081` and, for
the specs that reach into the server,
`PROXIC_E2E_CONTAINER=proxic-arena-b-arena-server-1`.
The first stack keeps 8080 and the project name `proxic-arena`.

**A local stack whose volume PostgreSQL 16 made** stops at its database
(`Error: in 18+, these Docker images are configured...` in the postgres log;
nothing lost). To keep its data, dump it from 16 and restore it into a new volume (the
order is `POSTGRES_18_UPGRADE.md`'s; its folders are Unraid's), or, for test data only, `docker compose -p <project> down -v` and make the stack again.

---

## Confirming an update landed

```text
https://proxic.barnflix.net/api/version
```

Open it in a browser where you are signed in, or read the **Version** row on
the Admin page's **Server and Checks** tab, which shows the version and a
short build id.

```json
{"proxicVersion":"1.118.0", ..., "buildId":"20ff103895e348ed58f6c7f5ae0730a8c5bf40b2"}
```

`proxicVersion` is the release that is running and `buildId` its commit.
Compare them with the latest release on GitHub: `main` can be ahead of it.

**Three places say the same thing:**

| Where | How |
| --- | --- |
| the container log | the server's first own line at startup |
| the API | `/api/version` |
| the image, with nothing running | Docker tab, or `docker inspect` |

Use the log line when something is wrong,
because it comes before the server does anything that can fail. Two
things can come first: a startup refusal (a missing or placeholder
secret), which prints its reasons and exits with code 78 before this
line, and Ktor's own startup lines.

```text
Proxic Arena 1.118.0 · protocol 1 · forge-2.0.16 · build 20ff103895e348ed58f6c7f5ae0730a8c5bf40b2
```

A **local** build reports `dev` unless the shell told it otherwise. With the
recipe in `docker-compose.local.yml` (`export PROXIC_BUILD_ID=...`), a local
build made from uncommitted changes reports `-dirty`. That matters more
than the sha: a build that looks like a clean commit and is not is
worse than one that admits it.

Database migrations apply themselves when the new container starts:
watch for `flyway applied=N` in the log if a release includes schema
changes. If one fails, the server does not start: the log's last line
begins `Database update failed:` and the container restarts and says it
again until the cause is fixed (`troubleshooting/FOUNDATION.md`).
Rolling back to the previous image starts the Arena
again; see "Rolling back" for what that means for updates already applied.

---

## Playing one real game against the live site (optional)

To check an update end to end (two players, a real Forge game,
hidden hands, pictures, a reload mid-game, a normal finish), run from
the repository on your PC:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\upkeep\run-production-check.ps1
```

It asks for RudeLeft's and Pat's sign-in emails (or
give them as `-HostEmail` and `-GuestEmail`) and their passwords (not
shown as you type, and never saved), plays one game on
`https://proxic.barnflix.net` with a deck RudeLeft has shared with
Pat, and writes screenshots and `report.json` to
`frontend\test-results\production\`. It deletes nothing, and refuses
to start if either player is already in a room or a match. The test is
`frontend/e2e/production.spec.ts`.

**Never point the ordinary browser tests at the live site:** several of them
delete every deck the signed-in account owns, close its room and abandon its
game. Only `frontend/e2e/production.spec.ts` is safe there.

---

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

**Then switch Hold New Games off** (Admin, Server and Checks). The older
server sees the release you left as a newer one, and within a minute it
holds: no new room or game until the switch is off. Switched off, it stays
off for that release until the server restarts; then switch it off again. A
newer release holds as usual.

Data is unaffected: it lives in `/mnt/user/appdata/proxic_arena/v2/`,
not in the image. **Migrations are the exception:** rolling the code
back does not roll a schema change back. Before going back, see what
changed in the database between the two releases, on your PC:

```bash
git fetch --tags
git diff --stat v<older> v<newer> -- server/src/main/resources/db/migration
```

Nothing listed: go back. New files listed: read them. A table or a column that
was only added, and may be left empty, does not trouble the older server. If
something was removed, renamed, or must now be filled in, the older server can
fail on it: fix forward with a new release, or restore the backup made before
the update (`BACKUP_AND_RESTORE.md`), which loses what happened since.

---

## When the GUI will not do it

**"Check for Updates" says nothing changed.** Usually nothing has been
released: `:latest` moves only when a release is published. Just after
a release, its Release run may still be going or have failed; the
Actions tab on GitHub says which.

**It updated, but the site looks the same.** Check `buildId` first.
If it changed, the server is new and the browser is holding the old
page: hard-refresh with Ctrl+Shift+R. If it did not change, the pull
did not reach the container; use the terminal form below.

**The terminal form, when you want certainty:**

```bash
cd /mnt/user/appdata/proxic_arena/src && docker compose pull && docker compose up -d --force-recreate
```

`--force-recreate` is the part that matters. Compose decides whether to
replace a container from its settings, so a new image behind the same tag can
leave the old container running.

**The image will not pull** (`denied` or `unauthorized`). The package
must be public for the host to pull without credentials. If that ever
changes: GitHub → the repository's **Packages** → `proxic_arena` →
**Package settings** → visibility **public**.

---

## Icons on the Docker tab

Containers made by Compose have no Community Applications template, so
Unraid would show a blank placeholder. It reads two labels off a container
instead, which the project sets:

```text
net.unraid.docker.icon   the Proxic Arena badge, served from this
                         repository over raw.githubusercontent
net.unraid.docker.webui  https://proxic.barnflix.net
```

All three containers carry the icon, so the stack reads as one application.

The WebUI link points at the **tunnel**, not Unraid's usual
`http://[IP]:[PORT]` (owner's choice). That address would open a page where
signing in is refused, because it needs https.

Labels are applied when a container is **created**, so they appear
after the next Update Stack rather than immediately.

**Where the labels live matters.** `arena-server` carries its icon in
the **image**, so it arrives with an ordinary update. `postgres` and
`init-data` run third-party images, so their labels come from the
compose file, and a change to *those* needs a `git pull` on
the host before Update Stack. **Image updates need no pull;
compose-file changes do.**

## What an update never touches

- **`.env` lives on the host** and is never published. Secrets
  are not in the image.
- **Data lives in appdata** and survives every update,
  rollback and container recreation.

The first install is `UNRAID_INSTALL.md`. Local development builds from
source: `docker-compose.local.yml` adds the build.

---

## Making a release

A release tags **the exact commit CI passed**, never "whatever main is
now" (owner's choice). It needs the owner's yes, and a GitHub CLI (`gh`) signed in to the repository.

**First the version commit,** the newest commit of the change:

1. `VERSION`: the new number.
2. `CHANGELOG.md`: a section at the top, `## 1.44.0 — 2026-11-05`, in plain words for the players. The GitHub
   release carries the same text; without the section the script refuses.
3. The latest version and its date where a guide names it (`git grep` the old number).
4. Commit with exactly this message's first line: `Version 1.44.0`. The script finds the commit by it.
5. `node ci/run/test-first.mjs` tests it on GitHub and moves main to it when everything is green.

**Then the release:**

```bash
python3 -I scripts/upkeep/release.py 1.44.0             # says what it would do
python3 -I scripts/upkeep/release.py 1.44.0 --publish   # creates the release
```

It finds the "Version 1.44.0" commit on main and refuses unless a CI
run on exactly that commit finished with the full suite green ("Promote
to main" succeeded). Then it creates
the GitHub release at that commit with the notes from `CHANGELOG.md`, and
attaches the install files (`install/`) `README.md` links to.
Publishing it is what moves `:latest` (`release.yml`), and every running
server holds new rooms and games for it within about 10 minutes. Pushes made
since do not matter.
