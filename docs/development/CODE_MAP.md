# Where code goes

README's folder layout names the folders. These are the rules for putting something new in them.

- Each page has its own folder in `frontend/src` (Deck Depot is `depot`, the Deck Builder `builder`, the Hall `hall`; a
  game is `battlefield` for the screen and `match` for the connection); pieces several pages share go in `ui`, and code without a screen in
  `base`. A page's styles stand in its own folder's sheet.
- `shell/app.css` and `battlefield/game.css` hold no rules, only the list of sheets in a fixed order: where two rules
  weigh the same, the later file wins. Moving a line can change the look.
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
