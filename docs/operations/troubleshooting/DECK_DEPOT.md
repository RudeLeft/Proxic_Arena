# Troubleshooting — Deck Depot

Each entry names what you see, what it means, and what to do.

The `docker compose` commands here are for a server set up by hand, run in its
`src` folder. For one installed from `README.md`, see the top of `FOUNDATION.md`
beside this file.

How it works is `docs/game/DECK_DEPOT.md`; the exact rules
are `docs/architecture/DECK_AUTHORIZATION.md`. Problems with a package itself
(rejected ZIPs, missing cards, bad artwork) are
`docs/operations/troubleshooting/DECK_IMPORT.md`.

---

## The Decks page sends you to sign in

Every Deck Depot route needs a session. On a server set up by hand,
signing in at `http://<unraid-ip>:8765` is refused: it needs https. Use
`https://proxic.barnflix.net`.

That is the owner's choice and it catches everybody once;
`docs/operations/troubleshooting/AUTHENTICATION.md` leads with it.

## The upload is refused

No page uploads a package: decks come from the Deck Builder page, and
`POST /api/decks/import` is used only by Arena's own tests. A refused
upload there says:

| What you see | What it means |
| --- | --- |
| `401` or a redirect to login | No session. See above. |
| `403` | The CSRF token was missing — the page must send `X-CSRF-Token`. A call made outside the app will see this. |
| `DUPLICATE_PACKAGE` | **You** have already imported this exact package. It names the deck, because it is yours. |

Everything else — `NOT_A_ZIP`, `NO_DECK_LIST`, `CARDS_NOT_RESOLVED`
and the rest — is documented in `DECK_IMPORT.md`.

### "You already have this deck" — but you have never seen it

This cannot be about someone else's
deck. Uniqueness is per owner, so another account importing the same
file gets their own copy and is told nothing about yours.

If you see this, the deck is in *your* library. Look under **My
Decks** for the name it gives.

## A deck you imported is not in the list

In order of likelihood:

1. **You are signed in as somebody else.** The library is per
   account. Your Account page (`/account`) shows your display name and
   the email you sign in with.
2. **It is under the other heading.** A deck someone shared with you
   appears in **Shared with Me**, never in **My Decks**.
3. **It never got there.** A deck is in Deck Depot only once Put in Deck
   Depot has worked; a refused one leaves nothing at all.
   The Deck Builder page says under the deck what stops it.
4. **The share was revoked.** Then it is gone from your library,
   which is the feature working.

## The wrong person owns a deck

Ownership is set from the session when the deck is made and cannot be
changed: there is no transfer, and an administrator cannot reassign one.

To check who owns what, from the host:

```bash
docker compose exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c \
  "select d.display_name, u.email from imported_deck d join app_user u on u.user_id = d.owner_user_id;"'
```

If a deck genuinely belongs to the wrong account, the supported fix is:
the wrong owner shares the deck with the right one, who makes it theirs
with Edit a Copy and Put in Deck Depot; then the wrong one deletes their
copy. Both can hold it at once, so nothing is lost in between.

## Sharing says the user does not exist

The server answers `SHARE_USER_NOT_FOUND` with a 404, which reaches the
browser as `NOT_FOUND` "That page doesn't exist." like every 404. The
Share panel's **Share with a Player** list
holds every other active account the deck is not yet shared with, by
display name, and sends the account's id, so this means no
player was chosen, or the account was removed after the page loaded.
(An account disabled since then gives `SHARE_USER_DISABLED` instead.)
Reload and choose again.

Confirm the account is there and active from the host:

```bash
docker compose exec arena-server /app/bin/arena-admin list
```

## Sharing says the account is disabled

`SHARE_USER_DISABLED`: no **new** share to a disabled account. Re-enable it first:

```bash
docker compose exec arena-server /app/bin/arena-admin enable pat@example.com
```

An **existing** share is unaffected by disabling — it simply cannot
be used while the account is disabled, and works again when the
account is re-enabled. That is the account's state talking, not the
share's.

## Sharing says "<name> already had this deck."

Not an error. Sharing twice changes nothing: the answer is
`200` instead of `201`, and the recipient list is unchanged. Nothing
was duplicated.

## A recipient cannot see a deck you shared

1. **Have them reload.** The library is fetched when the page loads;
   a share created a moment ago appears on the next load.
2. **Check the recipient.** Open the deck and look at *Shared with* —
   it is the server's list, not the page's memory.
3. **Check they are signed in as that account.**

Nothing is cached server-side, so a share that exists in that list is
in force.

## A revoked recipient can still see the cards

Two different things, and only one is a fault:

- **They can still open the deck or its API.** That is a fault.
  Check the share list; if the recipient is gone from it and access
  continues, report it — revocation is a database delete and takes
  effect on the next request.
- **Images still appear in their browser.** Expected.
  Artwork is `Cache-Control: private`, so no shared cache holds it,
  but their own browser may until the entry expires (a picture is kept
  a year: `private, max-age=31536000, immutable`, `PictureRoutes.kt`
  `respondPicture`). Revocation
  governs the server, not pixels already delivered — and no server
  setting prevents a screenshot.

## Artwork is missing, or answers 404

**The page uses one address per picture,** `/api/pictures/{sha}`, for any
signed-in player (owner's choice: a player learns an address only by being
shown the card). A 404 there (the route's `PICTURE_NOT_FOUND`, which reaches
the browser as `NOT_FOUND` like every 404) means the file is not on the
server; see "`dataRoot` is not `ok`" in
`DECK_IMPORT.md`.

**The per-deck address,** `/api/decks/{deckId}/assets/{assetId}`, needs
**both** deck access and the asset actually belonging to that deck. A 404
means one of:

- you may not see that deck;
- the asset is not part of it (a URL from a different deck will not
  work, even for your own decks);
- the file is genuinely absent — see "`dataRoot` is not `ok`, or art
  disappears after a restart" in `DECK_IMPORT.md`.

The deck id in that address counts: an asset cannot be fetched under
another deck's id.

## An old database's deck has no owner

`owner_user_id` is `NOT NULL` (`V004`). If that migration stops with

```text
V004: N deck(s) have no owner and no account named "RudeLeft" exists
```

the database holds decks and not that account. Create it, or delete
the decks, then start the server again. The migration refuses to
guess an owner.

## The data directory is missing or unwritable

Card art lives on the host, not in the image. On a server set up by hand:

```text
/mnt/user/appdata/proxic_arena/v2/data
```

The `init-data` container chowns it to uid 100 on every start and
then exits — seeing it **stopped** is correct, and the stack reading
"partial (2/3)" in the Unraid GUI is normal for this reason.

If imports fail with a permission error, check that container's log
first; it runs before the server starts. A server installed from
`README.md` has a `setup` container that does the same job; its data is in
`/mnt/user/appdata/proxic_arena/data` on Unraid, and in a Docker volume elsewhere.

## Owner and database disagree

If the page and the database tell different stories, the database is
right — the page holds no authority and asks on every load. Compare
with the query under *The wrong person owns a deck*, and report what
the two say.
