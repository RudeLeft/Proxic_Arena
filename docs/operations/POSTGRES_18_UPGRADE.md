# Moving the database from PostgreSQL 16 to 18 (Unraid)

**Once, by hand, with the site down for a while.** Spec 0130 step 10.
Done on the live server with the owner on 2026-12-02 (PostgreSQL 16.4
to 18.7; spec 0130, "The live move"); kept as the record and for its
Rollback.
Every other update is two clicks (`UPDATING.md`); this one is not,
because PostgreSQL 18 cannot open the files PostgreSQL 16 wrote. The
database is copied out of 16 into a file, and read back into a new,
empty 18.

Nothing here deletes anything. The 16 database folder is **moved
aside, not deleted**, and stays there as the way back (Rollback, at
the end) until you decide you no longer need it.

```text
step                               rehearsal   plan for (typing included)
1  pre-checks                      10 s        2 min
2  Appdata Backup (the plugin)     16 s *      whatever your backups take; often 5-15 min
3  stop the server                 2 s         1 min
4  fingerprint + full dump of 16   1 s         2 min
5  stop the stack                  1.5 s       1 min
6  move the 16 folder aside        0.7 s       1 min
7  update the compose files        1.6 s       2 min (the first pull of 18: a 120 MB download)
8  start PostgreSQL 18 alone       6 s         1 min
9  restore the dump into 18        1 s         1 min
10 compare, then start everything  9 s         2 min
11 check it in the browser         2 min       5-10 min
                                                ----------
                                                about 30 minutes with the backup
```

\* a stand-in: the rehearsal copied the folder with `tar`; the plugin
was not available off Unraid.

The rehearsal's database was small (a 48 MB folder, an 82 KB dump: a
few hundred rows), so its dump and restore took a second each. They
grow with your database; step 1 says how big yours is. Measured on the
same PC with a made-up database of a 1.2 GB folder (a 477 MB dump):
**dump 5 s, restore 34 s**. Unraid's disks are slower than that PC's,
so allow several times that: for a folder of about 1 GB, plan on a
minute for the dump and up to five for the restore.

**Who and when.** The owner, at the server, on an evening with no game
being played. Keep this page open beside the Unraid terminal
(**Unraid web UI → the `>_` Terminal icon**, top right). Every command
is copied and pasted as it stands; nothing in them needs changing.

**If anything does not look like the "You should see" line**, stop
there. Nothing up to step 8 has changed your database at all, and
from step 8 on, the Rollback section puts everything back.

---

## 1 — Pre-checks

```bash
cd /mnt/user/appdata/proxic_arena/src
docker compose ps
docker compose exec -T postgres postgres --version
du -sh /mnt/user/appdata/proxic_arena/v2/postgres
df -h /mnt/user/appdata
git status --short
git log --oneline -1
```

You should see:

- `docker compose ps`: `proxic-arena-postgres-1` and
  `proxic-arena-arena-server-1`, both `Up ... (healthy)`.
- `postgres (PostgreSQL) 16.16` (or another 16.x).
- `du`: the database's size, e.g. `60.0M	/mnt/user/...`.
- `df`: **free space at least three times that size** (the dump, the
  new database, and the old folder kept beside it).
- `git status --short`: **nothing**. (If it lists files, someone
  changed the compose files on the server; stop and ask.)
- `git log`: one line, e.g. `2bc99aa0 Spec 0130 step 8a ...`.
  **Write the first word down (the commit) — it is the Rollback's
  way back.**

Then tell the players the site is going down for about half an hour,
and check the Admin page's **Rooms in use** tile says "no games
running" (spec 0139).

## 2 — Appdata Backup (the plugin)

The plugin's copy of the whole `appdata` folder, as it is tonight:
the belt to the next step's braces.

**Unraid web UI → Settings → Appdata Backup → Manual backup →
Start backup.** Wait for it to say it finished, then check its log
lists `proxic_arena` with no errors.

The plugin can stop the containers it backs up and start them again
afterwards (on the live move it did not stop them). When it has
finished, check they are up:

```bash
cd /mnt/user/appdata/proxic_arena/src && docker compose ps
```

You should see: both containers `Up ... (healthy)`, as in step 1.

## 3 — Stop the server (the database keeps running)

From here on the site is down: no one can change anything while it is
copied.

```bash
cd /mnt/user/appdata/proxic_arena/src
docker compose stop arena-server
docker compose ps
```

You should see: `Stopped` (or `Container proxic-arena-arena-server-1
Stopped`), then only `proxic-arena-postgres-1` in the list, still
`Up ... (healthy)`.

## 4 — Fingerprint and full dump of the 16 database

