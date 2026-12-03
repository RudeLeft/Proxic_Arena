# 0133 — The Lobby: all players shown, one place for an invitation, rooms and games apart

**Status:** **Approved by the owner 2026-12-03 (by prompt)**: canvas
`local/canvases/redesign-1203-1-lobby.html`. Built on spec 0132's style, and bound by its
**Phase 11 limits** section.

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

None.
