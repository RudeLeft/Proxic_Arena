# 0155 — A Discord voice channel for each table

**Status:** **Approved by the owner 2026-12-05 (by prompt)**: canvas `local/canvases/discord-tables.html`.
Built after 0153 and 0154.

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
   channel.

**In the Arena:** each open room (Lobby list, inside the room, and the game screen's menu) shows a
**Join voice** button that opens its channel in Discord.

**The Lobby Voice box** (owner, by prompt, 2026-12-05; canvases `discord-join-placement.html` → `-v2`,
`discord-lobby-voice-box.html`, `discord-voice-button.html`, `discord-voice-show-more.html`):
- Its own box **above Chat** in the Lobby's right column, titled **Lobby Voice**, with a live count
  ("3 in voice"; "empty" when nobody is in).
- It lists who is in the Lobby voice channel **live**, by their Discord names and pictures. With
  no linking there is no Arena match, and only people already in the owner's server appear. People
  talking go first, with a green ring.
- **Pictures are the same size and frame as the Players box's** (the `Avatar` component at
  `ICON`, 40 px), wherever a face is shown in the box.
- **Show more, "A: Faces strip":** up to 3 people are listed. Past that, a strip of overlapping
  faces reads "+N more in voice · Show ▾". Opened, the list scrolls inside the box (about 7 rows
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