Both files go in a `backups` folder beside `src` and `v2`, **outside
the database's own folder**, so nothing that happens to the database
can touch them.

**4a — the fingerprint**: every table's row count and a checksum of
its contents, to compare with 18 at step 10. Paste all of it, from
`mkdir` to the last `SQL` line:

```bash
mkdir -p /mnt/user/appdata/proxic_arena/backups
cd /mnt/user/appdata/proxic_arena/src
docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -v ON_ERROR_STOP=1' > /mnt/user/appdata/proxic_arena/backups/pg16-fingerprint.txt <<'SQL'
SELECT format('%s|%s|%s', c.relname,
  (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM public.%I', c.relname), false, true, '')))[1]::text,
  (xpath('/row/h/text()', query_to_xml(format('SELECT md5(coalesce(string_agg(md5(t::text), '''' ORDER BY md5(t::text) COLLATE "C"), '''')) AS h FROM public.%I t', c.relname), false, true, '')))[1]::text)
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
ORDER BY c.relname COLLATE "C";
SQL
cat /mnt/user/appdata/proxic_arena/backups/pg16-fingerprint.txt
```

You should see one line per table, name, rows, checksum, about 25
lines, starting:

```text
account_invite|0|d41d8cd98f00b204e9800998ecf8427e
admin_action|0|d41d8cd98f00b204e9800998ecf8427e
app_user|6|8bba3c2265541c303d02c444fd7ee09a
...
flyway_schema_history|38|9e558499f69c873be1ffe64459961035
...
```

(Your numbers and checksums are your own. `app_user` is your
accounts; `flyway_schema_history` is the list of database changes the
server has made, one row per change.)

**4b — the full dump**: everything PostgreSQL holds — the accounts it
signs in with, the database, every table and row — as one file.

```bash
cd /mnt/user/appdata/proxic_arena/src
docker compose exec -T postgres sh -c 'pg_dumpall -U "$POSTGRES_USER"' > /mnt/user/appdata/proxic_arena/backups/pg16-dumpall.sql && echo DUMP-EXIT-OK
ls -lh /mnt/user/appdata/proxic_arena/backups/
tail -n 3 /mnt/user/appdata/proxic_arena/backups/pg16-dumpall.sql
grep -c '^COPY public\.' /mnt/user/appdata/proxic_arena/backups/pg16-dumpall.sql
wc -l < /mnt/user/appdata/proxic_arena/backups/pg16-fingerprint.txt
```

You should see, **all four**, or stop:

- `DUMP-EXIT-OK`.
- the dump's size: not zero; for a small database a few megabytes.
- among its last three lines,
  `-- PostgreSQL database cluster dump complete` (then `--` and an
  empty line). A dump cut short never has this line.
- the two numbers are **equal**: one `COPY` (a table's rows) in the
  dump for every table in the fingerprint.

## 5 — Stop the stack

```bash
cd /mnt/user/appdata/proxic_arena/src
docker compose down
docker compose ps
```

You should see: `Container proxic-arena-postgres-1 Removed` (and the
server, init-data and network lines), then an empty list. **Never add
`-v` here.** (Your data is in folders, not in Docker volumes, so `-v`
would not reach it — but there is no reason to find out.)

## 6 — Move the 16 folder aside (never delete it)

```bash
cd /mnt/user/appdata/proxic_arena/v2
mv postgres postgres-16
mkdir postgres
cat postgres-16/PG_VERSION
ls postgres-16
ls -A postgres
```

You should see: `16`; then the old database's own folders (`base`,
`global`, `pg_wal`, `PG_VERSION`, `postgresql.conf` and so on); then
**nothing** for the new, empty `postgres` folder.

`postgres-16` is the Rollback. Leave it exactly as it is.

## 7 — Update the compose files

The release with PostgreSQL 18 changes `docker-compose.yml` (the
database image) and `docker-compose.unraid.yml` (where the folder is
mounted), so this is the one kind of update that needs a pull
(`UPDATING.md`, "Icons on the Docker tab").

```bash
cd /mnt/user/appdata/proxic_arena/src
git pull
git log --oneline -1
grep -n 'image: postgres' docker-compose.yml
grep -n 'v2/postgres:' docker-compose.unraid.yml
docker compose pull
```

You should see:

- `git pull` listing the changed files, ending without an error.
- the new commit line.
- `image: postgres:18.7-alpine@sha256:0115267a...`
- `- /mnt/user/appdata/proxic_arena/v2/postgres:/var/lib/postgresql`
  (**no** `/data` at the end).
- `docker compose pull`: each image `Pulled`.

## 8 — Start PostgreSQL 18 alone

