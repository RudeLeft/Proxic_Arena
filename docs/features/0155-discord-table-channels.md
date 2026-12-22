# 0155 — A Discord voice channel for each table

**Status:** **Approved by the owner 2026-12-05 (by prompt)**: canvas `local/canvases/discord-tables.html`.
Built after 0153 and 0154.
**Released** in 1.87.0 (2026-12-06, with Amendment 1; the owner's real-server check passed
2026-12-06). *(Note added 2026-12-06, a documentation audit; the body below is unchanged.)*
**1.87.1** (2026-12-06): the Lobby box renamed **Voice Chat** (owner, in chat) and the Discord buttons
made "app first, then browser" (owner, by prompt), both recorded under "The Lobby Voice box" below.
Spec 0156 (approved 2026-12-06) adds Link Discord and the bot's move on Join voice.
Spec 0157 (approved 2026-12-06) changes the words below: JOIN LOBBY VOICE CHAT / "Opens in Discord"
(the headset badge moved to the title), "No players connected.", and JOIN ROOM VOICE CHAT on the
rooms (the game menu keeps "Join voice").

**Owner request** (2026-12-05): "Can you investigate if it is possible to setup a discord server … so
people in the proxic lobby can join a channel and anytime a room is created it dynamically creates a
room for that table/room and once the table/room is over it closes out that game chat or something
like that?" Then, on the canvas: "could it throw everyone automatically back into lobby?"

**Decisions** (by prompt):
1. **"A: Anyone in the server"**: every table's channel is open to everyone in the owner's Discord
   server. There is no account linking; players join the server once from a link the Arena shows.
2. **"A: Voice only"**: one voice channel per room, named after the room (display names and room
   names only, never an email), under a **Proxic Tables** category the Arena makes the first time.
3. **"A: 1 min after room closes"**: the channel is deleted one minute after its room closes. A
   rematch in the same room keeps the same channel.
4. **"Yes, include it"**: the server has a permanent **Lobby** voice channel. When a table's minute is
   up, the bot moves everyone still in that table's channel into Lobby, then deletes the table's
   channel. *(2026-12-06, a documentation check: since spec 0156 Amendment 1, 0e9ed771, built after
   1.88.0 and not yet released, a room the host closes (Close room, or the host leaving) has its
   voice emptied to Lobby and its channel deleted at once, `TableChannels.closeAtOnce`; rooms closed
   any other way keep the minute.)*

