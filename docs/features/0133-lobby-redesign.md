# 0133 — The Lobby: all players shown, one place for an invitation, rooms and games apart

**Status:** **Approved by the owner 2026-12-03 (by prompt)**: canvas
`local/canvases/redesign-1203-1-lobby.html`. Built on spec 0132's style, and bound by its
**Phase 11 limits** section.
Spec 0157 (approved 2026-12-06) changes two words below: an empty chat says "No messages posted."
and the Hall button is **Open Hall of Champions**; the body is unchanged.
*(2026-12-06: spec 0159, approved by the owner by prompt, moved the room-name box and **Open a
room** from the title row (scope item 1) into the Open Rooms panel's title row; "Lobby" now stands
alone. The body below is unchanged.)* *(2026-12-22, a documentation check: released in 1.81.0.)*

**Owner decisions** (2026-12-03, by prompt):

1. The brief, verbatim: "For the player section we don't need a drop down for offline players just
   make all players show all the time we can put online and offline in its own titled sections but
   no collapsing. I also noticed when you invite some one the invited person gets the invite
   notification as well as a section in the main page that says accept this seems redundant."
2. **"Lobby card, pop-up elsewhere"** (question A): on the Lobby, an invitation is only the gold room
   card; on any other page it is the pop-up, whose Accept takes you to the Lobby.
3. **"Around the Arena"** is kept (question B).
4. **"Yes, as shown"** for the layout.

## What the player sees

RudeLeft invites Pat while Pat is in the lobby. Pat hears the chime. At the top of **Open rooms**,
"Friday night" appears with a gold edge, a gold "Invitation for you" tag, "RudeLeft invited you ·
your seat is held for 31 minutes", and Accept and Decline. No pop-up covers the chat.

If Pat is on the Hall instead, the pop-up appears there as today. Its Accept seats him and takes
him to the Lobby.

## Scope

In (canvas 1, by its numbered pins):