```bash
cd /mnt/user/appdata/proxic_arena/src
docker compose up -d postgres
docker compose ps
```

Run `docker compose ps` again every few seconds until postgres shows
`Up ... (healthy)` — 10 to 30 seconds. Then:

```bash
cd /mnt/user/appdata/proxic_arena/src
docker compose exec -T postgres postgres --version
docker compose logs postgres | tail -n 5
cat /mnt/user/appdata/proxic_arena/v2/postgres/18/docker/PG_VERSION
```

You should see:

- `docker compose ps`: **only** `proxic-arena-postgres-1`, healthy;
  the server is not started.
- `postgres (PostgreSQL) 18.7`.
- the log ending `database system is ready to accept connections`.
- `18`: the new database is in `v2/postgres/18/docker`.

If the Compose plugin has left its two small files, `name` and
`project_name`, at the top of `v2/postgres`, they are fine: PostgreSQL
18 makes its own folder below them (the rehearsal put both there on
purpose).

If the log says `Error: in 18+, these Docker images are configured to
store database data in a format...` (and `docker compose ps` shows
`Restarting`), the 16 files are still at the top of `v2/postgres`:
step 6 did not happen. No data was changed, but before refusing, the
18 image made one **empty** folder, `18/docker`, inside the 16 folder.
Stop it and take that empty folder out again, then do step 6:

```bash
cd /mnt/user/appdata/proxic_arena/src
docker compose down
rmdir /mnt/user/appdata/proxic_arena/v2/postgres/18/docker /mnt/user/appdata/proxic_arena/v2/postgres/18
```

(`rmdir` removes only empty folders: if it says "Directory not empty",
stop and ask.)

This new database is empty: it has your database's name and password
(from `.env`), and no tables yet.

## 9 — Restore the dump into 18

```bash
cd /mnt/user/appdata/proxic_arena/src
docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=0 -q' < /mnt/user/appdata/proxic_arena/backups/pg16-dumpall.sql > /mnt/user/appdata/proxic_arena/backups/pg18-restore.log 2>&1; echo RESTORE-FINISHED
grep -c ERROR /mnt/user/appdata/proxic_arena/backups/pg18-restore.log
grep ERROR /mnt/user/appdata/proxic_arena/backups/pg18-restore.log
```

You should see `RESTORE-FINISHED`, then `2`, then exactly these two
lines (with your own account and database names in the quotes,
`proxic` on most servers):

```text
ERROR:  role "proxic" already exists
ERROR:  database "proxic" already exists
```

Both are expected and harmless: PostgreSQL 18 made that account and
that empty database itself at step 8, and the dump asks to make them
again before filling them. **Any other `ERROR` line: stop** and go to
Rollback (nothing of 16 has been touched).

## 10 — Compare, then start everything

**10a — the same fingerprint, from 18.** Paste all of it:

```bash
cd /mnt/user/appdata/proxic_arena/src
docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -v ON_ERROR_STOP=1' > /mnt/user/appdata/proxic_arena/backups/pg18-fingerprint.txt <<'SQL'
SELECT format('%s|%s|%s', c.relname,
  (xpath('/row/n/text()', query_to_xml(format('SELECT count(*) AS n FROM public.%I', c.relname), false, true, '')))[1]::text,
  (xpath('/row/h/text()', query_to_xml(format('SELECT md5(coalesce(string_agg(md5(t::text), '''' ORDER BY md5(t::text) COLLATE "C"), '''')) AS h FROM public.%I t', c.relname), false, true, '')))[1]::text)
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
ORDER BY c.relname COLLATE "C";
SQL
diff /mnt/user/appdata/proxic_arena/backups/pg16-fingerprint.txt /mnt/user/appdata/proxic_arena/backups/pg18-fingerprint.txt && echo IDENTICAL
```

You should see: **`IDENTICAL`** and nothing else — every table, every
row count and every checksum the same as in 16. Any other output (lines
starting `<` or `>`): stop, and go to Rollback.

**10b — start the server.**

```bash
cd /mnt/user/appdata/proxic_arena/src
docker compose up -d
docker compose ps
```

Repeat `docker compose ps` until all are `Up ... (healthy)` (about a
minute; `init-data` shows `Exited (0)`, which is right). Then:

```bash
cd /mnt/user/appdata/proxic_arena/src
docker compose logs arena-server | grep -i 'flyway\|migration'
docker compose exec arena-server wget -qO- http://127.0.0.1:8080/api/health/ready; echo
```

You should see:

- `Schema "public" is up to date. No migration necessary.` and
  `flyway applied=0 target=null` — the database is already up to date,
  nothing applied. (If the release also brings a database change, it
  says `applied=1` or more, once, and that is right too: the release
  notes say so.)