**In the Arena:** each open room (Lobby list, inside the room, and the game screen's menu) shows a
**Join voice** button that opens its channel in Discord.

**The Lobby Voice box** (owner, by prompt, 2026-12-05; canvases `discord-join-placement.html` → `-v2`,
`discord-lobby-voice-box.html`, `discord-voice-button.html`, `discord-voice-show-more.html`):
- (Renamed **Voice Chat** by the owner in chat, 2026-12-06, after 1.87.0; everything below still
  applies.)
- (Owner, by prompt, 2026-12-06, "App first, then browser": a plain click on JOIN LOBBY DISCORD or
  any Join voice tries the Discord desktop app's own link, `discord://-/channels/{server}/{channel}`,
  and opens the https channel in a browser tab only if the page kept focus for 2 seconds (no app).
  `frontend/src/discordApp.ts`; the href stays https, so Ctrl/middle click and "Copy link" are
  unchanged. Checked: Chromium and WebKit stay on the page when no app is installed (a plain click
  opened the browser tab after 2.1 s on stack B); Firefox not checked. The browser test reads the
  links' addresses instead of clicking them, because the browser's "Open Discord?" prompt holds later
  clicks (Ctrl+click opened no tab on CI's Linux browser, run 47687007649); its last action is one
  plain click that checks the fall-back tab.)
- Its own box **above Chat** in the Lobby's right column, titled **Lobby Voice**, with a live count
  ("3 in voice"; "empty" when nobody is in).
- It lists who is in the Lobby voice channel **live**, by their Discord names and pictures. With
  no linking there is no Arena match, and only people already in the owner's server appear. They
  are listed in the order they came in. (A green ring for people talking was dropped by the owner,
  by prompt, 2026-12-06, "Drop the ring": Discord only tells a bot that joins the voice channel
  itself who is talking.)
- **Pictures are the same size and frame as the Players box's** (the `Avatar` component at
  `ICON`, 40 px), wherever a face is shown in the box.
- **Show more, "A: Faces strip":** up to 3 people are listed. Past that, a strip of overlapping
  faces reads "+N more in voice · Show ▾" (Decision 124, spec 0257: now "See all 11", everyone in voice). Opened, the list scrolls inside the box (about 7 rows
  tall, so Chat is never pushed off) with "Show fewer ▴".
- **The button, look 1:** a big Discord-blue button with a headset icon, **JOIN LOBBY DISCORD**, a
  second line "Voice chat · opens in Discord", and an arrow. It opens the Lobby voice channel in
  Discord.
- With nobody in voice: "Nobody in voice yet. Be the first." If the bot's live connection drops:
  "Voice list unavailable", and the button still works.
- The box and every Join voice button appear only when Discord is set up. The live list needs the
  bot to stay connected to Discord (its gateway) and watch the Lobby channel's voice states. Check
  in Discord's current documentation which permissions or intents that needs.
- Admin → Server and Checks gets a Discord line: connected / not set up / the last error.

**Amendment 1: settings on the Admin page** (owner, by prompt, 2026-12-06: "Build the Admin box";
"Hold, release with box"; canvas `local/canvases/discord-admin-settings.html`). The owner does not
want a terminal step. As built, the settings were in `.env` and the host also needed a `git pull`
of the compose file (UPDATING.md: compose-file changes need a pull).
- Admin → Server and Checks gets a **Discord** box: **Bot key**, **Server ID**, **Invite link
  (optional)**, **Save**, and **Turn Discord off** once set. Its badge is the Discord line: Not set
  up / Connected / Problem with Discord's reason.
- Saved in the Arena's database. Saving takes effect in a few seconds, with no restart and no
  Update. Turn Discord off empties all three; voice hides, as if never set up.
- The key is **never sent back**: after saving, the box shows "Saved ✓ (hidden)". A blank key box
  on Save keeps the saved key; pasting a new one replaces it. Never logged, never in an admin-action
  row, never in a page.
- `.env`'s three settings still work when the box has never been saved; once saved, the box wins.
- The setup guide's step 7 becomes the Admin box. No terminal step remains.
- One release, 1.87.0, carries 0155 with this amendment and the new Deck Depot picture.

**Never:**
- A game never waits on, or fails because of, Discord. If Discord is off, unreachable or rate-limited,
  rooms and games work as today and the button hides.
- No email and no account detail goes to Discord.

**The owner's part:**
- Create the Discord account, server and bot application.
- Invite the bot with Manage Channels and Move Members.
- Put the bot's key and the server's ID into the Unraid settings themselves. The key is never handled
  by Claude.

Click-by-click steps go in `docs/operations/` with the build.

**Build notes:**
- First check Discord's current API documentation for channel creation and deletion, moving members,
  rate limits, channels per server, and the permissions named above. Record what was checked.
- After a restart, clear leftover table channels: any channel in Proxic Tables with no open room.

**Checks:**
- Server tests against a stand-in Discord: create on room open, keep on rematch, move then delete one
  minute after close, cleanup on start, and no call blocking or failing a room or game when Discord
  errors.
- The player-words check.
- A run against the owner's real server once it is set up, with screenshots.
  **Done 2026-12-06 on 1.87.0, by the owner:** Admin's Discord box saved and "Connected"; the
  bot made **Lobby** and **Proxic Tables** on the real server; the owner reported "It looks like
  everything is working". No screenshots were taken.

## As built (2026-12-05) -- what was built, not a change to the spec

**Discord's documentation, checked 2026-12-05** (UPSTREAM-DOC; Discord moved its developer docs
from `discord.com/developers/docs` to `docs.discord.com/developers/`, which the old addresses
redirect to):

- `resources/guild`: Create Guild Channel (`POST /guilds/{guild}/channels`, needs MANAGE_CHANNELS;
  only `name` required; `type`, `parent_id`), Get Guild Channels (omits channels the bot cannot
  VIEW), Modify Guild Member (`PATCH /guilds/{guild}/members/{user}`): `channel_id` moves a member
  "if they are connected to voice", and the bot "must have permissions to both connect to the
  channel and have the MOVE_MEMBERS permission".
