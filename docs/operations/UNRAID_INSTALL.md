# Installing Proxic Arena on Unraid

Three commands, then the GUI. Everything that used to be a manual
step — creating directories, fixing their ownership, generating
secrets, remembering `-f` flags, remembering to rebuild — is now done
by the project instead of by a person.

> **Verified on a real Unraid 6.12/7.x host.** The notes marked
> *Found by deploying* are failures this document exists to prevent.
>
> This gets the stack running, reachable on the LAN, and checked from
> outside through `proxic.barnflix.net` (Step 9).

**Everything requires a sign-in** (since 2026-10-24, the version and
the health checks too -- those answer only from inside the container),
and the first account is created by hand (everyone after it is
invited from the Admin page). Between
the stack starting and Step 5 below, the site shows a login nobody
can get past. That is expected, not a fault.

---

## Step 0 — Install Docker Compose Manager (first time only)

Unraid ships Docker but not the compose plugin.

1. Unraid web UI → **Apps** (Community Applications).
2. Search **Docker Compose Manager** (author: dcflachs) → **Install**.
3. A **Compose** section appears at the bottom of the **Docker** tab.

Check it took:

```bash
docker compose version
```

A version number means yes. "docker: 'compose' is not a docker
command" means the plugin did not install its binary — stop there.

**Disk space:** about **1.5 GB** for the pulled image, and about **42
GB** in the data folder for the server's own copy of the card pictures
(spec 0270). The copy stops by itself below 50 GB free, so have about
95 GB free before the first start, or set `PROXIC_PICTURE_COPY=false`
in `.env`. The host no longer builds, so the Forge clone and Maven
cache that used to need ~4 GB of array are GitHub's problem now.

---

## Step 1 — Get the code

Everything lives under one folder, `/mnt/user/appdata/proxic_arena/`:
the repository in `src/`, the data in `v2/`.

```bash
mkdir -p /mnt/user/appdata/proxic_arena && cd /mnt/user/appdata/proxic_arena
git clone https://github.com/RudeLeft/Proxic_Arena.git src
cd src && git log --oneline -1
```

The repository goes in `src/` rather than directly in
`proxic_arena/`, so the Compose Manager's own bookkeeping files land
beside the code and nowhere near the database. That separation is the
whole requirement — not which parent folder they sit under.

The repository is **public**; no credentials needed. If `git` is
missing, install **NerdTools** from Community Applications, or copy
the folder over SMB (about 56 MB, plus Git's own history).

Check the commit line is the one you expect. A deployment built from
the wrong commit is the kind of thing nobody notices for a week.

## Step 2 — Run the setup script

```bash
sh scripts/upkeep/unraid-setup.sh
```

It writes `.env`: production mode, a 32-byte session secret, a
16-byte database password, the public URL, and `COMPOSE_FILE` so that
no command ever needs `-f` flags again. (The compose file does not pass
`PUBLIC_BASE_URL` to the server; the server uses
`https://proxic.barnflix.net` unless the variable reaches it.)

Safe to run twice. **It never regenerates a secret that is already
set** — doing so to `POSTGRES_PASSWORD` would lock the server out of
an existing database, because PostgreSQL keeps whatever `initdb` was
given.

It prints what it did, never a secret value.

## Step 3 — Add the stack in the GUI

**Docker** tab → **Compose** → **Add New Compose Stack**:

| Field | Value |
| --- | --- |
| Stack Name | `proxic-arena` — exactly |
| Compose Source | **External folder** |
| folder | `/mnt/user/appdata/proxic_arena/src` |
| External ENV File Path | leave blank |
| Compose File Discovery | leave as default |

**The name must match.** `docker-compose.yml` sets
`name: proxic-arena` internally, but a `-p` flag from the plugin
overrides it. If the two disagree you get a second set of containers
on the same bind mounts, fighting over the same port. Two compose
files sharing a project name once replaced this stack's database with
a development one.

Leave discovery alone: `COMPOSE_FILE` in `.env` already names
`docker-compose.yml` and `docker-compose.unraid.yml`.

`docker-compose.local.yml` is **not** among them, deliberately — it
turns `Secure` off on session cookies, which is right for a laptop on
plain HTTP and wrong for anything reachable from outside.

## Step 4 — Compose Up

Press it. The host **pulls** a published image rather than building
one, so this takes about a minute rather than ten, and needs no
build space on the array.

Three things happen without being asked:

```text
init-data      chowns the data directory to the server's uid, exits
postgres       starts, becomes healthy
arena-server   pulls ghcr.io/rudeleft/proxic_arena:latest, then starts
```

- **`pull_policy: always`** is why there is no build step. GitHub
  Actions publishes `:latest` with each release; the host only ever pulls.
  Updates afterwards are two clicks — `UPDATING.md`.
- **`init-data`** is why there is no `chown` step. Docker creates a
  missing bind-mount source as `root`, the server runs as uid 100,
  and card art would fail with permission denied on the first import.

Watch the `arena-server` log for `Successfully applied N migrations`
(on a fresh database, every one in `server/src/main/resources/db/migration`;
an update applies only the new ones).

The image is public — an anonymous pull was verified — so nothing
needs a login. If a pull is ever refused with `denied`, check the
package's visibility: GitHub → the repository's **Packages** →
`proxic_arena` → **Package settings**.

The §1.61 "Forge mismatch" guard runs where the image is built (GitHub
Actions), so the host never sees it: a mismatched Forge fails that build
and no image is published.

## Step 5 — Create your account

Only the first administrator is made here. Everyone after that is
invited from the Admin page (**+ Invite**): they get a one-time link and
choose a display name and password; they sign in with the email they
were invited at (spec 0154). To have the server email those
links, see "Invitation email" below; without it, the Admin page gives
you the link to send yourself.

**Docker** tab → `arena-server` → **Console**:

```bash
/app/bin/arena-admin create you@example.com --name RudeLeft --admin
```

Use your own email address (it is what you sign in with) and the display
name other players will see (up to 12 characters).

It prompts for the password — twice, not echoed, never on a command
line, never in shell history. **Minimum 12 characters** (at most 1024, and not only spaces), no
other rules.

A password passed as `--password=...` is **refused outright**
(§3.58). Then:

```bash
/app/bin/arena-admin list
```

## Step 6 — Verify

```bash
docker compose exec arena-server wget -qO- http://127.0.0.1:8080/api/health/ready
```

Expected, exactly:

```json
{"status":"ok","checks":{"dataRoot":"ok","database":"ok","forgeWorker":"ok"}}
```

`http://<unraid-ip>:8765` should answer with the sign-in page. The server's
checks are in Admin under **Server and Checks**, which needs an
administrator's sign-in, so open `https://proxic.barnflix.net/admin?tab=server` after Step 5:
Server, Database, Live connection and Rules engine should all have a green
dot.

> **Signing in will not work on the LAN address, by design.** A browser
> will not keep a `Secure` cookie delivered over plain HTTP, so the
> login silently bounces back to the form. Use
> `https://proxic.barnflix.net`. The LAN port is the tunnel's (owner
> decision D2); without a session it shows only the sign-in page; `docs/operations/troubleshooting/AUTHENTICATION.md`
> leads with this.

