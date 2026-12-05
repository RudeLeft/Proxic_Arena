# 0151 — Titles in title case on every page; the owner's picture as the default avatar

**Status:** **Approved by the owner 2026-12-04 (by prompt)**: canvas
`local/canvases/titles-and-default-avatar.html` (the real pages on stack B, before and after). The
owner's picture is kept as `local/notes/default-avatar/owner-default-original.webp`, and the approved
face crop as `local/notes/default-avatar/owner-default-crop.png`.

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
