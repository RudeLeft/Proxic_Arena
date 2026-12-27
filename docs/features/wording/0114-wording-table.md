# 0114 wording table: player pages, errors and emails

Generated 2026-11-20 for spec `docs/features/0114-wording-player-pages.md` from the three
window-wording lists in the working folder (outside the repo):
`Window wording list 2026-11-19.md` (List 1), `... - second sweep.md`
(List 2) and `... - third pass.md` (List 3). The owner's rules (decisions
2026-11-19b) are applied to the "After" column: "color"; the
type-line dash only; printed game terms and game values (damage, life,
power, a die roll) keep their digits; counts of one to ten in sentences
as words, bigger counts as digits; no code words. Where a list's rewrite broke a
rule, the correction from List 3 §5 or List 2 §3 replaces it (named in
"Why").

An "After" cell in quotes is the exact line. A cell that describes the
change ("build our own from ...", "one clean-up on every prompt") is
the builder's instruction for a family of lines; the builder records the
exact words chosen in the spec's As built. Ids (`W2-NNN`) are for
tests and the As built; they are stable once the spec is approved.

158 lines.

*(2026-12-22, a documentation check: the rows for an `aria-label` or other words only a screen reader read are no longer on
the page since spec 0260 item 4 (Decision 125). The rows are not edited.)*

