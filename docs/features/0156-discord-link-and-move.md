# 0156 — Link Discord, and Join voice moves you into your table's voice

**Status:** **Approved by the owner 2026-12-06 (by prompt)**: canvas
`local/canvases/discord-auto-join.html`. Extends spec 0155 (a Discord voice channel for each table).
*(2026-12-06, a documentation check: released in 1.88.0, tag v1.88.0, f312e50b; Amendment 1 below,
0e9ed771, came after that tag and is not yet released.)* *(2026-12-07, a documentation check: Amendment 1 released in 1.88.1; tag v1.88.1, 9fe6c0d9.)*

**Owner request** (2026-12-06): players should end up in their table's Discord voice without opening
a Discord window each time, and back in Lobby voice when they leave.

**What Discord allows** (UPSTREAM-DOC, `docs.discord.com/developers`, checked 2026-12-06): no link
or website can put anybody into a voice channel; a link only opens the channel, and the person still
presses Join Voice in Discord. A bot with **Move Members** can move somebody who is **already
connected to voice** (Modify Guild Member, `PATCH /guilds/{guild}/members/{user}` with `channel_id`:
"id of channel to move user to (if they are connected to voice)"), and the bot must be allowed to
**Connect** to the channel; spec 0155's setup already grants both. So: link your Discord once, join
Lobby voice when you log on, and from then on Join voice at your table moves you there.

**Decisions** (by prompt):
1. **Q1 = "A: a Link Discord button".** The Account page gets a **Discord** panel after Profile:
   "Not linked" and a blue **LINK DISCORD** button, which goes to Discord's own authorize page
   (OAuth2 authorization code grant, scope `identify` only, never `email`); back on the Account page,
   "Linked" with the Discord name and picture (shown only to that player) and **UNLINK** (deletes the
   link). The `state` is tied to the signed-in session, single-use and short-lived. The code is
   exchanged at Discord's token address with the client ID and the Client Secret; only the Discord
   account's number (and its name and picture for the player's own card) is kept, never the OAuth
   token. One Discord account is linked to one Arena account. The client ID comes from the bot's own
   app, not a new field.
2. **Admin's Discord box**: one new field, **Client Secret**, sealed exactly as the bot's key
   ("Saved ✓ (hidden)", never shown again), and the box shows the exact **redirect address** to paste
   into the Discord Developer Portal → OAuth2 → Redirects, with a Copy button. LINK DISCORD appears
   only when Discord is connected and the secret is set. The setup guide gets the owner's two-minute
   step, in plain words.
3. **Q2, the owner's own rule**: "the player has to click on join voice in the table box first. I
   dont want the player to just get thrown into a discord voice chat without clicking join voice
   first". JOIN VOICE in the player's OWN room (Your room's title row) and the game menu's: linked and
   in the server's Lobby voice channel or a Proxic Tables channel, the bot moves them into their
   room's channel and no Discord window opens; the button reads **IN VOICE** and the room says
   "You're in Table N's voice." Otherwise the click works exactly as today. Never move anybody from
   another channel (a music channel, say), never without the click, never another player. Join voice
   on other tables' cards (Open Rooms, Games being played) is unchanged.
4. **Q3 = "A: straight back to Lobby"**: a linked player who leaves their room while in its channel
   is moved to Lobby at once. A room closing keeps today's rule (everyone left moved to Lobby after
   one minute, then the channel deleted). A rematch keeps the channel.

**Privacy** (AGENTS, owner rules): no email and no Arena name ever goes to Discord or to other
players; other players see nothing new; no "Forge" in player text; plain game words.

**Checks:** server tests against the stand-in Discord (the token, `/users/@me` and app answers, the
move; nothing moves without the click, only from Lobby or a table's channel, leaving goes to Lobby);
vitest for the panel, the Admin field and the click's decision; `frontend/e2e/match-voice.spec.ts`
with the stand-in answering Discord's authorize page; screenshots of the Account panel (not linked,
linked), the Admin box, and the room before and after the move.

## As built (2026-12-06) -- what was built, not a change to the spec

