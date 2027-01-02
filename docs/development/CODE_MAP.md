# Where code goes

Proxic Arena is a Magic: The Gathering table played in a browser. Two players play a real game, and **Forge** is the only
rules engine: Arena never decides a rule itself. Around the game are the Lobby, Deck Builder, Deck Depot, Hall of
Champions, Account and Admin pages, all behind a sign-in.

```text
Browser (React)  ── /api and /ws, through the Cloudflare Tunnel or at home ──▶  arena-server (Kotlin / Ktor)
                                                                                  │
                             ┌────────────────────────────┬──────────────────────┴───┐
                             ▼                            ▼                          ▼
                  PostgreSQL (private net)     /data (decks, pictures)     forge-worker (one JVM per match)
```

Three rules shape all of it: the server is never a second rules engine (only the worker depends on Forge); Forge is pinned
by commit and not edited in place (`forge_patches/README.md`); and a viewer is never sent what they may not see, since
hiding it on the page is not hiding it.

The folders are listed next, then the rules for putting something new in them. How to build and run it all:
`DEVELOPER_SETUP.md` beside this file.

```text
AGENTS.md                  operating contract: read first
ROADMAP.md                 what is next, what was left over, how work happens
CHANGELOG.md               plain-English notes per release
VERSION                    the release number; the server build reads it
forge-pin.properties       the pinned Forge commit (no app version: a release leaves it alone)

server/                    Kotlin/Ktor: HTTP, WS, sessions
forge-worker/              Java/Maven: Forge, one JVM per match
computer-player/           the computer opponent: its code, its levels and its own patches; compiled into the worker
frontend/                  React + Vite; the board is DOM + SVG
  e2e/                     Playwright, against a running stack
  tools/                   the speed measures, the jump check and the bundle check
protocol/                  the wire (README.md) and the shared fixtures: test decks, delta boards,
                           recorded Lab games
database/                  see its README; migrations are NOT here
config/                    detekt configuration
gradle/                    the Gradle wrapper
.github/workflows/         GitHub's jobs: CI, the release, the daily and weekly runs
install/                   what a new server is installed from: README.md's Windows, Linux and Unraid files
docs/
  game/                    the rules and screens: Open Format, who sees what, the words, Deck Depot, the Hall
  architecture/            how the app is built
  development/             binding standards: screen, capitals, fonts; where new code goes; building and running it
  build-and-test/          testing standard, preflight (PREFLIGHT.md), Mechanics Lab ledger and evidence, the behaviour groups with
                           real card pictures
  features/                the specs being worked on, and their template
  decisions/               the owner's decisions and the canvas index
  operations/              Unraid install, updating, rollback, backup and restore, Discord setup, what is held about people (SECURITY.md),
                           the PostgreSQL 18 move, software index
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
scripts/art/               makes the game's drawn picture sheets
Test Deck/                 Mechanics Lab corpus (read-only input)
spikes/                    Forge's list of questions, read by a script; home of the local Forge copy
ci/tests/                  which test runs where, skip lists, decks, flake report
ci/look/                   the checks of the owner's standards (AGENTS UI rules)
ci/run/                    preflight, test-first, test stacks, release promotion
ci/speed/                  the measuring kit and the daily speed run's judge
```

- Each page has its own folder in `frontend/src` (Deck Depot is `depot`, the Deck Builder `builder`, the Hall `hall`; a
  game is `battlefield` for the screen and `match` for the connection); pieces several pages share go in `ui`, and code without a screen in
  `base`. A page's styles stand in its own folder's sheet.
- `shell/app.css` and `battlefield/game.css` hold no rules, only the list of sheets in a fixed order: where two rules
  weigh the same, the later file wins. Moving a line can change the look. The Deck Builder and Admin bring their own
  sheets with their pages (`builder/builder.css`, `admin/admin.css`), so no other page downloads them.
- In any sheet, write an animation without a name as separate properties (`animation-duration` and so on), never the
  `animation` shorthand: the build's CSS minifier turns such a shorthand into `none`, so the movement works in
  development and is dead in the built page.
- A page loaded on demand uses `lazyPage` (`frontend/src/early/lazyPage.tsx`), not React's `lazy`: React 19 holds such a
  page back up to 300 ms.
- Checks that read the game screen's files take the list from `gameFiles` in `ci/look/game-scope.mjs`, so a new folder
  is covered by itself.
- `ApplicationKt`, `auth.accounts.AdminToolKt` and the worker's `WorkerMain` are started by their full names in the build
  files: moving one means changing its name there too.
- A comment gives the reason itself, never the number of an old paper. Where the reason is that the owner chose it, it
  says "the owner's choice".
- A test file is named by what it tests. A page's unit tests stand beside its code (`Name.test.tsx`), its browser tests in
  `frontend/e2e` (a real game's begin with `match-`); the server's and the worker's in their own `src/test`, in the
  same package as the code; a Mechanics Lab game in `scripts/lab`. How to write one: `docs/build-and-test/TESTING.md`.

## A new kind of question in a game

Forge asks, the worker puts it into words, the server passes it on, the page shows it. The owner approves the look on a
canvas first. In order:

1. **Worker:** the answer to Forge's call in `forge-worker/.../worker/game/ask` (how questions work:
   `docs/architecture/MATCH_ACTION_MODEL.md`, "Questions Forge may ask"), and its row in `forge-questions.tsv`, which
   the build checks.
2. **Server:** a new field on an option goes in `DecisionOption` (`match/worker/MatchProtocol.kt`) as well: a field it
   does not know is dropped without a word.
3. **Page:** read it in `match/readDecision.ts`, word it in `match/questionWords.ts`, and show it with a click on the
   board where a click can do; otherwise with one of the window frames (`FRAMES` in
   `battlefield/windows/GameWindow.tsx`, AGENTS UI-016), with an entry in the component catalog.
4. **Hidden cards:** check who may see what the question names (`docs/game/MATCH_STATE_VISIBILITY.md`).
5. **Proof:** a Mechanics Lab game in `scripts/lab`, a browser test, a row in `docs/register/RULES_FIDELITY.md`, and
   `docs/game/RULES_COVERAGE.md` if Arena ever answers by itself.

## Before a change is finished

Read down this list for every change. A small one passes it in a minute.

1. **Its place.** It stands in the folder of the page, part or tool it belongs to, by the rules at the top of this page.
2. **One job.** A new file or class does one thing, and the change holds nothing it did not need. If a large file grew,
   the commit says why.
3. **Nothing twice.** You searched for a helper or rule that already does it. What the change replaces is gone: the old
   path, its tests, its styles and any stopgap.
4. **Nothing else moved.** The tests of what you touched pass, and a fault has a test that fails without the fix. Anything
   a player will notice was the owner's choice.
5. **The guide.** The guide that describes it says how it is now, in the same commit (AGENTS "Document map" names it).
   Finished work leaves `ROADMAP.md`.
6. **Safety.** If it touches who may do or see something, a library, a setting or the release, check that part again:
   `docs/architecture/AUTHORIZATION.md` for people, `docs/game/MATCH_STATE_VISIBILITY.md` for cards,
   `docs/operations/SOFTWARE_INDEX.md` for libraries. Write a weakness in the owner's private notes, never in the
   repository.