If an indicator is not Ready:

| Indicator | Where to look |
| --- | --- |
| Database | `docker compose logs postgres`; check `POSTGRES_PASSWORD` |
| Rules engine | the five-state table in `FOUNDATION.md` |
| Live connection | the tunnel must pass `Upgrade` (Step 9, item 3) |

## Step 7 — Confirm the database is not exposed

```bash
docker compose ps
```

`postgres` must show `5432/tcp` with **no** host binding, and from
another machine `curl http://<unraid-ip>:5432` must fail.

Port 8765 **will** answer — that is PHASE 1 AMENDMENT 2: the
Cloudflare tunnel, which runs outside this stack, reaches the server on
it, so anything on your LAN can reach it too. Everything there needs a
session except the sign-in page and its own routes (sign-in, joining by
invitation, a password reset, confirming a new email (spec 0154)).
The health checks
answer only inside the container (404 from anywhere else).

## Step 8 — Survive a reboot

`restart: unless-stopped` is set, so Docker restarts containers
itself. The Unraid-specific risk is Docker starting before the array
mounts, leaving a bind mount under `/mnt/user` missing.

**Verified on this host, 2026-10-15:** Docker started after the array
mounted, the stack came back unattended, and readiness reported
`database: ok`, `forgeWorker: ok` through the tunnel.

---

## Where things are afterwards

```text
/mnt/user/appdata/proxic_arena/src/          repository, compose files, .env
/mnt/user/appdata/proxic_arena/v2/postgres   database (PostgreSQL 18 keeps it in 18/docker)
/mnt/user/appdata/proxic_arena/v2/data       card pictures (about 42 GB) and uploads (/data)
```

The data lives under `appdata` so Unraid's backup routines and the
Appdata Backup plugin find it. Named Docker volumes would work and
would be invisible to all of it.

The `v2/` level is not decoration. *Found by deploying:* Unraid's
compose tooling writes `name` and `project_name` files into appdata
subdirectories, and PostgreSQL's `initdb` **refuses a data directory
that is not empty** — two 8-byte files were enough to restart-loop
the database. (Under PostgreSQL 18 the database lives one folder
further down, `v2/postgres/18/docker`, which `initdb` makes itself, so
those files no longer matter; the `v2/` level stays.)

**Moving an existing install from PostgreSQL 16 to 18** is not an
ordinary update: `POSTGRES_18_UPGRADE.md`.