**Discord's documentation, checked 2026-12-06** (UPSTREAM-DOC): `topics/oauth2`: the authorization
code grant starts at `https://discord.com/oauth2/authorize` (`response_type=code`, `client_id`,
`scope`, `state`, `redirect_uri`); the token address accepts only
`application/x-www-form-urlencoded`, with `grant_type=authorization_code`, `code`, `redirect_uri`
and the client's ID and secret in the form (or HTTP Basic); `identify` "allows /users/@me without
email"; the answer carries `access_token`, `token_type`, `expires_in`, `refresh_token`, `scope`.
`resources/application`: `GET /applications/@me` "returns the application object associated with
the requesting bot user". That the application's `id` **is** the OAuth2 client ID is not stated on
either page (INFERENCE; it is Discord's long-standing behaviour, and the Developer Portal's own URL
Generator builds `client_id=` from the application ID). The calls go to `{api}/oauth2/token` with
`{api}` = `https://discord.com/api/v10`, as the spec named. Not checked against the real Discord here
(the owner's server is the last check, as for 0155).

**Server.** `V047__discord_links.sql`: `discord_settings.client_secret_sealed`, and `discord_link`
(`user_id` primary key, `discord_user_id` UNIQUE, `discord_name`, `discord_avatar`, `linked_at`; no
token column; deleted with the account). `DiscordSettings`: the Client Secret sealed with its own
purpose (`SecretBox`, "proxic discord client secret v1"), a blank one keeping the saved secret, Turn
Discord off emptying it too; `view()` says only `secretSaved`; the admin-action row says "client
secret replaced", never the secret. `ready()` now wants V047 too (both are held back together by
spec 0154's email switch). `DiscordConfig.clientSecret()` and `authorizeUrl` (a stand-in's
`/oauth2/authorize` under `PROXIC_TEST_DISCORD_URL`; no new switch).
`DiscordLinking`: `start` (a 32-byte random `state`, ten minutes, the player's id **and** session id,
the client ID asked of `GET /applications/@me` with the bot's key and kept per running settings),
`finish` (the state taken out whatever happens: single use; a different session or player, or too
late, is "expired"; Discord's `error` is "cancelled"; the code exchanged, `/users/@me` read, the
access token revoked at once and never stored). `DiscordLinks`: link (one Discord account per Arena
account, the UNIQUE's refusal answered "taken"), unlink, and the Discord-account map the moves read.
`VoicePlayers` (on DiscordVoice's own thread): `publish` tells each linked player, and only them,
`VOICE_YOU` (`LOBBY`, `TABLE` with its room, `OTHER`, `NONE`) whenever it changes; `moveToTable`
moves only out of Lobby or a channel in Proxic Tables (an open room's or one in its closing minute),
never from anywhere else; `leftRoom` moves to Lobby only somebody in that room's channel.
`DiscordPlayers` (in `DiscordSwitch.kt`) reaches whichever Discord runs now. Routes, all under
`/api/voice` (the session and CSRF gate, GUARDED_API): `GET/POST/DELETE /api/voice/link`, `GET
/api/voice/link/back` (the redirect address: `PUBLIC_BASE_URL` + that path; it answers with a
redirect to `/account?discord=linked|cancelled|expired|taken|failed`; the session cookie is
SameSite=Lax, so it comes with Discord's top-level redirect), `GET /api/voice/link/face` (the
player's own Discord picture through this server; the page's pictures stay `img-src 'self'`), and
`POST /api/voice/move` (the signed-in player's own link and own room, nobody else's).
`LOBBY_PROTOCOL.md` documents `VOICE_YOU`.

**Page.** `AccountDiscord.tsx` (the panel, after Profile; the whole panel only when linking is on
or the player is linked); `AdminDiscord.tsx` (Client Secret, a password field; the Redirect address
with Copy); `voice.ts` (`ownVoice`: "in", "move" or "open", decided before the click from
`VOICE_YOU`, so a Discord tab is never opened after waiting for an answer, which a browser could
block; `ownVoiceLine`; `moveIntoTable`); `voiceClick.ts` (`useVoiceClick`: a plain click on "move"
posts the move and opens nothing; Ctrl, middle click and Copy link keep the link's own way; a move
that did not work says so and the next click opens Discord); `LobbyVoice.tsx` (`OwnRoomVoice`, green
**In voice**); Your room's title row and the line under it ("You're still in Lobby voice." /
"You're in Table N's voice."); the game menu's Join voice ("In voice", "You're in your table's
voice.").

**Decisions the owner did not make, taken here (flagged in the handover):**
- **The host's way out is Close room** (a host has no Leave button). Q3 is "a linked player who
  leaves their room goes to Lobby at once"; the host who closes it is moved at once, as the one who
  chose to leave, and anybody else still in the channel keeps the closing room's minute (Q3's "room
  closes" rule). A player removed by the host, or a room closed for being idle or by an
  administrator, moves nobody at once (nobody clicked to leave).
- **Before linking is set up** the Account page shows no Discord panel at all (as the Voice Chat box
  hides when Discord is not set up); a player already linked still sees their card and Unlink.
- **"You're still in Lobby voice."** under Your room's title for a linked player in Lobby (the
  canvas's grey line said "Sam is still in Lobby voice."); nothing for another channel.
- **A failed move** (Discord refused, the player left voice meanwhile): "Couldn't move you into voice.
  Click Join voice again to open Discord." and the next click opens Discord. *(2026-12-06, a
  documentation check: `LobbyPage.tsx` says "Click Join Room Voice Chat again to open Discord." since
  spec 0157, 99e0cab8, released with this spec in 1.88.0; the game menu's line is "Couldn't move you.
  Click again to open Discord.", `battlefield/GameScreen.tsx`.)*
- **Linking again with another Discord account** replaces the link (one link per Arena account).

**Checked (RUN, 2026-12-06).** `DiscordLinkTest` (3 tests, the real server and the stand-in
Discord): the secret refused with a space, kept on a blank Save, emptied by Turn off, the redirect
address `PUBLIC_BASE_URL` + `/api/voice/link/back`, no Link Discord without it; the authorize address
asks `identify` only, with the bot's app as client; a cancel, a state from another session, a state
used twice are refused; the exchange sends the client's ID and secret and the token is revoked;
`discord_link` has no token column; another player cannot link the same Discord account (until it is
unlinked); a linked player not in voice, or in a music channel, is never moved (`NOT_IN_VOICE`,
`ELSEWHERE`, no move call), nothing moves in Lobby until the click, the click moves only the clicker
(Sam, linked and in Lobby, stays), `VOICE_YOU` says LOBBY / TABLE (with the room) / OTHER, closing the
room moves the closer to Lobby at once while somebody in another channel stays; Unlink is told. The
full server suite, ktlint and detekt pass. Server mutations (TEST-004): 7 of 8 caught (moving from
any channel, leaving moving nobody, the state not tied to the session, an `email` scope, the token
not revoked, Close room not moving the closer, a reusable state); not caught: sending a player their
own unchanged place again (no leak: it goes to them alone). `discordLink0156.test.tsx` (15 vitest
tests); page mutations 8 of 8 caught (one after adding the "click stopped" check).
`e2e/match-voice.spec.ts` on stack B, 1920x1080, against the stand-in (both tests passed twice): the
Client Secret saved in Admin's box, Link Discord through the (stand-in) authorize page, Linked with
the name and picture; in Your room, in a music channel Join voice still opens Discord, in Lobby it
moves the player with no new tab and reads In voice, and Close room puts them in Lobby at once; in a
game, the linked guest's menu Join voice moves them, the menu reads In voice, and Leave seat after
the game puts them in Lobby. Screenshots in `local/notes/p0156/` (admin-discord-secret,
account-discord-not-linked, account-discord-linked, room-join-voice, room-in-voice,
game-menu-in-voice). On stack B the redirect address reads `https://proxic.barnflix.net/...`
(the stack sets no `PUBLIC_BASE_URL`; the test answers the authorize page itself).

**Deferred, with triggers (PHASE-004):** a kicked player is not moved at once (trigger: the owner
asks); the real Discord run with screenshots (trigger: the owner saves the Client Secret on the live
server; the owner's check, as for 0155).

## Amendment 1 (owner, by prompt, 2026-12-06): Close room empties the table's voice at once

After testing 1.88.0 on the live server the owner chose **"Everyone at once"**: when the host presses
**Close room** (or leaves, which closes the room), everybody still in that table's Discord voice goes
back to Lobby straight away and the channel is deleted then, instead of the host at once and everyone
else after the minute. Rooms closed any other way (idle, an administrator, an update) keep the minute.

As built: `RoomAnnouncer.leftRoom` carries a third value, true when the host closed the room by it;
`VoicePlayers.leftRoom` then adds the room to `TableChannels.closeAtOnce` and asks for a pass, whose
`syncRooms`/`closeDue` make that channel due now (whether or not its minute had already begun).
`DiscordLinkTest` puts Sam in the table's voice too: both are in Lobby and the channel is gone within
ten seconds of Close room (it failed with the room left out of `closeAtOnce`).