*(2026-12-07, a documentation check: the rows are as approved and are
not edited. Later approved specs changed these lines: W2-008 (spec 0138,
`AccountPage.tsx` `DISPLAY_NAME_HINT`); W2-010, W2-011, W2-109, W2-110
(spec 0154: usernames removed, no username rules or hints remain);
W2-018 and W2-149 (spec 0154: "The email or password you entered is
incorrect." and "Choose a player from the list."); W2-016 (spec 0138: a
"Change avatar" / "Close" toggle); W2-025 (spec 0144: "Last seen two
hours ago"); W2-038 and W2-039 (spec 0133: "Online N" / "Offline N",
"Nobody else is online right now."); W2-045 (specs 0137 and 0145: "60
cards", "60 cards · shared by Ash"); W2-050 (spec 0137: "Different");
W2-058 (specs 0134 and 0142: the Belt's three days); W2-061 (spec 0151:
"Playing Their Way In"); W2-065 (spec 0134: "#", read as "Rank");
W2-086 and W2-087 (spec 0147: "... is not a PNG, JPEG or WebP file.").
The Where column is as of 2026-11-20: `AvatarPicker` (W2-016),
`SharePanel` (W2-051, W2-052; now `ShareLine`) and `Usernames` are
gone; `hall.ts badgeTip` (W2-070 to W2-073) is `hallBadges.ts`
`badgeTip`; `compressionRejection` (W2-126) is
`PackageInspector.ratioRejection`.)*

| Id | From | Where (file, symbol) | Today | After | Why |
|---|---|---|---|---|---|
| W2-001 | List 2 §2b | `forge-worker/.../worker/ForgeRuntime.java` Resolution.notFound (shown by server DeckImporter.notPlayable) | Line 12, Foo: Forge does not know a card named "Foo". | Line 12, Foo: Arena doesn't know this card yet. | Engine name "Forge" in a line every Deck Builder / Deck Depot player sees when a card is unknown (breaks the no-"Forge" rule); lower-case "Line N, Name:" glue |
| W2-002 | List 2 §2c | `frontend/src/fieldChecks.tsx` passwordRule | At least ${MIN_PASSWORD} characters | At least 12 characters | Small number as digits (12); rule: words for one to ten only |
| W2-003 | List 2 §2c | `frontend/src/fieldChecks.tsx` passwordRule | ${rule} · ${MIN_PASSWORD - password.length} more | At least 12 characters: ${words(n)} more to go | Digits for a small count; dot-joined fragment ("At least 12 characters · 3 more"); rule: words for one to ten only |
| W2-004 | List 2 §2c | `frontend/src/fieldChecks.tsx` passwordRule | Not only spaces | It can't be only spaces | Fragment, unclear |
| W2-005 | List 2 §2c | `frontend/src/fieldChecks.tsx` passwordMissing | a password of at least ${MIN_PASSWORD} characters | a password of at least 12 characters | Small number as digits; rule: words for one to ten only |
| W2-006 | List 2 §2c | `frontend/src/fieldChecks.tsx` passwordMissing | ${MIN_PASSWORD - password.length} more password characters | one more password character / ${words(n)} more password characters | Digits; says "1 more password characters" when one is missing |
| W2-007 | List 2 §2c | `frontend/src/fieldChecks.tsx` displayNameMissing | a shorter display name (${length - MAX_DISPLAY_NAME} too many characters) | a shorter display name (one character too many / ${words(n)} characters too many) | Digits; "1 too many characters" grammar |
| W2-008 | List 2 §2c | `frontend/src/AccountPage.tsx` AccountPage (display-rule) | Required, up to {MAX_DISPLAY_NAME} characters | Needed, up to 12 characters | Small number as digits (12); terse fragment; rule: words for one to ten only |
| W2-009 | List 2 §2c | `frontend/src/JoinPage.tsx` JoinPage (join-name-hint) | What other players see, up to {MAX_DISPLAY_NAME} characters. You can change it later. | What other players see, up to 12 characters. You can change it later. | Small number as digits (12); rule: words for one to ten only |
| W2-010 | List 2 §2c | `frontend/src/JoinPage.tsx` JoinPage (missing) | a username (3 to 32 letters or digits) | a username (three to 32 letters, digits, dots, underscores or hyphens) | Digits for small number; also wrong: dots, underscores and hyphens are allowed too |
| W2-011 | List 2 §2c | `frontend/src/JoinPage.tsx` JoinPage (join-username-hint) | What you sign in with: 3 to 32 letters, digits, dot, underscore or hyphen | What you sign in with: three to 32 letters, digits, dots, underscores or hyphens | Digits; missing articles/plurals ("dot, underscore or hyphen") |
| W2-012 | List 2 §2c | `frontend/src/JoinPage.tsx` JoinPage (dead link) | It may have been used already, cancelled, or it expired. Ask whoever invited you for a new one. | It may have been used already or canceled, or it may have expired. | Broken parallel grammar ("been ... cancelled, or it expired"); owner: American spelling (List 3 §5) |
| W2-013 | List 2 §2c | `frontend/src/ResetPage.tsx` ResetPage (dead link) | It may have been used already, replaced by a newer one, or it expired after an hour. | It may have been used already or replaced by a newer one, or it may have expired (links last an hour). | Broken parallel grammar |
| W2-014 | List 2 §2c | `frontend/src/AccountPage.tsx` AccountPage.everywhere | Signed out of ${revoked} session(s) everywhere. | Signed out of one session. / Signed out of ${words(n)} sessions. You'll be taken to sign in. | "(s)" plural, digits for a small count, "everywhere" redundant with a count |
| W2-015 | List 2 §2c | `frontend/src/AccountPage.tsx` AccountPage (sessions button) | Sign out all | Sign out everywhere | Fragment; heading next to it says "Sign out everywhere" |
| W2-016 | List 2 §2c | `frontend/src/AccountPage.tsx` AvatarPicker | Choose an avatar (${AVATARS.length}) | Choose an avatar | Bare count in brackets reads like code |
| W2-017 | List 2 §2c | `frontend/src/LoginPage.tsx` SignInNotice (TOO_MANY_ATTEMPTS) | This is a throttle, not a lock. Nothing has been disabled, and no one can lock you out by guessing. | This is only a short wait, not a lock. Nothing has been switched off, and no one can lock you out by guessing. | Jargon "throttle" |
| W2-018 | List 2 §2c | `frontend/src/auth.ts` login (fallback detail) | That username and password do not match. | Keep this for a 401 only; otherwise: "Signing in didn't work just now. Try again in a moment." | Fallback used for ANY failed reply without a detail (a 500, a proxy error page), so a server fault is told to the player as a wrong password |
| W2-019 | List 2 §2c | `frontend/src/lobbyView.ts` closesSoon | Closes in ${hours}h / Closes in ${minutes}m | Closes in two hours / Closes in 45 minutes / Closes in one minute | Abbreviations (h, m) and digits |
| W2-020 | List 2 §2c | `frontend/src/lobbyView.ts` agoText | ${minutes} min ago | five minutes ago / one minute ago | Abbreviation "min"; small numbers as digits |
| W2-021 | List 2 §2c | `frontend/src/lobbyView.ts` agoText | ${hours}h ago | two hours ago / an hour ago | Abbreviation "h"; digits |
| W2-022 | List 2 §2c | `frontend/src/lobbyView.ts` agoText | ${days} days ago | three days ago | Small number as digits |
| W2-023 | List 2 §2c | `frontend/src/lobbyView.ts` statusOf | Away ${minutes} min | Away for five minutes | Abbreviation and digits; fragment |
| W2-024 | List 2 §2c | `frontend/src/lobbyView.ts` statusOf | Away ${Math.floor(minutes / 60)}h | Away for two hours / Away for an hour | Abbreviation and digits |
| W2-025 | List 2 §2c | `frontend/src/lobbyView.ts` statusOf | Offline · last seen ${agoText(seen, now)} | Offline · last seen two hours ago | Inherits "3h ago" abbreviations |
| W2-026 | List 2 §2c | `frontend/src/lobbyView.ts` roomLine | ${open} ${open === 1 ? "seat" : "seats"} open | One seat open / Two seats open | Digits for a small count |
| W2-027 | List 2 §2c | `frontend/src/lobbyView.ts` playerRows (blocked why) | Only the host of a room invites | Only the room's host can invite players | Awkward, reads as a rule fragment |
| W2-028 | List 2 §2c | `frontend/src/lobbyView.ts` playerRows (blocked why) | One invitation at a time | You can send one invitation at a time | Fragment |
| W2-029 | List 2 §2c | `frontend/src/lobbyView.ts` playerRows (where) | In a match | In a game | Same state is "In a game" in roomStatus/roomLine; two words for one thing |
| W2-030 | List 2 §2c | `frontend/src/lobby.ts` closedBecause (AWAY) | You were away for 10 minutes, so you left the room. | You were away for ten minutes, so you left the room. | Small number as digits |
| W2-031 | List 2 §2c | `frontend/src/lobby.ts` idleWords | 1 hour / ${minutes / 60} hours / 1 minute / ${minutes} minutes | one hour / two hours / one minute / 30 minutes (words up to ten) | Digits for small numbers (feeds "This room closed after 2 hours with nothing happening.") |
| W2-032 | List 2 §2c | `frontend/src/lobby.ts` matchFailed / TERMINATED notice | The match did not start. / The match was abandoned. / The game took too long to start. | Pick one word ("game"): "The game did not start. The room is open again." | "match" and "game" used for the same thing in neighbouring lines |
| W2-033 | List 2 §2c | `frontend/src/LobbyPage.tsx` YourRoom (warning) | This room closes in {warning === 1 ? "1 minute" : `${warning} minutes`} because nothing has happened. | This room closes in one minute (or five minutes) because nothing has happened. | Small numbers as digits |
| W2-034 | List 2 §2c | `frontend/src/LobbyPage.tsx` YourRoom (open seat line) | Invited: Accept Pending | Invited, waiting for an answer | Title Case, code-like status fragment |
| W2-035 | List 2 §2c | `frontend/src/LobbyPage.tsx` YourRoom (deck option) | {name} ({deck.totalCards} Cards) | {name} (60 cards) | Capital "Cards" mid-sentence |
| W2-036 | List 2 §2c | `frontend/src/LobbyPage.tsx` YourRoom (no decks link) | Go to Deck Depot to Import a Deck | Go to the Deck Depot to add a deck | Title Case; missing article |
| W2-037 | List 2 §2c | `frontend/src/LobbyPage.tsx` YourRoom (pa-room-taken, screen reader) | {room.members.length}/{room.desiredPlayerCount} | One of two seats taken | Read aloud as "1 slash 2" |
| W2-038 | List 2 §2c | `frontend/src/LobbyPage.tsx` PlayersPanel | {onlineCount} online | Three online / Nobody else online | Digits for small count |
| W2-039 | List 2 §2c | `frontend/src/LobbyPage.tsx` PlayersPanel (offline toggle) | Offline · {offline.length} | Offline (four players) / Four offline | Bare count after a dot |
| W2-040 | List 2 §2c | `frontend/src/LobbyPage.tsx` Dialog (close button aria-label) | Put this aside for now | Close | Odd label for a dialog close; on the Remove dialog it means "Keep them" |
| W2-041 | List 2 §2c | `frontend/src/LobbyChat.tsx` ChatPanel (unread) | {unread} new | Three new / One new message | Digits for small count |
| W2-042 | List 2 §2c | `frontend/src/LobbyChat.tsx` ChatMessage (reaction aria-label) | ${emoji} ${who.length}: ${names} | ${emoji} from Pat and Sam | Code-like fragment read aloud ("thumbs up 2: Pat, Sam") |
| W2-043 | List 2 §2c | `frontend/src/LobbyChat.tsx` ChatMessage (pick aria-label) | React ${emoji} | React with ${emoji} | Missing word |
| W2-044 | List 2 §2c | `frontend/src/notices.ts` lobbyNoticeOf (problem title) | That couldn't be done | That didn't work | Vague, says nothing (the line under it is server text) |
| W2-045 | List 2 §2c | `frontend/src/DecksPage.tsx` DeckGroup.meta | ${cards} · shared with ${holders} | 60 cards · shared with two players / one player | Bare number after "shared with" ("60 cards · shared with 2") |
| W2-046 | List 2 §2c | `frontend/src/DecksPage.tsx` DecksPage (count aria-label) | ${total} decks | One deck / Three decks | "1 decks"; digits for small count |
| W2-047 | List 2 §2c | `frontend/src/DecksPage.tsx` CardsPanel (band aria-label) | ${band.label}, ${band.count} cards | Lands, one card / Creatures, 24 cards | "1 cards" possible; small counts as digits |
| W2-048 | List 2 §2c | `frontend/src/DecksPage.tsx` CardsPanel (quantity aria-label) | ${entry.quantity} copies | One copy / Four copies | "1 copies"; small number as digits |
| W2-049 | List 2 §2c | `frontend/src/DecksPage.tsx` TokensBand (aria-label) | Tokens, ${tokens.length} ${picture/pictures} | Tokens, three pictures | Small number as digits |
| W2-050 | List 2 §2c | `frontend/src/DecksPage.tsx` OpenDeck (stats) | Distinct | Different cards | Jargon label |
| W2-051 | List 2 §2c | `frontend/src/DecksPage.tsx` SharePanel (chip button + aria-label) | Revoke / Revoke ${recipient.displayName} | Stop sharing / Stop sharing with ${recipient.displayName} | Jargon "revoke"; aria-label reads as revoking the person |
| W2-052 | List 2 §2c | `frontend/src/DecksPage.tsx` SharePanel.revoke | That share could not be revoked. | Sharing could not be stopped. Try again. | Jargon |
| W2-053 | List 2 §2c | `frontend/src/decks.ts` shareDeck (network) | That share could not be sent. Try again. | The deck could not be shared. Try again. | "share" as a noun |
| W2-054 | List 2 §2c | `frontend/src/deckIcons.tsx` ICON_SHEETS | Families 2 | More families | Numbered tab name reads like a file name |
| W2-055 | List 2 §2c | `frontend/src/HallPage.tsx` PLACES | 1st place / 2nd place / 3rd place | First place / Second place / Third place | Ordinals as digits |
| W2-056 | List 2 §2c | `frontend/src/avatars.tsx` RANK_WORDS | 2nd place / 3rd place | Second place / Third place | Ordinals as digits (screen reader and tooltip) |
| W2-057 | List 2 §2c | `frontend/src/HallPage.tsx` HallPage (belt holder) | · defended ${n} ${time/times} | · defended once / twice / three times | Small number as digits |
| W2-058 | List 2 §2c | `frontend/src/HallPage.tsx` HallPage (belt rule) | Finish a game every ${beltDays(hall)} days or the belt passes to the top-rated active player. | Finish a game every seven days, or the belt passes to the top-rated active player. | Small number as digits |
| W2-059 | List 2 §2c | `frontend/src/HallPage.tsx` RatingHelp | Five games in a season to be ranked. | You need five games in a season to be ranked. | Fragment |
| W2-060 | List 2 §2c | `frontend/src/HallPage.tsx` Board (empty) | Nobody is ranked yet: five finished games puts a player on the board. | Nobody is ranked yet: five finished games put a player on the board. | Grammar: "games puts" |
| W2-061 | List 2 §2c | `frontend/src/HallPage.tsx` Board (qualifying label) | Playing their way in · 5 games to be ranked | Playing their way in · five games to be ranked | Small number as digits |
| W2-062 | List 2 §2c | `frontend/src/HallPage.tsx` Board (qualifying count) | {q.games} of 5 | two of five | Small numbers as digits |
| W2-063 | List 2 §2c | `frontend/src/HallPage.tsx` Board (rank move aria-label) | up ${row.move} / down ${-row.move} | Up two places / Down one place | Fragment, digits |
| W2-064 | List 2 §2c | `frontend/src/HallPage.tsx` Board (column header) | W · L · D | Won · Lost · Drawn | Abbreviations |
| W2-065 | List 2 §2c | `frontend/src/HallPage.tsx` Board (column header) | # | Rank | Symbol read aloud as "number sign" |
| W2-066 | List 2 §2c | `frontend/src/HallPage.tsx` Board (form aria-label) | Last five: ${row.form.split("").join(" ")} | Last five: won, lost, drawn, won, won | Reads letters ("W L D") |
| W2-067 | List 2 §2c | `frontend/src/HallPage.tsx` Side (Rivalries) / rival | {r.aWins} – {r.bWins} | {a} to {b} ("three wins to one") | En dash in player text; owner: words in sentences (List 3 §5) |
| W2-068 | List 2 §2c | `frontend/src/hall.ts` timeLeft | ${days} ${day/days} / ${hours} ${hour/hours} | three days / two hours | Small numbers as digits ("Trophies are handed out in 3 days") |
| W2-069 | List 2 §2c | `frontend/src/hall.ts` heldFor | Held ${days} ${day/days} | Held for three days | Small number as digits |
| W2-070 | List 2 §2c | `frontend/src/hall.ts` badgeTip (on-fire) | ${run} wins in a row (a loss or a draw ends the run). | Three wins in a row (a loss or a draw ends the run). | Small number as digits |
| W2-071 | List 2 §2c | `frontend/src/hall.ts` badgeTip (speed-demon) | Won a game by turn 5, this season. | Won a game by turn five this season. | Small number as digits |
| W2-072 | List 2 §2c | `frontend/src/hall.ts` badgeTip (never-conceded) | 10 or more games, and never conceded one. | Played ten or more games and never conceded one. | Digits; fragment |
| W2-073 | List 2 §2c | `frontend/src/hall.ts` badgeTip (deck-master) | Won with 5 or more different decks. | Won with five or more different decks. | Small number as digits |
| W2-074 | List 2 §2c | `frontend/src/hall.ts` wonText | won ${wins} of ${games} | won three of five | Small numbers as digits |
| W2-075 | List 2 §2c | `frontend/src/hall.ts` latestText (win) | ${a} beat ${b}${turn} · +${change} and took the Belt | ${a} beat ${b} on turn seven and took the Belt (+12) | Rating change wedged mid-sentence ("beat Sam on turn 7 · +12 and took the Belt") |
| W2-076 | List 2 §2c | `frontend/src/hall.ts` latestText (belt) | ${a} took over the Belt: ${b} hadn't played for ${idleDays} days | ${a} took over the Belt: ${b} hadn't played for seven days | Small number as digits |
| W2-077 | List 2 §2c | `frontend/src/ReportDialog.tsx` ReportDialog (picture) | or choose / paste a picture | or choose or paste a picture | Slash instead of words |
| W2-078 | List 2 §2c | `frontend/src/ReportDialog.tsx` ReportDialog (sent with) | Also: what your screen did in the last 15 minutes (clicks, messages, errors), the Proxic version, your browser and screen size. | Also: what your screen did in the last 15 minutes (clicks, messages and errors), the Proxic version, and your browser and screen size. | Number as digits; missing articles ("your browser and your screen size"); rule: words for one to ten only |
| W2-079 | List 2 §2c | `frontend/src/ReportDialog.tsx` ReportDialog (sent) | It went to the admins{...}. Number #{sent}, if you want to mention it. | It went to the admins{...}. It is report #{sent}, if you want to mention it. | "Number #" doubled; fragment |
| W2-080 | List 2 §2c | `frontend/src/ReportDialog.tsx` ReportDialog (facts) | Turn {game.turn} · {game.whose} · {game.step} | Never show the raw phase; fall back to "Turn 3 · Sam's turn" without the step, and "the other player's turn" | step falls back to the raw phase code (GameScreen: `?? board.phase`); whose can read "their’s turn" when the name is missing |
| W2-081 | List 2 §2c | `shell/PageNotices.tsx` PageNoticesProvider (setup problem) | Your deck needs attention · {lobby.setupProblem.detail} | Map the known codes to words here; keep server text only as a last resort | Line is server text shown verbatim (SETUP_PROBLEM detail) |
| W2-082 | List 2 §2d | `frontend/src/App.tsx` App (DIAGNOSTIC /status) | Forge Runtime / Forge {forgeRelease} · {forgeCommit} · Java {javaVersion} | Rules engine / hide the Forge and Java line unless the viewer is an administrator | Engine name and commit ids on a page every signed-in player can open (no "Forge" in player text) |
| W2-083 | List 2 §2d | `frontend/src/App.tsx` HomeIdentity (DIAGNOSTIC /status) | {state.user.role} | Administrator / Player | Raw enum shown (ADMIN / PLAYER) |
| W2-084 | List 2 §2d | `frontend/src/App.tsx` App (DIAGNOSTIC /status) | Foundation Build {version ?? "unknown"} · protocol v{n} · build {id} | Make /status admin-only, or label it "Server check" with Version / Connection / Game engine rows | Developer words (Foundation Build, protocol v1, build hash, WebSocket, Pixi Renderer, live renderers: N) |
| W2-085 | List 2 §2d | `frontend/src/App.tsx` HomeIdentity (DIAGNOSTIC /status) | Accounts are created by an administrator. Signing in is required for decks. | Accounts are by invitation. Sign in to see your decks. | Stale: accounts are by invitation now; stiff wording |
| W2-086 | List 2 §2e | `deck/pack/DeckImporter.kt` storeArtwork (problems += "${stored.code}: ${stored.detail}") | NOT_A_PICTURE: "art/Foo.png" is not a PNG or a JPEG.  /  UNREASONABLE_DIMENSIONS: "art/Foo.png" is 9000x9000.  /  UNDECODABLE_IMAGE: ... | Drop the code: "The picture for Foo is not a PNG or JPEG file." / "The picture for Foo is too big (9000 by 9000 pixels)." / "The picture for Foo could not be opened." | Raw error code glued to the front of every picture problem the Deck Builder shows; also names the file path inside the zip |
| W2-087 | List 2 §2e | `deck/pictures/ArtStore.kt` store (UNREASONABLE_DIMENSIONS / NOT_A_PICTURE / UNDECODABLE_IMAGE details) | "\"$member\" is ${w}x${h}."  /  "\"$member\" is of no readable size."  /  "\"$member\" is not a PNG or a JPEG."  /  "\"$member\" could not be decoded." | "The picture for {card} is too big ({w} by {h} pixels)." / "The picture for {card} has no size we can read." / "The picture for {card} is not a PNG or JPEG file." / "The picture for {card} could not be opened." | Names the zip path (art/..., crops/...) instead of the card; "9000x9000" and "of no readable size" and "decoded" are code words; "is of no readable size" is broken grammar |
| W2-088 | List 2 §2e | `deck/pack/DeckImporter.kt` heldPictures (problems += member) | art/Lightning Bolt.png | "Lightning Bolt: its picture was not sent, and none of your decks has it. Send the deck again with its pictures." | PICTURE_NOT_HELD lists raw zip paths as the problem lines |
| W2-089 | List 2 §2e | `deck/pack/DeckImporter.kt` heldPictures ("$entry is not a list of pictures.") | pictures.json is not a list of pictures. | "The list of pictures in this deck file could not be read. Send the deck again." | File name (code word) shown to the player |
| W2-090 | List 2 §2e | `deck/pack/DeckImporter.kt` heldPictures (too many pictures) | The package names $total pictures; the limit is ${MAX_IMAGE_COUNT}. | "This deck has {total} pictures, and the most a deck can have is {max}." | "package" is jargon; "names" reads oddly |
| W2-091 | List 2 §2e | `deck/pack/DeckImporter.kt` runImport (INVALID_DECK_LIST "Line ${parsed.line}: ${parsed.reason}") | Line 0: the decklist contains no cards | Empty list: "The deck list has no cards in it." Otherwise: "Line 12: {Reason starting with a capital}." | When the list is empty the line number is 0, so the player reads "Line 0:"; sentence starts lower case after the colon |
| W2-092 | List 2 §2e | `deck/DeckList.kt` DeckListParser.parse (bad line shape) | line is not '<quantity> <card name> [SET:NUMBER]' | "This line should be a number of copies and then a card name, for example \"4 Lightning Bolt\"." | Code-style pattern with angle brackets; lower-case start |
| W2-093 | List 2 §2e | `deck/DeckList.kt` DeckListParser.parse (quantity not a number) | quantity is not a number | "The number of copies is missing or is not a number." | "quantity" is code-ish, lower-case start |
| W2-094 | List 2 §2e | `deck/DeckList.kt` DeckListParser.parse (quantity < 1) | quantity must be at least 1 | "A card needs at least one copy." | Digit for a small number; "quantity" code-ish |
| W2-095 | List 2 §2e | `deck/DeckList.kt` DeckListParser.parse (quantity too big) | quantity $quantity exceeds the sane maximum of $MAX_QUANTITY | "{quantity} copies is too many; a line can have at most 1,000." | "sane maximum" is programmer talk |
| W2-096 | List 2 §2e | `deck/DeckList.kt` DeckListParser.parse (empty name) | card name is empty | "This line has no card name." | Lower-case, terse |
| W2-097 | List 2 §2e | `deck/DeckList.kt` DeckListParser.parse (no cards) | the decklist contains no cards | "The deck list has no cards in it." | Lower-case; shown after "Line 0:" |
| W2-098 | List 2 §2e | `deck/pack/DeckImporter.kt` runImport (DECK_TEXT_TOO_LARGE) | The decklist is ${bytes} bytes. | "The deck list is too long to import. Remove some lines and send it again." | Says the size in bytes but not what is wrong or the limit; bytes is jargon |
| W2-099 | List 2 §2e | `deck/pack/DeckImporter.kt` runImport CARDS_NOT_RESOLVED when the resolver is UNAVAILABLE | Some cards in this deck are not supported yet. + "Line 3, Forest: the card checker is not configured" | When status is UNAVAILABLE use a separate message: "The cards could not be checked just now. Try sending the deck again in a minute." | When the card checker is down every card is listed as "not supported yet", which is false; "not configured" is code talk |
| W2-100 | List 2 §2e | `deck/check/CardResolver.kt` unavailable / buildDeck reasons | the card checker is not configured / could not be reached / did not start / did not answer in time / sent an unreadable reply / could not resolve the deck / sent no results / could not build the deck | One line for all: "the cards could not be checked just now" (and say it once, not per card) | Lower-case fragments shown after a card name; "not configured", "unreadable reply", "resolve" are technical |
| W2-101 | List 2 §2e | `deck/check/CardResolver.kt` resolve (detail = card["detail"] from the worker) | (whatever the rules engine sends, passed through) | Map the worker's reasons to fixed server words, e.g. "Arena doesn't support this card yet." | Worker's own detail text reaches the player in "Line N, Name: {detail}" with no wording control here |
| W2-102 | List 2 §2e | `deck/pack/DeckImporter.kt` notPlayable (printingMatters) | this card plays differently in each printing, and this printing is not one Arena has | "This card works differently in each printing, and Arena doesn't have this one." | Lower-case start after the colon; long |
| W2-103 | List 2 §2e | `deck/check/OpenFormat.kt` validate (side deck too small) | A contraption deck needs at least 15 Contraptions, or none; this deck has 3. | "A Contraption deck needs at least 15 Contraptions, or none. This deck has three." | Small count as a digit ("has 3") |
| W2-104 | List 2 §2e | `deck/check/OpenFormat.kt` validate (side deck copies) | A contraption deck allows one copy of each; this deck has 2 of "X". | "A Contraption deck can have only one copy of each card. This deck has two copies of \"X\"." | Small count as digit; "contraption"/"attraction" lower-case here but capitalised elsewhere |
| W2-105 | List 2 §2e | `deck/check/OpenFormat.kt` validate (TOO_MANY_COPIES main deck) | Open Format allows at most 4 copies of "X"; this deck has 5. | "Open Format allows at most four copies of \"X\". This deck has five." | Small numbers as digits |
| W2-106 | List 2 §2e | `room/MatchPreflight.kt` check (violations.joinToString("; ")) | Open Format requires at least 60 cards; this deck has 52; Open Format allows at most 4 copies of "X"; this deck has 5. | One sentence per problem, joined with a space (or show only the first and "and one more problem") | Several rules run together with semicolons into one hard-to-read line in the lobby |
| W2-107 | List 2 §2e | `room/MatchPreflight.kt` check (unresolved cards) | Not supported yet: $names and $more more. | "Some cards in this deck can't be played yet. They're marked in Deck Depot." (Decision 125, spec 0259 item 9: names no card; Deck Depot marks them; was "These cards are not supported yet: A, B, C and two more.") | Count as digit ("and 2 more"); fragment sentence |
| W2-108 | List 2 §2e | `room/MatchSetupService.kt` firstPass (member count) | This room needs ${desiredPlayerCount} players and has ${members.size}. | "This room needs two players and has one." | Small numbers as digits |
| W2-109 | List 2 §2e | `auth/accounts/Accounts.kt` Usernames.rejectionReason (too short) | A username must be at least 3 characters. | "A username must be at least three characters long." | Small number as digit |
| W2-110 | List 2 §2e | `auth/accounts/Accounts.kt` Usernames.rejectionReason (characters) | A username may contain only letters, digits, dot, underscore and hyphen. | "A username can use only letters, numbers, dots (.), underscores (_) and hyphens (-)." | Missing plurals/articles; "digits" is techy |
| W2-111 | List 2 §2e | `auth/accounts/Accounts.kt` DisplayNames.rejectionReason (too long) | A display name may be at most $MAX characters.  (MAX = 12) | "A display name can be at most 12 characters." | Small number as digit; rule: words for one to ten only |
| W2-112 | List 2 §2e | `auth/signin/PasswordHasher.kt` rejectionReason (too short) | A password must be at least $MIN_PASSWORD_LENGTH characters.  (12) | "A password must be at least 12 characters long." | Small number as digit; rule: words for one to ten only |
| W2-113 | List 2 §2e | `auth/signin/PasswordHasher.kt` rejectionReason (blank) | A password cannot be only whitespace. | "A password can't be only spaces." | "whitespace" is a code word |
| W2-114 | List 2 §2e | `auth/signin/AuthRoutes.kt` respondThrottled | Too many sign-in attempts. Try again in $seconds seconds. | "Too many sign-in attempts. Try again in {about N minutes / a minute / a few seconds}." | Shows up to 900 seconds; "1 seconds" possible |
| W2-115 | List 2 §2e | `auth/DeviceRoutes.kt` (TOO_MANY_ATTEMPTS) | Too many tries. Try again in $wait seconds. | "Too many tries. Try again in {about N minutes / a minute}." | Raw seconds (can be large or "1 seconds") |
| W2-116 | List 2 §2e | `auth/links/InviteRoutes.kt` (TOO_MANY_ATTEMPTS) | Too many tries. Try again in $wait seconds. | "Too many tries. Try again in {about N minutes / a minute}." | Raw seconds (can be large or "1 seconds") |
| W2-117 | List 2 §2e | `lobby/InvitationDesk.kt` invite (CANNOT_INVITE_YOURSELF) | You are already here. | "You can't invite yourself." | Doesn't say what went wrong |
| W2-118 | List 2 §2e | `room/Rooms.kt` Room.displayName | ${host ?: "A"}'s room  →  "A's room" | Fallback "A room" (or "Open room") | Fallback with no host reads "A's room" |
| W2-119 | List 2 §2e | `room/RoomService.kt` player-count change (seat in use) | Someone is sitting in a seat that change would remove. | "Someone is sitting in a seat this change would remove." | Missing article; reads awkwardly |
| W2-120 | List 2 §2e | `match/launch/MatchLaunch.kt` LaunchError.SetupNotFound | No such match setup. | "That match is no longer being set up. Prepare it again." | "No such" + "setup" is programmer phrasing |
| W2-121 | List 2 §2e | `deck/pack/PackageInspector.kt` inspect (ARCHIVE_TOO_LARGE) | The package is ${bytes} bytes; the limit is ${MAX_ARCHIVE_BYTES}. | "This deck file is too big ({N} MB). The most Arena takes is {M} MB." | Raw byte counts; "package" jargon |
| W2-122 | List 2 §2e | `deck/depot/DeckRoutes.kt` import route (ARCHIVE_TOO_LARGE) | The package exceeds ${MAX_ARCHIVE_BYTES} bytes. | "This deck file is too big. The most Arena takes is {M} MB." | Raw byte count; "package" jargon |
| W2-123 | List 2 §2e | `deck/pack/PackageInspector.kt` examine (TOO_MANY_ENTRIES) | The package has ${n} entries; the limit is ${max}. | "This deck file has too many files inside it ({n}; the most is {max})." | "package", "entries" jargon |
| W2-124 | List 2 §2e | `deck/pack/PackageInspector.kt` examine (ENTRY_TOO_LARGE, two places) | An entry is ${size} bytes; the limit is ${max}. | "One of the files inside this deck file is too big ({N} MB; the most is {M} MB)." | Bytes, "entry" jargon |
| W2-125 | List 2 §2e | `deck/pack/PackageInspector.kt` examine (UNCOMPRESSED_TOO_LARGE) | The package expands beyond ${bytes} bytes. | "This deck file is too big once unpacked (more than {M} MB)." | Bytes, "expands" jargon |
| W2-126 | List 2 §2e | `deck/pack/PackageInspector.kt` compressionRejection (COMPRESSION_RATIO) | The package expands %.1f times, above the limit of %.1f. | "This deck file unpacks to far more than its size, so Arena won't open it. Export the deck again." | Ratio with decimals; jargon |
| W2-127 | List 2 §2e | `deck/pack/PackageInspector.kt` inspect (NOT_A_ZIP) | The upload is not a readable ZIP archive. | "That file isn't a deck file Arena can open. Export the deck again from the Deck Builder." | "upload", "ZIP archive" techy |
| W2-128 | List 2 §2e | `deck/pack/PackageInspector.kt` examine (duplicate paths) | Two entries resolve to the same path: "a" and "b". | "This deck file has two files with the same name (\"a\" and \"b\"). Export the deck again." | "entries resolve to the same path" is code talk |
| W2-129 | List 2 §2e | `deck/pack/PackageInspector.kt` examine (unexpected file) | The package contains an unexpected file: "x". | "This deck file has a file Arena doesn't expect: \"x\". Export the deck again." | "package" jargon |
| W2-130 | List 2 §2e | `deck/pack/PackageInspector.kt` examine (no deck list) | The package contains no decklist (.txt) at its root. | "This deck file has no deck list in it." | "at its root", "(.txt)" jargon |
| W2-131 | List 2 §2e | `deck/pack/PackageInspector.kt` examine (several deck lists) | The package contains ${n} decklists; exactly one is expected. | "This deck file has two deck lists in it. It should have one." | Small number as digit; jargon |
| W2-132 | List 2 §2e | `deck/pack/PackageInspector.kt` entryRejection (unsafe path / compression method) | The package contains an entry with an unsafe path.  /  The package uses an unsupported compression method. | "This deck file can't be opened safely. Export the deck again from the Deck Builder." | Security jargon |
| W2-133 | List 2 §2e | `deck/pack/PackageInspector.kt` examine (too many images) | The package has ${n} images; the limit is ${max}. | "This deck file has {n} pictures; the most a deck can have is {max}." | "package" jargon |
| W2-134 | List 2 §2e | `deck/pack/PackageInspector.kt` inspect (NOT_A_FILE)  /  DeckRoutes (NO_FILE) | The upload is not a readable file.  /  No package was uploaded. | "No deck file arrived. Try sending it again." | "upload", "package" jargon |
| W2-135 | List 2 §2e | `deck/pack/DeckImporter.kt` import (IMPORT_FAILED, two places) | The package could not be imported.  /  The deck could not be stored. | "The deck could not be added. Try sending it again." | "package", "stored" techy |
| W2-136 | List 2 §2e | `deck/pack/DeckImporter.kt` artwork (INVALID_ARTWORK) | The package contains artwork that is not a usable image. | "Some pictures in this deck can't be used:" (followed by the list) | "package", "artwork", "image" mixed words (elsewhere "picture") |
| W2-137 | List 2 §2e | `deck/depot/DeckRenameRoutes.kt` rename (INVALID_DECK_NAME)  /  DeckRoutes import | A deck name is 1 to ${MAX_LENGTH} characters on one line. | "A deck name can be up to 80 characters, on one line." | Small number as digit ("1 to 80") |
| W2-138 | List 2 §2e | `Limits.kt` body limit (BODY_TOO_LARGE) | Request body exceeds $limit bytes. | "That was too much to send at once." (keep the limit in the log, not the sentence) | HTTP jargon, raw bytes; shown verbatim by any page that sends too much |
| W2-139 | List 2 §2e | `Application.kt` 404 handlers (NOT_FOUND) | No such endpoint.  /  No such asset. | "That page doesn't exist."  /  "That picture is no longer available." | HTTP/code words |
| W2-140 | List 2 §2e | `deck/depot/DeckRoutes.kt` asset routes (INVALID_ASSET_ID / ASSET_NOT_FOUND) | That is not an asset id.  /  No such asset. | "That picture is no longer available." | Code words "asset", "id" |
| W2-141 | List 2 §2e | `match/launch/MatchRoutes.kt` matchAssetRoute (INVALID_ASSET_ID / INVALID_MATCH_ID / ASSET_NOT_FOUND) | That is not an asset id.  /  That is not a match id.  /  No such asset. | "That picture is no longer available."  /  "That game doesn't exist." | Code words "asset", "id" |
| W2-142 | List 2 §2e | `deck/depot/DeckRoutes.kt` deck routes (INVALID_DECK_ID) also DeckIconRoutes, DeckRenameRoutes, DeckShareRoutes, RoomRoutes | That is not a deck id. | "That deck doesn't exist." | Code word "id" |
| W2-143 | List 2 §2e | `deck/depot/DeckShareRoutes.kt` unshare (INVALID_USER_ID) also RoomRoutes | That is not a user id. | "That player doesn't exist." | Code word "id" |
| W2-144 | List 2 §2e | `room/RoomRouteSupport.kt` respondBadRoomId (INVALID_ROOM_ID) also MatchRoutes spectate | That is not a room id. | "That room doesn't exist." | Code word "id" |
| W2-145 | List 2 §2e | `match/launch/MatchRoutes.kt` launch / abandon (respondBadRequest) | Expected a setup id.  /  That is not a setup id.  /  That is not a match id. | "That match could not be started. Prepare it again."  /  "That game doesn't exist." | Code words; shown in the lobby via lobby.ts detail |
| W2-146 | List 2 §2e | `room/RoomRoutes.kt` respondBadBody calls | Expected a player count.  /  Expected a deck id.  /  Expected a ready flag. | "Choose how many players."  /  "Choose a deck."  /  "That couldn't be changed. Try again." | "flag", "id", "Expected" are code talk |
| W2-147 | List 2 §2e | `deck/DeckBuilderRoutes.kt` picture check (INVALID_REQUEST) | Ask about up to $MAX_ASKED picture hashes. | "Too many pictures to check at once." | "hashes" code word (Deck Builder only) |
| W2-148 | List 2 §2e | `lobby/LobbySocketHandler.kt` reaction (INVALID_REQUEST) | Which line?  /  Not one of the reactions. | "That message is gone."  /  "That reaction isn't available." | Terse; "line" is internal |
| W2-149 | List 2 §2e | `deck/depot/DeckSharing.kt` share (no such account) | No account named "$username". | "There is no player with the username \"{username}\"." | Fragment |
| W2-150 | List 2 §2e | `report/ReportRoutes.kt` reportRoutes (REPORT_REFUSED fallback) | Refused. | "Your report could not be sent. Try again." | Bare fallback word |
| W2-151 | List 2 §2e | `hall/Highlights.kt` badges (on-fire) | On Fire · $streak | "On Fire: five wins in a row" (or keep the badge "On Fire" and show the count in words) | Count as digit beside a middle dot; reads as a code (e.g. "On Fire · 5") |
| W2-152 | List 2 §2e | `auth/mail/AccountEmails.kt` AccountEmails.passwordReset (text + html) | This link works once and expires in 1 hour, on $until. | "This link works once and runs out in one hour, on {until}." | EMAIL: small number as digit |
| W2-153 | List 3 row 47 | deckIcons.tsx `ICON_SHEETS` (icon picker tab; List 2 looked at this array but flagged only "Families 2") | "Colours" | "Colors" | British spelling |
| W2-154 | List 3 row 48 | HallPage.tsx `Board` column header | "Favourite deck" | "Favorite deck" | British spelling |
| W2-155 | List 3 row 49 | hall.ts `shortDate` (uses "en-GB"); also the lobby belt reminder | "Sat 8 Nov" | "Sat, Nov 8" | British date order (the Deck Depot says "Oct 27") |
| W2-156 | List 3 row 50 | notices.ts `newsOf` (catch-all branch) | The host is told "That request is no longer open." with "You can ask again, or open your own room." | "The player took back their request to join." | Wrong reader: the host did not ask |
| W2-157 | List 3 row 51 | LobbyChat.tsx placeholder | "Type a message..." | "Type a message…" | Three dots where the rest of the app uses "…" (minor) |
| W2-158 | List 3 row 52 | server match/launch/MatchLaunch.kt (setup not ready), match/launch/MatchLauncher.kt `revalidate`, room/MatchSetupService.kt | "That setup is no longer ready. Prepare the match again." / "That match preset is no longer available." | "Something changed. Press Start match again." / "That game type is no longer offered." | Code words ("setup", "preset"); there is no "Prepare" button |