### What the server deletes by itself

Never accounts, decks, results, the Hall or Admin's
record of who did what. Each job says in the log how many went, and one
that fails stops nothing else.

| What | Where | When |
|---|---|---|
| A game's record and its engine log (spec 0246) | `data/match-records/`, `data/match-logs/` | Checked every hour; gone 30 days after the game was last written to (`PROXIC_MATCH_RECORD_DAYS` in `.env`; Admin's Server and Checks shows the days in use). Never a game being played; a log goes only once its record has |
| Password reset links, email changes, and invitations that are used, cancelled or expired (spec 0246) | database: `password_reset`, `email_change`, `account_invite` | 5 minutes after a start, then every 6 hours; gone 30 days after they ended |
| Sessions and Admin's sign-in rows | database | With the links above; see `docs/architecture/AUTHENTICATION.md` |
| What a killed server left of a deck being sent (spec 0246) | `data/temp/uploads/`, `data/temp/deck-imports/`, and `.part` files under `data/art/original`, `display` and `zoom` | 7 minutes after a start, then daily; only what nothing has written to for 24 hours |
| What Print Proxies fetched and made (spec 0279) | `data/temp/print-png/`, `data/temp/print-pdf/` | With the row above: daily, once a day old |
| Pictures neither a deck nor the picture copy has held for 30 days (specs 0052 and 0270) | `data/art/` | Weekly |

- Reports are not on this list: each keeps its own copies in `data/bug-reports/<number>/`, so it
  outlives the 30-day clean-up of game records, and stays until an administrator deletes it or
  makes a fresh start.

## Everyday commands

From the project folder, where `.env` sets `COMPOSE_FILE`:

```bash
docker compose ps                   # what is running
docker compose logs -f arena-server # follow the log
docker compose down                 # stop; data survives
docker compose up -d                # start, pulling if a newer image exists
```

**To deploy new code you need none of these.** In the Compose
plugin: *Check for Updates*, then *Update Stack*. See
`UPDATING.md`, including how to confirm which build is live and how
to roll one back.

> `docker compose down -v` destroys named volumes. Your data is in
> bind mounts so `-v` will not take it — but do not rely on that.
> Deleting the appdata folders will.

## Step 9 — Check it from outside

The tunnel is Cloudflare's, outside this stack, pointed at the host's
port 8765. A wrong setting there breaks the site in ways the LAN never
shows, so check from outside your network (a phone off Wi-Fi will do
for the first and third):

1. **The site loads.** Open `https://proxic.barnflix.net`: the sign-in
   page.
2. **A stranger gets nothing.** Signed out:
   ```bash
   curl -s -o /dev/null -w '%{http_code}\n' https://proxic.barnflix.net/api/version        # 401
   curl -s -o /dev/null -w '%{http_code}\n' https://proxic.barnflix.net/api/health/ready   # 404
   ```
3. **The live connection works through the tunnel.** Signed in as an
   administrator, **Live connection** under Admin's Server and Checks reads **Ready**, and
   the browser's network panel shows **101** for `/ws/user`. A page that loads while
   this fails means the tunnel is not passing the `Upgrade` header.
4. **The browser-security header is still there.**
   ```bash
   curl -sI https://proxic.barnflix.net | grep -i strict-transport-security
   ```
   HSTS comes from Cloudflare, not the server (§1.49); if it is gone, a
   Cloudflare setting dropped it.

`docs/operations/troubleshooting/FOUNDATION.md` covers each failure.

## Invitation email (optional, spec 0014)

The Admin page's **+ Invite** can email the invitation link itself. Set
the account up on the Admin page's **Email Account** tab: the email
server, port, security, username, password and From, then **Save** and
**Send a Test Email to** yourself. The tab says in plain words what went
wrong if the test fails. The password is stored encrypted and never
shown again; to change provider, fill the tab in again.

For Gmail, use a dedicated account (e.g. proxicarena@gmail.com) with
2-Step Verification on, and an **app password** (Google Account →
Security → App passwords), never the normal password. "Use Gmail's"
fills in the server and port.

Until it is set up, Admin's **Invite Someone** says so and shows the link to copy.

The settings file can still carry the account instead (the tab's
settings win when both exist):

```text
PROXIC_SMTP_HOST=smtp.gmail.com
PROXIC_SMTP_PORT=587
PROXIC_SMTP_SECURITY=starttls
PROXIC_SMTP_USERNAME=you@gmail.com
PROXIC_SMTP_PASSWORD=<a Gmail app password>
PROXIC_SMTP_FROM=Proxic Arena <you@gmail.com>
```

The tab's password is encrypted with a key made from
`PROXIC_SESSION_SECRET`: if that secret is ever changed, type the email
password into the tab again.

