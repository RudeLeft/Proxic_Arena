# Where code goes

README's folder layout names the folders. These are the rules for putting something new in them.

- Each page has its own folder in `frontend/src`; pieces several pages share go in `ui`, and code without a screen in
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
- A test file is named by what it tests.
