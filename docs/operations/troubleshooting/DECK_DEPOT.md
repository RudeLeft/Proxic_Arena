# Troubleshooting — Deck Depot

PHASE_04 §4.170. Each entry names what you see, what it means, and
what to do.

How it works is `docs/architecture/DECK_DEPOT.md`; the exact rules
are `DECK_AUTHORIZATION.md`. Problems with the package itself —
rejected ZIPs, missing cards, bad artwork — are
`docs/operations/troubleshooting/DECK_IMPORT.md`, which Phase 4 did not change.

---

## The Decks page sends you to sign in

Decks arrive from a linked Proxic Deck Builder (spec 0022; the upload
box is gone), which uses its device token. Every Deck Depot page route
needs a session. If you are
on `http://<unraid-ip>:8765`, signing in cannot work at all — a
browser will not keep a `Secure` cookie over plain HTTP. Use
`https://proxic.barnflix.net`.

That is owner decision D2 and it catches everybody once;
`docs/operations/troubleshooting/AUTHENTICATION.md` leads with it.

## The upload is refused

Phase 4 added two refusals to the Phase 2 list:

| What you see | What it means |
| --- | --- |
| `401` or a redirect to login | No session. See above. |
| `403` | The CSRF token was missing — the page must send `X-CSRF-Token`. A call made outside the app will see this. |
| `DUPLICATE_PACKAGE` | **You** have already imported this exact package. It names the deck, because it is yours. |

Everything else — `NOT_A_ZIP`, `NO_DECK_LIST`, `CARDS_NOT_RESOLVED`
and the rest — is documented in `DECK_IMPORT.md`.

*(2026-12-21, a documentation check: since spec 0022 decks are sent by the
Deck Builder to `POST /api/deck-builder/decks` with its device token, and
these refusals show there, not on the Decks page. That route reads no
cookie, so it has no CSRF check: the `403` above belongs to the browser's
`POST /api/decks/import`, which no page uses any more
(`DeckBuilderRoutes.kt`, `DeckRoutes.kt`).)*

### "You already have this deck" — but you have never seen it

Since **PHASE 4 AMENDMENT 4** this cannot happen for someone else's
deck. Uniqueness is per owner, so another account importing the same
file gets their own copy and is told nothing about yours.

If you see this, the deck is in *your* library. Look under **My
Decks** for the name it gives.

> Before that amendment, a duplicate answer named *any* deck with
> that checksum, including a private deck belonging to somebody else
> — it leaked the name and the id. If an older build is still
> running anywhere, that is why this entry exists.

## A deck you imported is not in the list

In order of likelihood:

1. **You are signed in as somebody else.** The library is per
   account. Your Account page (`/account`) shows your display name and
   the email you sign in with.
2. **It is under the other heading.** A deck someone shared with you
   appears in **Shared with Me**, never in **My Decks** (§4.60; title
   case since spec 0151).
3. **The import did not finish.** A failed import leaves nothing at
   all (§2.18, §4.75) — there is no half-imported deck. The Deck
   Builder would have shown the refusal (spec 0022).
4. **The share was revoked.** Then it is gone from your library,
   which is the feature working.

## The wrong person owns a deck

Ownership is set from the session at import and cannot be changed in
Phase 4 (§4.17) — there is no transfer, and an administrator cannot
reassign one.

To check who owns what, from the host:

```bash
docker compose exec postgres psql -U proxic -d proxic -c \
  "select d.display_name, u.email from imported_deck d join app_user u on u.user_id = d.owner_user_id;"
```

If a deck genuinely belongs to the wrong account, the supported fix
is: the right owner imports the package themselves, and the wrong
one deletes their copy. Since AMENDMENT 4 both can hold it at once,
so nothing is lost in between.

## Sharing says the user does not exist

The server answers `SHARE_USER_NOT_FOUND` with a 404, which reaches the
browser as `NOT_FOUND` "That page doesn't exist." like every 404
(below; "No such endpoint." before spec 0114). The
Share panel's **Share with a player** list
holds every other active account the deck is not yet shared with, by
display name, and sends the account's id (spec 0154), so this means no
player was chosen, or the account was removed after the page loaded.
(An account disabled since then gives `SHARE_USER_DISABLED` instead.)
Reload and choose again.

Confirm the account is there and active from the host:

```bash
docker compose exec arena-server /app/bin/arena-admin list
```

## Sharing says the account is disabled

`SHARE_USER_DISABLED`. §4.28: no **new** share to a disabled
account. Re-enable it first:

```bash
docker compose exec arena-server /app/bin/arena-admin enable pat@example.com
```

An **existing** share is unaffected by disabling — it simply cannot
be used while the account is disabled, and works again when the
account is re-enabled. That is the account's state talking, not the
share's.

## Sharing says "<name> already had this deck."

Not an error. Sharing twice is idempotent (§4.33): the answer is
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
  continues, tell me — revocation is a database delete and takes
  effect on the next request.
- **Images still appear in their browser.** Expected (§4.36).
  Artwork is `Cache-Control: private`, so no shared cache holds it,
  but their own browser may until the entry expires (a picture is kept
  a year: `private, max-age=31536000, immutable`, `PictureRoutes.kt`
  `respondPicture`). Revocation
  governs the server, not pixels already delivered — and no server
  setting prevents a screenshot.

## Artwork is missing, or answers 404

Under the per-deck address (`/api/decks/{deckId}/assets/{assetId}`),
since PHASE 4 AMENDMENT 2, artwork needs **both** deck access and the
asset actually belonging to that deck. A 404 means one of:

- you may not see that deck;
- the asset is not part of it (a URL from a different deck will not
  work, even for your own decks);
- the file is genuinely absent — see "`dataRoot` is not `ok`, or art
  disappears after a restart" in `DECK_IMPORT.md`.

The deck id in that address is load-bearing. Before Phase 4 it was
not, and any asset could be fetched under any deck id.

Since spec 0052 the page uses one address per picture instead,
`/api/pictures/{sha}`, for any signed-in player (owner D1: a player
learns an address only by being shown the card). A 404 there
(the route's `PICTURE_NOT_FOUND`, which reaches the browser as
`NOT_FOUND` like every 404) means the file is not on the server; see
"`dataRoot` is not `ok`, or art disappears after a restart" in `DECK_IMPORT.md`. The per-deck address above
still answers, with both checks.

## A legacy deck has no owner

Not possible since `V004`: `owner_user_id` is `NOT NULL`. If the
migration ever stops with

```text
V004: N deck(s) have no owner and no account named "RudeLeft" exists
```

the database holds decks and not that account. Create it, or delete
the decks, then start the server again. The migration refuses to
guess an owner (§4.14).

## The data directory is missing or unwritable

Card art lives on the host, not in the image:

```text
/mnt/user/appdata/proxic_arena/v2/data
```

The `init-data` container chowns it to uid 100 on every start and
then exits — seeing it **stopped** is correct, and the stack reading
"partial (2/3)" in the Unraid GUI is normal for this reason.

If imports fail with a permission error, check that container's log
first; it runs before the server starts.

## Owner and database disagree

If the page and the database tell different stories, the database is
right — the page holds no authority and asks on every load. Compare
with the query under *The wrong person owns a deck*, and tell me what
the two say.