1. **Title row**: "Lobby" with a live sub-line ("5 players online · 2 rooms open · 1 game being
   played"). The room-name box and **Open a room** move into it, so the "Play a game" panel goes.
2. **Players**:
   - two titled groups, **Online N** and **Offline N**, always open, with nothing to collapse;
   - offline faces greyed, with "Last here yesterday" from the `lastSeenAt` the lobby already gets;
   - a player who can't be invited shows a word ("In a room", "In a game") instead of a faded
     button (review #3);
   - you, marked "(you)", in your place in the list.
3. **Open rooms** as cards. The invitation for you is pinned first in gold with Accept and Decline.
   That is its only place on the Lobby, so **`PageNotices` no longer shows the invitation pop-up
   while the Lobby is the page shown**. On every other page it shows as today. The chime is
   unchanged.
4. **Games being played**: running games get their own panel with Live and Spectate (review #2, B4).
   Today they sit under Open rooms.
5. **Around the Arena**:
   - the Belt holder, their defences and the defend-by date;
   - the last three finished games ("Pat beat RudeLeft on turn 12");
   - a quiet "Open the Hall →".
6. **Your own room**: the gold hero panel at the top of the middle column, in the new style. How it
   works (1 Your deck, 2 Ready, 3 Start) is unchanged.
7. **Chat**: its panel title in the card-title font, and an empty chat says "No messages yet. Say hello."

Out (and why):

- Chat history for late arrivals (review #5) and the room fixes B1 and B3: not picked. Trigger: the
  owner asks.
- The width cap for big screens (review #20): not picked. The page uses a 1,800 px maximum, as
  the canvas does.

## Phase 11 limits (from 0132), and what this spec adds

- **No new read.** Around the Arena's Belt holder and defend-by date are already in STANDINGS.
  STANDINGS gains the holder's defences and the last three results ({winner, loser, turn,
  draw/conceded}). They are built in `Standings.standings()`, inside its kept result, so it is still
  worked out once per Hall generation (P11-E10). There is no `/api/hall` read on the Lobby.
- Faces: Around the Arena and the result lines use only players already on the page. **No new avatar
  fetches** (P11-E2).
- Lobby first-visit bytes: unchanged except for 0132's font, plus a few hundred bytes in STANDINGS.
  Usable time stays inside the baseline's band.
- A test checks the pop-up is suppressed only while the Lobby is the page shown: it is the
  invited player's way in from every other page (UI-004).

## Rules and boundaries

UI-004 (the invitation is always answerable: on the Lobby the card, elsewhere the pop-up), and
hidden information (STANDINGS carries only finished results, which everyone may see).

## Acceptance tests

| ID | Test | Evidence |
|---|---|---|
| F-0133-A | Online and Offline groups are always open. Offline players show their last-seen line. A player who can't be invited shows its word, not a button | browser |
| F-0133-B | An invitation on the Lobby shows only the gold room card (no pop-up), and Accept and Decline on it work | browser, two players |
| F-0133-C | The same invitation while the invited player is on the Hall shows the pop-up, and its Accept seats them and opens the Lobby | browser, two players |
| F-0133-D | A running game is under "Games being played", not "Open rooms" | browser |
| F-0133-E | Around the Arena shows the Belt holder, their defences and the last three results from STANDINGS. No `/api/hall` request is made on the Lobby | browser and network log |
| F-0133-F | STANDINGS is still built once per generation (a server unit test counts the builds) | unit |
| F-0133-G | Loading compare against the baseline; no new avatar requests on the Lobby | `ci/measure.mjs compare` |
| F-0133-H | Screenshots at 1920×1080 and 2560×1440 beside canvas 1 | owner |

## Amendments

**Amendment 1 (owner, 2026-12-03, by prompt: "Show their faces, greyed").** The Phase 11 line
"No new avatar fetches" does not hold for offline players. Always listing them (owner decision 1)
means an offline player who chose an avatar shows it, greyed, as canvas 1 drew it: one small
picture each (measured: about 6 KB, arriving about 0.5 s after the page is usable on slow 4G, with no
swap and nothing moving). Faces for online players, rooms, games and Around the Arena still come
only from players already on the page.

**Amendment 2 (owner, 2026-12-03: "it's shrunk horizontally and that just limits the various
sections, it squishes the boxes … This is only for the lobby").** The Lobby uses the whole width of
the screen again, inside the 20 px edges it had before this spec: the 1,800 px stop canvas 1 drew is
removed (`.pa-lobby-page`). At 1920 that gives every column 40 px more width in all (60 px edges
became 20); at 2560, 760 px more. Only the Lobby changes; the other pages keep their widths.
*(2026-12-07, spec 0160: the Lobby is in the shared page frame now -- 32 px edges, 24 px from the
top, and past a 1,920 px window the same centred 1,856 px as every page, so at 2560 it is 1,856 px
wide, not 2,520; `.pa-lobby-page`'s `width: 100%` went. `docs/features/0160-one-page-frame.md`.)* *(2026-12-07, spec 0160 Amendment 1: back to 20 px edges with no width
stop, so at 2560 the Lobby is the window less 40 px again (2,505 px with the scrollbar's place kept).)*


## As built (2026-12-03, branch p0133)

Built on branch `p0133` from `beeb3272` (0132's shared style). "RUN" = run here on this tree; "SOURCE" =
read from the code; "INFERENCE" = not proven (EVID-001). Evidence pictures and numbers are in the owner's
git-ignored `local/notes/p0133/`.

### What changed, by scope item

| Item | Where |
|---|---|
| 1 Title row | `LobbyPage.tsx` `LobbyPage`: `.pa-page-head` with "Lobby" (`.pa-page-title`, now visible), the count line from `lobbyView.ts` `lobbyCounts` ("Four players online · one room open · one game being played", number words per PLAYER_WORDS), and the room-name box with **Open a room** in `.pa-page-actions` while you are in no room. The "Play a game" panel is gone. The page stopped at 1,800 px (`.pa-lobby-page`) until Amendment 2; it now uses the whole width. *(2026-12-06, a documentation check: the count line and `lobbyCounts` were removed by spec 0140, 7dd6d673. 2026-12-06: spec 0159 moved the room-name box and **Open a room** into the Open Rooms panel's title row, `.pa-panel-actions`.)* |
| 2 Players | `PlayersPanel`: "Players" panel title, "N in this Arena", two `.pa-group` headings **Online N** / **Offline N**, always open (the fold button and its state are gone). You are in the Online list by name, marked "(you)" (`.pa-player-row-you`). Offline rows: faces greyed, "Last here yesterday" from PLAYERS' `lastSeenAt` (`lobbyView.ts` `lastHere`; "Offline" when no session remains, so no "Never signed in"). A player in a room or a game shows the word "In a room" / "In a game" (`InviteControl` `blocked.word`, `.pa-player-word`); a reason of your own (no free seat, not the host, one invitation at a time) shows nothing, its reason in the row's tooltip. A player in a game reads "Playing <room>" under the name. *(2026-12-06, a documentation check: "N in this Arena" was removed by spec 0140, 7dd6d673; `lastHere` says "Last seen …" since spec 0144, 7f3bd40c.)* |
| 3 Open rooms | `RoomCard`: a grid card, the room's name in the card-title face (`.pa-name-lg`), its state line, seats as two boxes ("Host · choosing a deck", "Held for you", "+ Open seat"). The invitation for you is first (as `sortRooms` already did) with the gold edge, a gold "Invitation for you" tag, "RudeLeft invited you · your seat is held for you · closes in 31 minutes" and Decline / Accept (`InvitationTop`). UI-004: if the invitation's room is not on the list yet, `InvitationCard` draws the gold card from the invitation alone. `PageNotices.tsx` skips the invitation pop-up while the page is `/play` (`notices.ts` `invitationPopUpOn`); everywhere else it shows as before, its Accept still seats you and goes to the Lobby. The chime and the tab count are unchanged. |
| 4 Games being played | Its own panel; `GameRow` (exported): two faces, the room's name, "Cole vs Dana", the Live state (`.pa-live`, now a dot and a word, the dot still pulsing) and Spectate, or the greyed "Starting…" (spec 0067). Running games are no longer under Open rooms. |
| 5 Around the Arena | `AroundTheArena`: the holder's face (the same picture the Players list draws), name with the Belt mark, "Defended twice · defend by Wed, Dec 9" (`timesWord`; "Not defended yet"), the last three results ("Pat beat RudeLeft on turn 12", "· RudeLeft conceded", "Dana and Bree drew on turn 15"; `lobbyView.ts` `resultWords`, names from PLAYERS, "a former player" for one no longer listed) and a quiet "Open the Hall →" link. No belt picture (it would be a new request). *(2026-12-06, a documentation check: since spec 0140, 7dd6d673, it is the small second button "Open the Hall", no arrow.)* |
| 6 Your room | `YourRoom` unchanged in behaviour; its top is a panel head with a gold "Your room" tag, the name as the panel title and the state as a status word; the gold hero look (`.pa-room-mine`). |
| 7 Chat | `LobbyChat.tsx` `ChatPanel`: on a page (`look="page"`) the title is `.pa-panel-title`, the note "everyone in the lobby" when nothing is unread, and an empty chat says "No messages yet. Say hello."; the game's chat (`look="game"`) is unchanged. *(2026-12-06, a documentation check: the "everyone in the lobby" note was removed by spec 0140, 7dd6d673; only the unread count stays.)* |

**Server (STANDINGS).** `lobby/Standings.kt`: `Standings` gains `beltDefences` and `results`
(`GameResult` {winner, loser, turn, draw, conceded}, newest first, at most three), built in
`StandingsSource.standings()` inside the kept answer (one build per Hall generation, P11-E10; `builds`
counts them). `hall/Hall.kt` `games` is now readable (read for the latest three; no new pass per player).
`standingsMessage` adds `beltDefences` (only with a holder) and `results`. `frontend/src/lobby.ts` reads
both (`GameResult`, `asGameResult`); an older message reads as none. `docs/architecture/LOBBY_PROTOCOL.md`
says so. The Lobby makes no `/api/hall` read.

**Departures from canvas 1.** The players column is 20vw (384 px at 1920, up to 400; first built at 19vw, which failed spec 0060's check on CI's Linux Chromium, run 47148914989, so it went back to the width it had), not 340: at 340 the
spec 0060 check (a 12-letter name with the Belt mark, and "Away 59 min · in the lobby", beside Invite)
failed (RUN), so the owner's earlier rule wins. The chat is 21vw (403 px at 1920). The canvas's "your seat
is held for 31 minutes" is the room's own closing time when it is near ("closes in 31 minutes"): the lobby
is not told how long an invitation holds. The canvas's 24 px faces in Games being played are the lobby's
40 px faces (F-0020-A allows only 40 and 56).

### Acceptance tests (RUN, this tree, stack B)

- **F-0133-A**: `lobby0133.test.tsx` (groups always open, no `aria-expanded` in Players, "Last here
  yesterday", greyed offline faces, the words, no disabled button, "(you)" in name order); browser:
  `01-lobby-players-game-around-*.png`, `playersText` in `facts-*.json`.
- **F-0133-B**: unit (the gold card first, Accept / Decline send `INVITE_ACCEPT` / `INVITE_DECLINE`, one
  Accept on the page; the unlisted-room card); browser, two players: `lobby.spec.ts` "a host invites
  somebody…" (gold card, 0 pop-ups, Accept seats the guest), "declined", "withdraws"; screenshots
  `04-invitation-on-lobby-*.png` (`popUpsOnLobby: 0`). Every `match-*` spec now accepts through the gold
  card (`match-helpers.ts` `inviteIn`), so `match-report` (a real game) did it too (TEST-012).
- **F-0133-C**: unit (`PageNoticesProvider` leaves the pop-up off on `/play`, shows it on `/hall`;
  `invitationPopUpOn` for every page); browser: `lobby.spec.ts` "an invitation reaches you on another page
  as the pop-up…" (the Hall; Accept → `/play`, seated); `05-invitation-on-hall-*.png`, then
  `06-own-room-hero-guest-*.png`.
- **F-0133-D**: unit and browser (`01-…png`: Cole vs Dana under Games being played, Live, Spectate;
  `openRoomsHasGame: 0`); `match-watching` / `match-pause` find Spectate in `article.pa-game-row`.
- **F-0133-E**: unit (holder, "Defended twice · defend by …", three result lines; no `/api/hall` fetch);
  browser: `02-around-*.png`, `hallReadsOnLobby: 0` over a whole lobby load.
- **F-0133-F**: `StandingsAroundTest` (server): six asks, one build, one read of the games; an
  invalidation, one more build; the defences (2) and the three results newest first, a draw and a
  concession among them, a game after "now" left out; the message's fields.
- **F-0133-G**: see "Loading" below.
- **F-0133-H**: `local/notes/p0133/*-1920x1080.png` and `*-2560x1440.png` (owner).
- **Bites (TEST-004), RUN**: the kept answer not kept → the F-0133-F test fails; the pop-up shown on the
  Lobby → 2 tests fail; no fallback card → the UI-004 test fails; games left in Open rooms → F-0133-D
  fails; no word → F-0133-A fails; results not read → 2 tests fail.
- **Browser specs on stack B** (Edge, no retries): `lobby`, `notices`, `sharing`, `kept-data`,
  `match-report`, `match-watching`, `match-pause`, `foundation`, `auth`: 50 passed, 2 skipped (their own
  conditions). The spec 0060 column test's widths were moved to the new column (365 / 380).

### Loading (F-0133-G; `ci/measure.mjs loading`, 3 runs, Chromium, local and slow 4G, stack B, compared with the same session's "after 0132", `local/notes/p0133/loading-run/summary.md`)

- **Lobby usable inside ±10% everywhere**: local cold 400 ms (386), reload 336 (341), in-app first 46 (44),
  in-app again 44 (54); slow 4G cold 2,276 (2,261), reload 687 (691), in-app first 46 (42).
- **Bytes**: lobby cold +43.6 KB local, +2 requests: the card-title font (35.7 KB, allowed by 0132, now
  used on the Lobby for the first time) and **one avatar**; STANDINGS +0.5 KB of socket. Slow 4G cold
  +73.7 KB, of which +31.8 KB of script with the same 23 chunks (INFERENCE: the measure's window now ends
  later, at the avatar, so more of the pages fetched ahead after usable is counted; not proven).
- **Not met: "no new avatar requests on the Lobby".** The measure's player sees 1 avatar fetch (0 before)
  and 2 faces drawn (0 before): Pat, offline, in the Offline group that is now always open (owner
  decision 2), and the same picture in Around the Arena. On slow 4G it comes 498 ms after usable; 0 swaps.
  Always-open Offline and P11-E2 ("no page draws more faces than today") cannot both hold for an offline
  player with a picture: an owner call.
- FCP local cold 376 ms median (60): bimodal (380 / 376 / 44); the "after 0132" run had the same 376
  in one of its three, so it is noise of the measure, not this change (INFERENCE).

### Not done, or open

- The avatar limit above (owner call).
- WebKit and Firefox were not measured (as the baseline).