- `resources/channel`: Delete Channel (`DELETE /channels/{id}`, MANAGE_CHANNELS, cannot be undone;
  deleting a category does not delete its children); GUILD_VOICE = 2, GUILD_CATEGORY = 4; a
  category holds up to 50 channels. The 500-channels-per-server limit (error 30013) is not on that
  page; it is Discord's error-code list as third parties quote it (INFERENCE for the exact number).
- `topics/rate-limits`: per-route buckets in `X-RateLimit-*` headers, a 429 carries
  `retry_after`, a global 50 requests a second, 10,000 invalid (401/403/429) requests in 10 minutes
  bans the address, and "rate limits should not be hard coded into your app".
- `events/gateway` and `events/gateway-events`: intents GUILDS (1 << 0) and GUILD_VOICE_STATES
  (1 << 7) are **not privileged** (only GUILD_MEMBERS, GUILD_PRESENCES and MESSAGE_CONTENT are);
  GUILD_CREATE carries `voice_states` and, without GUILD_PRESENCES, `members` "will only contain
  your bot and users in voice channels"; VOICE_STATE_UPDATE on every join, leave and move. Hello,
  heartbeat and ACK, Resume with `resume_gateway_url`, Identify limited to 1000 a day.
- `resources/voice`: the voice state object has **no "speaking" field**. `topics/voice-connections`:
  who is speaking (op 5) arrives only on a voice connection the bot opens by joining the channel,
  and Discord "will only support E2EE calls starting on March 1st, 2026" (DAVE).
- `topics/permissions`: VIEW_CHANNEL 0x400, MANAGE_CHANNELS 0x10, CONNECT 0x100000, MOVE_MEMBERS
  0x1000000 (together 17826832).
- `reference`: API v10, `Authorization: Bot <token>`, `User-Agent: DiscordBot ($url, $version)`,
  picture addresses (`avatars/`, `guilds/.../avatars/`, `embed/avatars/{(id >> 22) % 6}`). The
  channel link `https://discord.com/channels/{server}/{channel}` is Discord's own "Copy Link"
  form; it is not in the developer docs (USER-visible behaviour, not verified against the real
  Discord here).

**Against the owner's setup steps** (bot permissions Manage Channels, Move Members, View Channels,
Connect; Server Members Intent switched on): the four permissions are right and all four are needed
(Connect, because a move needs the bot to be allowed to connect to Lobby; View Channels, because the
channel list hides what the bot cannot see). **The Server Members Intent is not needed**: the box
only needs GUILDS + GUILD_VOICE_STATES, neither privileged, and the members in voice come with them.
Leaving it on is harmless; `docs/operations/DISCORD_SETUP.md` says to leave all three privileged
intents off.

**A finding that contradicts the spec (PHASE-003):** "People talking go first, with a green ring"
has no source. The bot's live connection is never told who is talking; only a bot that joins the
voice channel itself, over Discord's end-to-end encrypted voice (DAVE, an MLS-based protocol, with
no JDK implementation), hears it. Built: the box orders talking people first and draws the ring and
"talking" when the page is told someone is talking (`VoicePerson.talking`), and the server never
says so today, so nobody shows as talking. **Owner, by prompt, 2026-12-06: "Drop the ring"**; the
ring, the word and the talking-first order were then removed from the page.

**Design.** `server/.../discord/`:
- `DiscordConfig` (the settings: `PROXIC_DISCORD_BOT_TOKEN`, `PROXIC_DISCORD_SERVER_ID`,
  `PROXIC_DISCORD_INVITE_URL`; TEST ONLY `PROXIC_TEST_DISCORD_URL`, a stand-in Discord, added to
  `scripts/check-test-switch.py`). The key is read only for the Authorization header; its
  `toString` and `ServerConfig.toString` print `<set>`.
