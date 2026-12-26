# 0271 — No scripted game left to luck

**Status:** **Approved by the owner 2026-12-23 (Decision 148, by prompt on Canvas 74 section 7: "A: all of it").**
Step 3 of the test deep dive's seven (Decision 146).

*(2026-12-26, a documentation check: built, in 1.124.0; tests only.)*

The drawing and the numbers: `local/notes/canvases/canvas-74-test-deep-dive/index.html` section 7.

## What the owner sees change

Fewer red CI runs that pass on the next push with nothing changed. A test game is a real game: the deck is shuffled
and an opening die roll decides who goes first. In 12 days, 14 of the 32 CI flakes were a game whose test needed a
particular card, or a particular player going first, and got it only by luck (Pick-a-Beeble's dice 7 times,
Willbender and Jotun Grunt on who went first, a close-up test whose dealt land matched the card's own picture).
**Example:** the casting-dock test shuffled a 60-card deck and waited up to 7 minutes for Swords to Plowshares and
Archon's Glory to both turn up. Now the host opens with them every game.

Nothing a player sees changes.

## Scope

1. **A deal can hand out a two-faced card** by its front face's name ("Delver of Secrets"): the deck lists it by both
   faces, the card in the library answers to its front (`LabDeal.count`, worker; test-only, behind the existing
   `PROXIC_TEST_DEALS` / Lab deal switch).
2. **The browser game tests that needed particular cards are dealt**, each naming its cards in the test itself (no
   hidden per-deck defaults): the 22 found by the 2026-12-23 sweep, and any further one the check below found. Luck
   workarounds made dead by the deal (mulligan-until-it-comes loops) are removed.
3. **The Lab's seat 1 plays first** unless a game says otherwise (`lab.py` `Game.first`; the 22 scenarios that answer
   the roll themselves keep their answer). Before, the roll's winner always played first.
4. **No Lab scenario replays its own games**: `tries=2` is gone from the 17 scripts that had it. In the last 25 runs on
   main a replay fired once (check-dice's ignore game, fixed the same day). CI's one replay of a scenario that never
   reached its moment (TEST-013 item 4) is unchanged.
5. **The check** (`ci/check-luck.mjs`, CI's checks job and the preflight's gate): every `startAMatch` in
   `frontend/e2e` passes a `deal` or has a `// luck: <reason>` comment just above it; every Lab scenario CI plays
   deals its games (or plays another script's games that do) or has a `# luck: <reason>` line; no Lab scenario passes
   `tries=` above 1.

## Rules

- AGENTS TEST-013 item 5 (added with this spec, owner by prompt); its gate is `node ci/check-luck.mjs` and its
  `--self-test`.
- A `luck:` reason must be true: it says why any shuffle and either seat first is fine for that test (chat, a faked
  socket, an all-Mountain deck, a bot that plays anything).

## Checks

- `LabDealTest.aTwoFacedCardIsDealtByItsFrontName`: the deck's "Delver of Secrets // Insectile Aberration" deals by
  "Delver of Secrets", not by its back face, and not from a deck without it.
- `node ci/check-luck.mjs --self-test`: a dealt game, a game with a reason, an undealt game (flagged on its line), an
  undealt game with other options, the helper's own definition; Lab deals by key, keyword and `deal=`, a reason, a
  replay, a part of a dealt script, the group recipes.
- The dealt browser specs run on the local stacks (the preflight selects every changed spec); the whole Lab runs on CI
  from a branch first (spec 0269), since `scripts/lab.py` and the worker changed.

## As built (2026-12-23)

- The Lab on CI from a branch first (spec 0269): run 51504886620 passed on the four Lab machines with seat 1 playing
  first and no script replaying its games.
- The preflight on stacks B, C and E (stack D did not start: its database holds a draft of another builder's
  database update, left alone): the gate passed, and 301 of 302 browser tests passed, every newly dealt spec among
  them. The one failure, `e2e/match-cast-at-stack.spec.ts`, is not this spec's: it was already dealt, and nothing here
  touches it, its deck or its helpers. On stack C alone it failed 5 of 15 runs, all while the PC was busy, whichever
  seat went first (a temporary log, removed). It is an Open row in ROADMAP's flake list, for step 4.
- The time limits the dealt specs had are kept as they were: shorter limits from a dealt game are for step 5 to
  measure, not to guess.
- `e2e/match-speed.spec.ts` keeps its shuffled game, with a `luck:` reason. Dealt, CI's 4x run failed both attempts
  (run 51529566432: a cast's page JavaScript 48.36 and 47.61 ms per update against 41). The dealt cast moment
  catches 13-14 game updates where the shuffled games caught about 37 (run 51512890601: 34.18 ms over 37), and a
  moment with fewer updates reads higher per update (the spec's own note). Its limits were measured on shuffled games
  (spec 0152), so a dealt speed game needs its limits re-measured first: step 5's work, not a guess here.