- a line naming the database as `(PostgreSQL 18.7)`.
- `{"status":"ok","checks":{"dataRoot":"ok","database":"ok","forgeWorker":"ok"}}`

## 11 — Check it in the browser

On `https://proxic.barnflix.net`:

1. **Sign in** with your usual account and password (unchanged). You
   will have been signed out: the server was stopped.
2. **Deck Depot**: your decks are all there, with their pictures.
3. **Admin page**: the title row says **Healthy**, with a green dot
   (specs 0139 and 0145). (The **Accounts** section lists everyone.)
4. **Start a game** with a second account (another browser, or a
   friend): it deals, the board shows pictures, play a turn, then
   concede. The finished game counts in the **Hall of Champions**.

Done. Tell the players the site is back.

**Keep** `v2/postgres-16` and the `backups` folder for at least a
month of normal play. Deleting them later is your decision; until
then they are the way back. *(2026-12-06: the owner decided, by
prompt, to delete `v2/postgres-16` and the 16 backups early, and was
given the steps; that they are deleted is not yet confirmed. Once they
are, the Rollback below can no longer be done.)* *(2026-12-07: the owner
deleted `v2/postgres-16` and the whole `backups` folder on the live
server and checked that the Lobby and the Hall of Champions still load.
The Rollback below can no longer be done there.)*

---

## Rollback — back to PostgreSQL 16

For when a step above says "stop", or something is wrong afterwards.
It puts back the 16 folder exactly as it was at step 6, and the
compose files of the commit you wrote down at step 1. About 2 minutes.

**What you lose:** anything done on the site *after* step 10b (games
played, decks added, sign-ins on 18; in the rehearsal, the game played
on 18 and its sign-ins). Before 10b, nothing. Everyone signs in again.

```bash
cd /mnt/user/appdata/proxic_arena/src
docker compose down
cd /mnt/user/appdata/proxic_arena/v2
mv postgres postgres-18-rolled-back
mv postgres-16 postgres
cat postgres/PG_VERSION
cd /mnt/user/appdata/proxic_arena/src
git checkout COMMIT-FROM-STEP-1
grep -n 'image: postgres' docker-compose.yml
grep -n 'v2/postgres:' docker-compose.unraid.yml
docker compose up -d
docker compose ps
```

Type the commit you wrote down at step 1 in place of
`COMMIT-FROM-STEP-1` (e.g. `git checkout 2bc99aa0`).

Rehearsed: about 20 seconds from `down` to both containers healthy,
and the 16 database then matched its step-4 fingerprint exactly.

You should see: `16`; git saying `HEAD is now at 2bc99aa0 ...` (and a
note about a "detached HEAD", which is expected); `image:
postgres:16.16-alpine@sha256:f2f98726...` (or the 16.x that commit
names: `16.4-alpine` on the live server); the mapping ending
`:/var/lib/postgresql/data`; then, after a minute, both containers
`Up ... (healthy)`. Sign in and check Deck Depot as in step 11.

The server's own image stays `latest`: the PostgreSQL 18 release
changes only the database and the compose files, and the server
works with either PostgreSQL. (If the release that brought 18 also
changed the database, roll the server back too, as in `UPDATING.md`
"Rolling back", and say so first.)

**Afterwards**, to try again another day: `git checkout main` in `src`
returns to the newest compose files, and the upgrade starts again from
step 1 (move `postgres-18-rolled-back` out of the way first, e.g. rename
it with the date; it is not needed).

---

## Why it is done this way

- **Dump and restore, not `pg_upgrade`.** `pg_upgrade` needs the 16
  and 18 programs side by side in one container, which the official
  images do not offer, and PostgreSQL 18 turns data checksums on for a
  new database by default while the 16 one has none, which `pg_upgrade`
  refuses. A dump is plain SQL that 18 reads, and leaves the 16 folder
  untouched.
- **The same `v2/postgres` folder, mounted one level up.** From 18 on,
  the official image keeps the database in a folder named for its
  version (`/var/lib/postgresql/18/docker`) under one mount at
  `/var/lib/postgresql`. The next major version (19) will put its
  folder beside `18/docker` in the same place, so that upgrade can see
  both. And if the new compose files ever meet the 16 files without
  this runbook, PostgreSQL 18 refuses to start (step 8) rather than
  quietly starting an empty database: the site is down, nothing is
  lost.
- **Passwords.** The dump carries the database account's password as
  PostgreSQL 16 stored it (SCRAM, which 18 uses too; the older MD5
  kind, which 18 warns about, was never used here). `.env` is not
  changed.
