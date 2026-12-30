# Discord voice for the tables: setting it up

With this done, the Arena makes a Discord voice channel for every room,
named after the room, under a **Proxic Tables** category in your Discord
server. Each room gets a **Join Room Voice Chat** button, and the game
screen's menu a **Join Voice**. One minute after a room closes, everyone still in its channel is
moved to the permanent **Lobby** voice channel and the table's channel is
deleted; when the host closes it (**Close Room**), at once. The Lobby page gets a **Voice Chat** box above Chat that shows
who is in the Lobby voice channel.

Without it (or with Discord down), the Arena works exactly as before: no
box, no buttons. A game never waits for Discord.

About 15 minutes, once. You need a computer with a browser; the Discord
app helps for step 3.

**The bot's key is a password.** You copy it from Discord's site straight
into the Arena's Admin page (step 7), where it is kept encrypted and never
shown again. Never paste it into a chat, an email, a report or a
screenshot; if it ever leaks, reset it (step 5) and paste the new one in.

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
   not need any of them; see "What Discord allows" below. If you switched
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

## 7. Paste the settings into the Arena

No terminal, no settings file, no restart.

1. In the Arena, signed in as an administrator: **Admin** → **Server and
   Checks**. Under the checks is the **Discord** box.
2. **Bot Key**: paste the key from step 5. (The box shows dots; that is
   right.)
3. **Server ID**: paste the ID from step 3.
4. **Invite Link (Optional)**: the link from step 8; you can add it later.
5. **Save**. Within a few seconds the badge beside **Discord** turns
   **Connected**.

After saving, the key box says **Saved ✓ (hidden)**: the key is never
shown again, here or anywhere. To change only the server ID or the invite
link, leave the key box empty and **Save**: the saved key is kept. To use a
new key, paste it in and **Save**.

**Advanced:** the settings file's `PROXIC_DISCORD_BOT_TOKEN`,
`PROXIC_DISCORD_SERVER_ID` and `PROXIC_DISCORD_INVITE_URL` still work while
the box has never been saved (the box then says the settings come from the
server's settings file). Once the box is saved, even with **Turn Discord
Off**, the box wins and those lines are ignored.

## 8. An invitation link for players

Players need to be in your Discord server once before a voice button can take
them into a channel. The Voice Chat box shows them this link
("First time? Join the Proxic Discord Server first.").

1. In Discord, **right-click your server's icon** → **Invite People**.
2. **Edit invite link** (small, at the bottom): **Expire After: Never**,
   **Max Number of Uses: No limit** → **Generate a New Link**.
3. **Copy** it (it looks like `https://discord.gg/AbCdEf`), paste it
   into the Discord box's **Invite Link** (step 7) and **Save**.

## 9. Check it works

1. In the Arena: **Admin** → **Server and Checks** → the **Discord** box
   says **Connected**.
2. In Discord, your server now has a **Lobby** voice channel and a
   **Proxic Tables** category.
3. Open a room in the Arena: a voice channel with the room's name appears
   under Proxic Tables within a few seconds, and the room shows
   **Join Room Voice Chat**.
4. Join the **Lobby** voice channel in Discord: within a second you appear
   in the Voice Chat box.

If the Discord box says **Problem**, it says what:

| It says | Do |
| --- | --- |
| Discord refused the bot's key. Paste a new one. | Reset the key (step 5), paste the new one into the box, **Save**. |
| The server ID is a long number, 17 to 20 digits | Copy the server ID again (step 3); it is only digits. |
| The saved bot key can't be read any more | The server's `PROXIC_SESSION_SECRET` changed: paste the key again and **Save**. |
| The bot is missing a permission in the Discord server | Open the invite URL from step 6 again, or give the bot's role those four permissions in **Server Settings → Roles**. |
| ... Missing Access, code 50001 (or Unknown Guild, 10004) | The bot is not in that server: invite it (step 6), or check the ID. |
| Discord did not answer / is limiting how fast we call it | Discord is down or busy; the Arena tries again by itself. |

To switch it off: **Turn Discord Off** in the box (it asks first). Voice
hides everywhere at once, as if it was never set up. The channels already
made stay in Discord until you delete them. (It also empties the Client
Secret of step 10.)

## 10. Let players link their Discord (about two minutes)

With this, players get a **Link Discord** button on their Account page.
Once linked, a player who is in **Lobby** voice and clicks **Join Room
Voice Chat** in their own room (or **Join Voice** in the game menu) is
moved into the table's voice by the bot, with no Discord window. Leaving
the room puts them back in Lobby. Nobody is ever moved into a table's
voice without clicking one of those first, and nobody is pulled out of
any other channel (a music channel, say). When a room closes, everyone
still in its channel is moved to Lobby, linked or not.

1. In the Arena: **Admin** → **Server and Checks** → the **Discord** box.
   Under the other boxes is **Redirect Address**: press **Copy** beside
   it.
2. In your browser, <https://discord.com/developers/applications> → your
   **Proxic Arena** app → on the left, **OAuth2**.
3. **Redirects** → **Add Redirect** → paste the address → **Save
   Changes** at the bottom.
4. On the same page, **Client Secret** → **Reset Secret** → **Yes, do
   it!** (Discord may ask for your password or a code) → **Copy**.
5. Back in the Arena's Discord box: paste it into **Client Secret** →
   **Save**. The box then says **Saved ✓ (hidden)**.

The **Client Secret is a password**, like the bot's key: kept encrypted,
never shown again, never pasted anywhere else. If it ever leaks, reset it
(4) and paste the new one in. Leave the box empty on a later Save and the
saved one is kept.

The Arena asks Discord only for a player's name and picture (Discord's
**identify**), never their email, and keeps only their Discord account's
number, name and picture. Only that player sees which Discord account is
linked; **Unlink** on their Account page deletes it.

If the redirect address the box shows is not the address players use to
reach the Arena, add `PUBLIC_BASE_URL` with that address to the compose
file's `environment` list (as for the email links). On a server installed
from `README.md`, save your web address in Admin, **Server and Checks**,
instead.

---

## What Discord allows

From Discord's documentation, <https://docs.discord.com/developers/>:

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
  encryption, which Discord requires) hears that. So the box does not
  show who is talking (owner's choice).
- Rate limits are read from each answer, never assumed, as Discord asks.
- Link Discord (`topics/oauth2`): Discord's authorization code
  grant starts at `https://discord.com/oauth2/authorize`; the code is
  exchanged at Discord's token address, form-encoded only, with the app's
  client ID and Client Secret; the **identify** scope "allows /users/@me
  without email". The client ID is read from the bot's own app
  (`GET /applications/@me` with the bot's key), so there is no field for it.
- A bot can move only somebody **already connected to voice** (Modify Guild
  Member, `channel_id`), with **Move Members** and **Connect**: the four
  permissions of step 6 already cover it. No link can put anybody into
  voice by itself.
