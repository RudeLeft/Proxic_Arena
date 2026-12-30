# Backing up and restoring the server (Unraid)

What to keep, how to copy it, and how to put it back on the **same** PostgreSQL version. A new major version of
PostgreSQL is a different job: `POSTGRES_18_UPGRADE.md`.

**This is for a server set up by hand** (`UNRAID_INSTALL.md`). One installed from `README.md` has no `src`, `v2` or `.env`,
so the commands below do not work there as written. What to keep there: on Unraid, `data`, `postgres` and `secrets` in
`/mnt/user/appdata/proxic_arena`; elsewhere, the Docker volumes whose names end in `app-data`, `postgres-data`,
`arena-secrets` and `postgres-secrets`.

- **To copy them:** stop Arena first (Compose Down on Unraid), since a copy of the database made while it runs may not be
  whole. Copy them all together: the database opens only with the password in `secrets`.
- **To put them back on an empty Unraid server:** copy the three folders to the same place, keeping their owners (`cp -a`),
  before the first Compose Up in `README.md`. The setup log then says "Proxic Arena is already set up." and you sign in as
  before. This has not been rehearsed.
- **Docker volumes (Windows, Linux, Portainer):** there are no written steps yet for putting them back.

The database steps below were rehearsed with test servers' databases, restored into a new, empty PostgreSQL 18.7: on
2026-12-28 (a 244 MB dump of 42 tables, every table identical) and on 2026-12-29 as they stand now (every table's row
count the same). They have not been run on the live server.

## What to keep

| What | Where | Why |
|---|---|---|
| The database | PostgreSQL's own dump, below | Accounts, decks, results, the Hall, chat, Admin's record |
| The files | `/mnt/user/appdata/proxic_arena/v2/data` | Pictures of the decks, avatars, reports. The card pictures are most of its size (about 42 GB) |
| The settings | `/mnt/user/appdata/proxic_arena/src/.env` | The server's secrets. Keep the copy as private as the file |

The Appdata Backup plugin copies all three when it backs up `proxic_arena`. A copy of the database's folder is only
whole if the database was stopped while it was copied, so a dump beside it is the safer copy.

## Make a backup

Nothing stops for this. In the Unraid terminal:

```bash
mkdir -p /mnt/user/appdata/proxic_arena/backups
cd /mnt/user/appdata/proxic_arena/src
f=/mnt/user/appdata/proxic_arena/backups/proxic-$(date +%F-%H%M).sql
docker compose exec -T postgres sh -c 'pg_dump --no-privileges -U "$POSTGRES_USER" -d "$POSTGRES_DB"' > "$f" && echo DUMP-OK
ls -lh "$f"
tail -n 6 "$f"
```

You should see `DUMP-OK`, a size that is not zero, and `-- PostgreSQL database dump complete` among the last lines. A
dump cut short never has that line. `--no-privileges` leaves out the rights of the server's own limited account, which
is not in the file; the server gives them again at every start. Copy the file off the server too: a backup on the same disk is lost with it.

## Restore it

The site is down while this runs. What happened after the backup was made is lost. Nothing here deletes the database
you have: it is moved aside, and is the way back.

**On an empty machine**, first do Steps 0 and 1 of `UNRAID_INSTALL.md`, copy your saved `.env` into `src`, and run its Step 2
(it keeps the secrets already in the file). Run `mkdir -p /mnt/user/appdata/proxic_arena/v2/postgres`, copy the saved `data`
folder to `v2/data`, and go on from step 3 below. Then add the stack with Step 3 of `UNRAID_INSTALL.md`.

1. **Stop everything.** Never add `-v`.

   ```bash
   cd /mnt/user/appdata/proxic_arena/src
   docker compose down
   ```

2. **Move the database aside** and make an empty folder for the new one:

   ```bash
   cd /mnt/user/appdata/proxic_arena/v2
   mv postgres postgres-before-restore
   mkdir postgres
   ```

3. **Start the database alone.** Repeat the second command until it says `(healthy)`:

   ```bash
   cd /mnt/user/appdata/proxic_arena/src
   docker compose up -d postgres
   docker compose ps
   ```

4. **Read the backup in.** Put its file name in the first line:

   ```bash
   f=/mnt/user/appdata/proxic_arena/backups/<the backup>.sql
   docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v ON_ERROR_STOP=1 -q' < "$f" && echo RESTORE-OK
   ```

   You should see `RESTORE-OK` and no `ERROR` line. With an `ERROR`, stop and go back (below).

   **A backup made without `--no-privileges` since 1.150.0** stops with `role "rows_of_..." does not exist`. Start
   again from step 1 (stop everything, and in step 2 move the half-filled folder aside under another name;
   `postgres-before-restore` stays as it is), and after step 3 make that account first, with the name from the message:

   ```bash
   docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "CREATE ROLE rows_of_<the rest of the name>"'
   ```

5. **The files, only if they are lost or damaged too.** Move `v2/data` aside the same way and copy the saved folder in
   its place. The server sets the folder's owner itself when it starts.

6. **Start everything** and check it as in `UPDATING.md`, "Confirming an update landed":

   ```bash
   docker compose up -d
   docker compose ps
   ```

   Sign in, and look at a deck and the Hall. A backup made by an older release is brought up to date by itself at the
   start (`flyway applied=N` in the log).

**To go back** to the database you had: `docker compose down`, rename the new `postgres` folder to something else,
rename `postgres-before-restore` to `postgres`, and `docker compose up -d`.

Delete `postgres-before-restore` only when the restored site has been right for a while.