- The same email account sends each player report to every active administrator with an email
  address. It is sent after the report is saved and never holds up or fails the player; a send
  that fails is a line in the log (`EMAIL_NOT_SENT`). (owner's choice)
- At most 10 report emails go out in an hour, then one email says how many more came in. Admin's
  Reports has the switch, Email New Reports, on by default.
- A report's picture may be up to 10 MB. Raising that limit needs a check against the mail
  provider's: a picture grows by about a third inside an email, and Gmail takes 25 MB.
- Changing the mail server or its username means typing the email password again. The saved one
  is never sent to a different server (owner's choice).

## Your time zone (optional, but choose it before the first game)

`TZ` decides whose midnight the server uses. It sets when a Hall of
Champions season ends, which day a game counts for (Hat-trick, Iron Man,
Night Owl), and where a day starts when Admin deletes the games before a
date. Without it the server uses UTC, so a season ends in the late
afternoon or evening in America. To set it, add it to the compose file's
`arena-server` `environment` list, then Compose Up:

```yaml
      TZ: America/Denver
```

**Do not change it later.** The Hall is worked out from the finished games
each time, so a new time zone moves old games across midnight: a game near a
season's end can land in the other season, and trophies and badges already
earned can change. The daily card list check has a zone of its own
(`PROXIC_CARD_LIST_ZONE`) and does not follow `TZ`.

## Discord voice for the tables (optional, spec 0155)

A Discord bot can make a voice channel for every room, move everyone to a
permanent Lobby channel a minute after the room closes (at once when its
host closes it, spec 0156 Amendment 1), and show who is in
Lobby voice on the Lobby page. It needs a Discord server and a bot of your
own; **`docs/operations/DISCORD_SETUP.md`** has every click. The bot's
key, the server's ID and the invitation link go into **Admin → Server and
Checks → Discord** and **Save** (spec 0155 Amendment 1): no terminal, no
restart. Its badge says Connected, Not set up, or what went wrong. Leave it
empty and nothing about Discord shows.

Spec 0156 adds players' **Link Discord** (Account page), so Join Room Voice
Chat at a table (Join Voice in the game menu) moves a player in Lobby voice into the table's voice: the box's
**Client Secret** field, and the **Redirect Address** it shows pasted into
the Discord Developer Portal (DISCORD_SETUP.md, step 10). The server
uses `https://proxic.barnflix.net`, as for the email links; at any other
address, add `PUBLIC_BASE_URL` to the compose file's `environment` list.

(Advanced: `PROXIC_DISCORD_BOT_TOKEN`, `PROXIC_DISCORD_SERVER_ID` and
`PROXIC_DISCORD_INVITE_URL` in `.env` still work while the box has never
been saved; once it is saved, even with **Turn Discord Off**, the box wins.
The bot's key is kept encrypted with a key made from
`PROXIC_SESSION_SECRET`: if that secret is ever changed, paste the bot's key
into the box again.)

## Idle rooms (optional, spec 0054)

Rooms left sitting in the lobby close on their own, with a warning in the
room first. A room with a game in it is never closed this way. The
defaults suit most servers; to change them, add any of these to the
settings file (minutes) and Compose Up again:

```text
PROXIC_ROOM_ALONE_MINUTES=30      nothing happening, host by themselves
PROXIC_ROOM_TOGETHER_MINUTES=120  nothing happening, two players in it
PROXIC_AWAY_MINUTES=10            host offline: the room closes; guest
                                  offline: they leave it; in a game, the
                                  player still there may end it
PROXIC_ROOM_WARNING_MINUTES=5     how long before closing the room says so
```

Leave them out to keep the defaults.


## Never set: PROXIC_TEST_DEALS (spec 0098), PROXIC_TEST_TIMING (P11-D0), PROXIC_TEST_DELTA_CHECK (P11-D4), PROXIC_TEST_MAIL_DIR (spec 0154), PROXIC_TEST_DISCORD_URL (spec 0155), PROXIC_TEST_SCRYFALL_URL (spec 0268)

`PROXIC_TEST_DEALS` is a switch for automated tests only: it lets a test choose the cards a game deals.
`PROXIC_TEST_TIMING` is another: it writes a timing line to the logs for every board and message (Phase 11's
measurements). `PROXIC_TEST_DELTA_CHECK` adds the whole board to every update so a test can compare the two
(P11-D4). `PROXIC_TEST_MAIL_DIR` writes every email to a folder instead of sending it,
`PROXIC_TEST_DISCORD_URL` points the Discord bot at a stand-in Discord, and `PROXIC_TEST_SCRYFALL_URL` points
the card list and proxy printing at a stand-in Scryfall. None of them must **ever** be set on this server --
not in the settings file, not in a compose file. The production compose files do not pass them to the
container, and the project's checks fail if they ever do (`scripts/records/check-test-switch.py`).