- `DiscordRest` (the JDK HTTP client, HTTP/1.1: its default offers an `Upgrade: h2c` on a plain
  `http://` address, which the browser test's stand-in took for a WebSocket): list, create and delete channels, move a member,
  the gateway address. `DiscordAnswers.kt`: an empty bucket is waited for, a 429's `retry_after` is
  waited out when under 5 seconds and otherwise handed back; errors in words for the Admin line,
  never the key.
- `DiscordGateway` + `VoiceStates` (the JDK WebSocket client): intents 129, heartbeats, resume,
  reconnects spaced 1, 5, 15, 30, 60 s; a refused key (close 4004) stops it.
- `TableChannels`: the pass that makes Discord match the open rooms: Proxic Tables and Lobby found
  by name or made; a channel per open room named as the room (one line, at most 100 characters);
  a closed room's channel kept one minute, then everyone in it moved to Lobby, then deleted; after a
  restart, channels in Proxic Tables named as exactly one open room are adopted and the rest cleared
  at once. No database table: a restart adopts by name. Each fresh live session (Guild Create)
  makes the next pass list the channels again, so one deleted while the bot was disconnected is
  forgotten and made again (found by running the browser test twice against a fresh stand-in).
- `DiscordVoice`: its own two daemon threads. The lobby's `publishRooms` calls `nudge()` (a flag
  and a task; never blocks, never throws), plus a pass every 15 seconds; it reads
  `RoomList.active()` itself. Discord down (no answer, 5xx, 401, a long 429): no calls until the
  wait is over (30 s, or Discord's `retry_after`), every page told `available: false`. One table
  refused a channel (the 50-a-category limit, say): that table goes without, the rest carry on.
- `VoiceFaces`: `GET /api/voice/faces/{id}` (signed in; GUARDED_API) serves the picture of
  somebody in voice now, fetched once from Discord's picture server and kept in memory (200), so
  the page's CSP stays `img-src 'self'` and a player's browser asks nothing of Discord until they
  click.
- The lobby sends `VOICE` on connect and on every change (`LobbySocketHandler`, `voiceMessage`,
  documented in `LOBBY_PROTOCOL.md`), one send at a time and each the newest view (the browser
  test once ended on "9 in voice" of 11: two sends launched together can arrive out of order); Admin's `ServerStateView.discord` is the Discord line.

Page: `LobbyVoice.tsx` (the box and `JoinVoice`), `voice.ts` (order and fold, three listed then the
faces strip), `lobby.ts` (`VOICE`, `asVoice`: only `https://discord.com|discord.gg` links and
`/api/voice/faces/` pictures are kept), `Avatar`'s new `src` (the same frame at `ICON`). Join voice
on an Open Rooms card, a Games being played row, Your room's title row, and the game menu ("Talk
with your table in Discord."). Admin → Server and Checks: Discord, "Connected" / "Not set up" /
"Problem" with Discord's words, and "Last error N minutes ago: ..." kept after it recovers.

**One addition the spec implies but no canvas drew:** decision 1 says players join the server once
"from a link the Arena shows". The box shows, under its button and only when
`PROXIC_DISCORD_INVITE_URL` is set: "First time? Join the Proxic Discord server first."
**Owner, by prompt, 2026-12-06: "Keep the line".**

**Deferred, with triggers (PHASE-004):** who is talking, dropped 2026-12-06 (trigger: the owner wants it enough to run a
voice-connected bot, or Discord sends speaking on the gateway); account linking and private table
channels (decision 1 B; trigger: the owner asks); the real-Discord run with screenshots (trigger:
the owner's server and bot are set up; the spec's last check).

**Test stacks.** `ci/local-stack.sh` points each stack at `http://host.docker.internal:<port + 1000>`
and CI's compose file at port 9080 (both add `host.docker.internal:host-gateway`). Only
`e2e/match-voice.spec.ts` starts the stand-in there (`e2e/discord-stand-in.ts`, a WebSocket server
written out over `node:http`); for every other spec nothing listens and Discord is "down": no box,
no buttons, as before.

## Amendment 1 as built (2026-12-06) -- what was built, not a change to the spec

**Server.** `V046__discord_settings.sql`: one row (`token_sealed`, `server_id`, `invite_url`,
who and when). `discord/DiscordSettings.kt`: the box's settings once the row exists, else the
settings file's (`current()`); the key sealed with AES-256-GCM under its own key derived from
`PROXIC_SESSION_SECRET` (`SecretBox`, now with a purpose, the mail password's unchanged), as the
Email tab's password is; `view()` says only `keySaved`, with `source` ADMIN / SERVER (the settings
file, the box never saved) / NONE. "Turn Discord off" keeps the row with all three empty, so a key
still in `.env` stays ignored. A blank key on Save keeps the key in use: the box's, or the settings
file's (sealed into the row) while the box was never saved. Validation, in the owner's words: server
ID 17-20 digits; invite link empty or `https://discord.gg/...` / `https://discord.com/invite/...`;
no key saved and none pasted; a key with spaces in it. `discord/DiscordSwitch.kt`: holds the running
`DiscordVoice`; a Save or Turn off stops it (its tables' thread, its live connection) and starts a
new one with the new settings, or none; every lobby page is told `available: false` at once (the
new channels follow on its first pass). Rooms reach it only through `nudge()` and `view()`, which
read one volatile field and never take the Save's lock; a Save waits for nothing Discord does
(measured on stack B: 19 ms). Only the running `DiscordVoice` may tell the pages anything (a
stopped one's late news is dropped), and `DiscordGateway.stop()` now bumps its generation and closes
a connection that finishes opening after the stop. `admin/AdminDiscordRoutes.kt`: GET, PUT and
DELETE `/api/admin/discord`, administrators only with the CSRF check (`asAdmin`), recorded as
`DISCORD_SETTINGS_SAVED` ("key replaced" / "key kept", never the key) and `DISCORD_TURNED_OFF`.
Discord's refusal of the key now reads "Discord refused the bot's key. Paste a new one." (no
`PROXIC_DISCORD_BOT_TOKEN`); a box-saved key the server can no longer open (the session secret
changed) says to paste it again.

**Found by the preflight (RUN, `AdminEmailSignInTest`):** spec 0154's email switch holds back
V045 *and every migration after it* while an account would be locked out, so a held server has no
`discord_settings` table, and the first build would not start there. `DiscordSettings` now checks
the table is there (`to_regclass`): until it is, the settings file's settings are used and Save or
Turn off answer, in words, that the box can be saved once the server has switched to email sign-in.
`EmailSwitchTest` counted exactly one migration after V044; it now counts the pending ones.

**Page.** `AdminDiscord.tsx`, under the checks on Server and Checks: the canvas's box, its badge the
Discord line (`discordLine`, the same words and tones; "Last error N minutes ago" kept), so the
checks list's own Discord row went (one status, not two). The key is a password field with
autocomplete off; after a Save it is emptied and reads "Saved ✓ (hidden)" in green. A box filled
from the settings file says "These settings come from the server's settings file. Saving here takes
over from it." Turn Discord off asks first ("Turn Discord off? Voice hides for everyone. Channels
already made stay in Discord."). While connecting the box re-reads its line every 1.5 s, else every
30 s.

**Checked.** RUN: `DiscordSettingsApiTest` (5 tests; the fifth is the held email switch above; the real server and the stand-in Discord): Save
connects with no restart and the Lobby Voice box reaches the page; a new server ID switches (the old
live connection closed, the new server's channels made, the kept key used); a new key replaces the
old; Turn off sends `available: false`, closes the live connection and makes no more calls, and
leaves the channels; neither key is in any answer, admin-action row or log line; every refusal;
players refused (403), and a change without the CSRF header; the settings file works until the box
is saved, and after Turn off and a restart the box still wins; Save and Turn off answer in under 2 s
while Discord hangs for 30 s. `adminDiscord0155.test.tsx` (7 vitest tests): Not set up / Connected /
Problem, Saved ✓ (hidden), a blank key sent as none, Turn off's question, a refusal's words.
Mutations (TEST-004): 10 of 11 server mutations caught (the key in the action row, in a GET answer,
in the log; Save or Turn off not restarting; the old Discord not stopped; a blank key not kept; the
settings file winning over the box; Turn off not told to the pages (caught after the test first
drained the earlier messages); the server ID unchecked). Not caught: a live connection that finishes
opening after its stop not being closed, a race no test forces. 9 of 9 page mutations caught.
Real clicks on stack B, 1920x1080, with the e2e stand-in Discord (`local/notes/p0155/admin-discord-*.png`):
the box from the settings file (Problem: the stand-in not yet running), Turn off's question, Not set
up, a refused server ID, Save then Connected with "Saved ✓ (hidden)", the Lobby's Voice box with
somebody in it and the First time? line, Turn off, and an open Lobby tab losing the box with no
reload. No key in the stack's log.

**Not checked here:** the owner's real Discord (still the spec's last check).
