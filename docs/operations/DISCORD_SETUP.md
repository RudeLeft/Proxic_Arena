# Discord voice for the tables (spec 0155): setting it up

With this done, the Arena makes a Discord voice channel for every room,
named after the room, under a **Proxic Tables** category in your Discord
server. Each room, and the game screen's menu, gets a **Join voice**
button. One minute after a room closes, everyone still in its channel is
moved to the permanent **Lobby** voice channel and the table's channel is
deleted. The Lobby page gets a **Lobby Voice** box above Chat that shows
who is in the Lobby voice channel.

Without it (or with Discord down), the Arena works exactly as before: no
box, no buttons. A game never waits for Discord.

About 15 minutes, once. You need a computer with a browser; the Discord
app helps for step 3.

**The bot's key is a password.** You copy it from Discord's site straight
into the server's settings file. Never paste it into a chat, an email, a
report or a screenshot; if it ever leaks, reset it (step 5) and paste the
new one in.

---

## 1. A Discord account

Skip if you have one. Otherwise go to <https://discord.com/register>,
fill it in and confirm the email Discord sends.

## 2. A server for Proxic

1. In Discord, the **+** at the bottom of the server list on the left
   (**Add a Server**).
2. **Create My Own** → **For me and my friends**.
3. Name it, for example **Proxic Arena**, and **Create**.

You do not need to make any channels: the Arena makes **Proxic Tables**
and **Lobby** itself the first time. (If you already have a voice channel
called **Lobby** outside Proxic Tables, it uses yours.)

## 3. Your server's ID

1. **User Settings** (the gear by your name, bottom left) → **Advanced** →
   switch **Developer Mode** on. (This only adds "Copy ID" to menus.)
2. Close settings. **Right-click your server's icon** → **Copy Server ID**.
3. Paste it somewhere for step 7. It is a long number, like
   `1234567890123456789`.

## 4. The bot

1. Go to <https://discord.com/developers/applications> and sign in.
2. **New Application** → name it **Proxic Arena** → tick the agreement →
   **Create**.
3. On the left, **Bot**. Give it a name and a picture if you like.
4. **Public Bot**: switch it **off** (so only you can add it to servers).
5. **Privileged Gateway Intents**: leave all three **off** (Presence
   Intent, Server Members Intent, Message Content Intent). The Arena does
   not need any of them; see "What was checked" below. If you switched
   Server Members on earlier, it does no harm, but you can switch it off.
6. **Save Changes**.

## 5. The bot's key (token)

On the same **Bot** page: **Reset Token** → **Yes, do it!** (Discord may
ask for your password or a code) → **Copy**. Keep it on the clipboard for
step 7; Discord shows it only once. If you lose it, reset it again.

## 6. Invite the bot into your server

1. On the left, **OAuth2** → **URL Generator**.
2. **Scopes**: tick **bot** only.
3. **Bot Permissions**: tick exactly these four:
   - **View Channels**
   - **Manage Channels**
   - **Connect**
   - **Move Members**
4. Copy the **Generated URL** at the bottom, open it in your browser,
   choose your Proxic server, **Continue** → **Authorize**.

(The four together are the permissions number `17826832`, if Discord ever
asks for one.) Do not take **Connect** or **View Channels** away from the
bot on the Lobby channel or the Proxic Tables category later: moving
people into Lobby needs it to be allowed in there.

## 7. Put the settings on the Unraid server

1. Open the Unraid web page → **Terminal** (the `>_` icon, top right).
2. ```bash
   cd /mnt/user/appdata/proxic_arena/src
   nano .env
   ```
3. Add these three lines at the end (the key from step 5, the ID from
   step 3; the invitation link is step 8 and can be added later):
   ```text
   PROXIC_DISCORD_BOT_TOKEN=<paste the bot's key>
   PROXIC_DISCORD_SERVER_ID=<paste the server ID>
   PROXIC_DISCORD_INVITE_URL=<paste the invitation link>
   ```
   To paste in the terminal: right-click, or Ctrl+Shift+V.
4. **Ctrl+O**, **Enter** to save, **Ctrl+X** to leave.
5. **Docker** tab → **Compose** → `proxic-arena` → **Compose Up**. (Or, in
   the terminal: `docker compose up -d`.) The server restarts with the
   settings; rooms and games in progress follow the usual update rules.

## 8. An invitation link for players

Players need to be in your Discord server once before Join voice can take
them into a channel. The Lobby Voice box shows them this link
("First time? Join the Proxic Discord server first.").

1. In Discord, **right-click your server's icon** → **Invite People**.
2. **Edit invite link** (small, at the bottom): **Expire After: Never**,
   **Max Number of Uses: No limit** → **Generate a New Link**.
3. **Copy** it (it looks like `https://discord.gg/AbCdEf`) and put it in
   `.env` as `PROXIC_DISCORD_INVITE_URL` (step 7), then **Compose Up**
   again.

## 9. Check it works

1. In the Arena: **Admin** → **Server and Checks** → the **Discord** line
   says **Connected**.
2. In Discord, your server now has a **Lobby** voice channel and a
   **Proxic Tables** category.
3. Open a room in the Arena: a voice channel with the room's name appears
   under Proxic Tables within a few seconds, and the room shows
   **Join voice**.
4. Join the **Lobby** voice channel in Discord: within a second you appear
   in the Lobby Voice box.

If the Discord line says **Problem**, it says what:

| It says | Do |
| --- | --- |
| Discord refused the bot's key (PROXIC_DISCORD_BOT_TOKEN) | Reset the key (step 5), paste the new one into `.env`, Compose Up. |
| PROXIC_DISCORD_SERVER_ID should be the server's ID | Copy the server ID again (step 3); it is only digits. |
| The bot is missing a permission in the Discord server | Open the invite URL from step 6 again, or give the bot's role those four permissions in **Server Settings → Roles**. |
| ... Missing Access, code 50001 (or Unknown Guild, 10004) | The bot is not in that server: invite it (step 6), or check the ID. |
| Discord did not answer / is limiting how fast we call it | Discord is down or busy; the Arena tries again by itself. |

To switch it off: empty the first two lines in `.env` and Compose Up. The
channels already made stay in Discord until you delete them.

---

## What was checked (Discord's documentation, 2026-12-05)

From <https://docs.discord.com/developers/> (Discord moved its developer
docs there from discord.com/developers/docs):

- Making and deleting channels needs **Manage Channels**; listing them
  only shows channels the bot can **View**. A category holds at most
  **50** channels; a server at most **500** (Discord's error 30013) -- far
  above what the Arena makes (one per open room).
- Moving someone between voice channels needs **Move Members**, and the
  bot must be allowed to **Connect** to the channel it moves them into.
  It only works on people connected to voice.
- Seeing who is in voice needs the bot's live connection (the gateway)
  with the **Guilds** and **Guild Voice States** intents. **Neither is
  privileged**: the Server Members intent is not needed.
- Discord does **not** say who is talking on that connection; only a bot
  that joins the voice channel itself (with Discord's end-to-end voice
  encryption, required since 1 March 2026) hears that. So the box does not
  show who is talking (owner, 2026-12-06: dropped).
- Rate limits are read from each answer, never assumed, as Discord asks.
