# 0269 — The Mechanics Lab before main: a worker change runs CI's Lab on a branch first

**Status:** **Approved by the owner 2026-12-23 (Decision 146, by prompt on Canvas 74 section 6: "Lab on CI, branch
first").** Step 2 of the test deep dive's seven (Decision 146).

*(2026-12-26, a documentation check: built, then replaced on 2026-12-24 by spec 0280 stage 1: `ci/test-first.mjs` runs every test on a
branch before main. `ci/lab-first.mjs` and `lab_only` below are gone.)*

The drawing and the numbers: `local/notes/canvases/canvas-74-test-deep-dive/index.html` (sections 1, 5 and 6). The
data behind section 5: every failed CI run on main from 2026-12-11 to 2026-12-23, sorted one failure at a time
(`local/tmp/flake-brainstorm/all.jsonl`, kept outside git).

## What the owner sees change

Main goes red less often. In those 12 days the Mechanics Lab went red on main 18 times for a real change that its
checks had not been updated for: the change reached main first, and only CI's Lab caught it, about 30 minutes later.
**Example:** spec 0232 switched the game's words to digits, so "Alice put all six on your Grizzly Bears" became "all
6". The Lab still expected "six", and 9 Lab checks failed in one run until they were updated. Every Lab breakage that
could be traced began with a push that changed the worker (which writes what players are told) or the Lab's own
scripts. Under this spec such a push plays CI's Lab on a branch first, and reaches main only once it passes.

Nothing a player sees changes.

## How it works

1. **Which changes.** `ci/lab-first.mjs` `labTouched`: anything under `forge-worker/` or `forge_patches/`,
   `forge-pin.properties`, `Test Deck/` (the Lab's corpus), `scripts/lab*.py`, every script CI's Lab job runs (its
   scenario list and the checks over its games, read from the job in `ci.yml`, so the two cannot drift),
   `ci/lab-shard.py`, `ci/lab-durations.json` and `ci/lab-first.mjs` itself. Pages, the server, the protocol's
   documents, documentation and the rest of CI's tooling do not need it.
2. **CI's Lab alone.** `ci.yml`'s manual start (`workflow_dispatch`) takes `lab_only`. With it, only the image build,
   the four Mechanics Lab machines and the two jobs that read their games run (`Every answered question was asked`,
   `Every credited behaviour group was witnessed`); the checks job, the server tests, the browser tests and the other
   engines are skipped. A branch run never publishes (the publish job is main's alone).
3. **From the preflight.** `node ci/preflight.mjs` names the Lab files the change touches. If there are any, it needs
   the change committed (the Lab runs from a pushed commit; otherwise it stops at once and says so), pushes HEAD to
   `refs/heads/lab-first/<sha>`, starts the Lab-only run there, does all its own work meanwhile, waits for the run,
   and deletes the branch. It passes only if every Lab machine, the build and both readers passed. A passed Lab-first
   run of the same commit is reused. `node ci/lab-first.mjs` does the same alone; `--touched` says whether a change
   needs it.
4. **Why not on this PC.** One Lab game uses about 1 GB while it plays, and with other builders' stacks running about
   4 GB was free (measured 2026-12-23). The whole Lab (about 4.3 hours of games) would take 26 to 53 minutes here,
   depending on memory. On CI it takes 19 to 29 minutes on four machines, and needs nothing from this PC.

## Rules and boundaries

- AGENTS TEST-013 item 1 (amended with this spec, owner by prompt): before pushing a change the Lab can see, the
  preflight's Lab-first run must pass.
- Full Lab and full browser suite still run on every pushed commit on main (TEST-013 item 2): this adds a run, it
  replaces none.
- No game code, no Forge, no protocol change.

## Checks

- `node ci/lab-first.mjs --self-test` (CI's checks job and the preflight's gate): the Lab scripts are read from
  `ci.yml`'s Lab job (more than 90, each one existing, the dice, wording, deltas and groups-5 scripts among them); ten
  worker, Forge, corpus and Lab-script paths need the Lab and eight page, server, document and tooling paths do not;
  the verdict passes a full run and fails a failed Lab machine, a skipped reader and a run with no Lab machine.
- `node ci/preflight.mjs --self-test`, and `--plan` names the Lab-first run.
- The real thing, once: this spec's own commit touches `ci/lab-first.mjs`, so its preflight runs the first Lab-first
  run on CI; its link and result go in the As built note.

## As built (2026-12-23)

- The first Lab-first runs, both started by the preflight because this spec's commit touches `ci/lab-first.mjs`:
  run 51460381989 (before the rebase) and run 51466600984 (the commit pushed), each passed on the four Lab machines,
  the checks job, server, browser and engine jobs skipped; the preflight waited about 14 minutes past its own work,
  and the branch was deleted afterwards both times.
- Found on the way: `e2e/pages-0259.spec.ts` item 5 failed on a local stack kept between preflights (Pat already owned
  its deck, 409 "You already have this deck"); it now clicks that deck. CI's stacks are fresh, so CI never saw it.
