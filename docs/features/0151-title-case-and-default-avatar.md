# 0151 — Titles in title case on every page; the owner's picture as the default avatar

**Status:** **Approved by the owner 2026-12-04 (by prompt)**: canvas
`local/canvases/titles-and-default-avatar.html` (the real pages on stack B, before and after). The
owner's picture is kept as `local/notes/default-avatar/owner-default-original.webp`, and the approved
face crop as `local/notes/default-avatar/owner-default-crop.png`. *(2026-12-22, a documentation check: released in 1.85.0.)*

**Owner request** (2026-12-04): "the title capitalization is not standardized lobby shows Open rooms
but … Around the Arena has the two main words capitalized which is what i want. Also if a new
user/player joins and doesnt pick an avatar the one i upload will be the default one."

**Decisions** (by prompt):
1. **"Yes, all as listed"**: page, panel, section and tab titles use title case. Every word is
   capitalized except small joining words (a, an, the, and, or, of, in, on, at, to, for, with), unless
   one comes first. Buttons (already all capitals), sentences and form labels (for example "Display
   name") are unchanged. The 17 changes:
   - Lobby: Open Rooms, Games Being Played.
   - Hall: Season N Standings, Past Seasons (tab), Playing Their Way In.
   - Deck Depot: My Decks, Shared with Me.
   - Account: Your Season, Deck Builder Computers, Sign Out Everywhere.
   - Admin: Sign-Ins, Belt and Records, Server and Checks, Email Account, Linked Computers, Before an
     Update.
   - Sign-in page: Sign In.

   New titles follow the same rule. Write it into the player-words doc
   (`docs/architecture/PLAYER_WORDS.md` or wherever titles' wording lives).
2. **"B: closer on the face"**: a player with no avatar shows the owner's picture, cropped close on
   the face, as a 128 px WebP like the other avatars (about 8 KB). It appears everywhere the grey
   outline shows today for "no avatar": Lobby, Hall, chat, rooms, the game, Account and Admin. Players
   who chose an avatar keep theirs.
3. **"A: grey outline"**: while a player's own picture is still loading, the grey outline
   (`default.svg`) still stands in for that moment, so a player with an avatar never briefly looks
   like the default.

## Checks

- Unit tests for the new titles, plus every test and e2e spec that names an old title.
- Unit tests that "no avatar" gives the new picture and "loading" gives the outline.
- `check-wording`; Phase 11 limits: the new picture is a built-in asset loaded once, with no extra
  request per player.
- Screenshots of the real pages on stack B.

## As built (2026-12-04)

**Titles** (decision 1): the 17 titles, each with its screen-reader name (the region a heading
names, the tab's name):
- `LobbyPage.tsx`: Open Rooms, Games Being Played.
- `HallPage.tsx`: Season N Standings (the title still reads `season.number`), the Past Seasons tab
  (`TABS`), Playing Their Way In (the leaderboard's heading row).
- `DecksPage.tsx`: My Decks, Shared with Me (the `DeckGroup` titles).
- `AccountPage.tsx`: Your Season, Sign Out Everywhere (the panel title; its red button keeps "Sign
  out everywhere"); `DeckBuilderLink.tsx`: Deck Builder Computers.
- Admin: `AdminPage.tsx` sidebar labels and panel titles Sign-Ins, Belt and Records, Server and
  Checks, Email Account; `AdminRecords.tsx`, `AdminEmail.tsx`, `AdminComputers.tsx` (Linked
  Computers), `AdminUpdate.tsx` (Before an Update).
- `LoginPage.tsx`: the Sign In heading only (the form's button keeps "Sign in").

Left as they were, being buttons, menu items, list names or sentences: the Admin account menu's
"Linked computers" and "Sign out everywhere", Account's "Linked computers" list name, the Admin
overview's "Sign-ins today" count, the "Records and rivalries" box name. The rule, with its small
words, is in `docs/architecture/PLAYER_WORDS.md` ("Titles in title case").

**Default avatar** (decisions 2, 3): `frontend/src/assets/avatars/no-avatar.webp`, the approved
close crop at 128 px (8,202 bytes, the canvas's `default-crop-128.webp`). In `avatars.tsx`,
`avatarUrl` gives it for no avatar (null, empty, or a name this build does not know), so every
place that draws a face through `Avatar` or `avatarUrl` gets it with no change of its own: Lobby
(players, rooms, chat), Hall, the game (seats, the caster's face in report windows), Deck Depot's
sharing, Account and Admin, disabled accounts and players missing from the list. The grey outline
(`default.svg`, now `LOADING_AVATAR`) is only the stand-in while a picture waits to load again
(spec 0060's retry). The no-avatar picture is a file, not inlined (over Vite's 4 KB limit), so it
can fail like a chosen one: it is retried the same way, with the outline meanwhile. The `<img>`
carries `data-no-avatar` so the loading measure's avatar probe (`tools/measure/loading.spec.ts`)
still counts a swap from it to a player's own picture, and does not count it as a player's face.

Phase 11 limits: one built file with one hashed address, fetched once and cached like the other
avatars; no request per player. Built size: JavaScript 1,851,547 to 1,851,260 bytes (gzip 586,132
to 586,198, +66 bytes), plus the one 8,202-byte picture.

Not done: before the Lobby's list arrives, a person the page knows nothing about yet is drawn as
"no avatar" (as before, when that was the outline); P11-E2/E5 already give the page its people's
avatars up front, so this is the rare case. Tests: `avatarRetry.test.tsx` (no avatar gives the
picture, loading gives the outline, the picture's own retry), the title tests across the Lobby,
Hall, Deck Depot, Account and Admin unit tests, and the e2e specs that name them.
