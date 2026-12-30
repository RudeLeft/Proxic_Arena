# Troubleshooting — deck import

Each entry names what the sender or operator sees,
what it means, and what to do. Commands and paths are for a server set up by
hand; for one installed from `README.md`, see the top of `FOUNDATION.md` beside
this file.

**The import never asks anyone to read container logs for an ordinary
package mistake.** Every rejection below comes with its reason. No page
sends a package: only Arena's own
tests use the route (`POST /api/decks/import`). What stops a deck on
the Deck Builder page is said there, under the deck. The quoted messages
are the server's own words, and still speak of the retired Windows Deck
Builder: where one says to send or export the deck again, rebuild the
test's package.

The contract is `docs/architecture/DECK_PACKAGE_FORMAT.md`; the
mechanism is `docs/architecture/DECK_IMPORT_PIPELINE.md`.

---

## `OLD_PICTURE_FORMAT` — "This deck's pictures are in an older format that Proxic Arena no longer takes. Update Proxic Deck Builder to 1.4.9 or later, then send the deck again."

Arena takes WebP card pictures and
art crops only (owner's choice). Any one PNG or JPEG card picture or art
crop in the package (`real_cards/*.png|.jpg|.jpeg`,
`art_crops/*.png|.jpg|.jpeg`), or named in its `pictures.json`, refuses
the **whole** deck, with this one sentence and no list (every picture
would say the same). It is read off the names before anything else is
checked or unpacked (`OldPictures`, called first by `PackageInspector`),
so such a package always gets this and never `UNEXPECTED_ENTRY`.

## `NOT_A_ZIP` — "That file isn't a deck file Arena can open. Export the deck again from the Deck Builder."

The upload is not a readable ZIP. A `.zip` extension is not
evidence.

Usually the wrong file; a renamed decklist is not a package. A
password-protected ZIP gets this too.

## `NO_FILE` — "No deck file arrived. Try sending it again."

The send arrived with no file in it, or with an empty one
(`DeckUpload.kt` `handleImport`).

Usually a send cut off before the package was attached, or a package
file that is 0 bytes on disk.

`NOT_A_FILE`, with the same words, is the package check's own guard
(`PackageInspector.kt` `inspect`: the saved upload is not a file).
`handleImport` refuses a missing upload as `NO_FILE` first, so a send
reaches it only if the saved upload vanished in between; do the same:
send again.

## `EMPTY_ARCHIVE` — "This deck file is empty. Export the deck again."

A readable ZIP with nothing inside it (`PackageInspector.kt` `examine`).
Something made or emptied the archive.

## `NO_DECK_LIST` — "This deck file has no deck list in it."

The archive has no `.txt` at its root.

Likely an archive made by hand, or one where the decklist was put in
a folder. The decklist must be at the top level.

## `MULTIPLE_DECK_LISTS` — "This deck file has 2 deck lists in it. It should have one."

Two or more `.txt` files at the root. Arena will not guess which one
is the deck — importing the wrong one silently would hand you a deck
you did not build.

## `INVALID_DECK_LIST` — a line could not be read

The message names the line number and what was wrong.

```text
Line 7: This line should be a number of copies and then a card name, for example "4 Lightning Bolt".
```

The other reasons (`DeckList.kt`): "The number of copies is missing or
is not a number.", "A card needs at least one copy.", "2,000
copies is too many; a line can have at most 1,000." (the line's own
number), "This line has no card name.", and, with no line
number, "The deck list has no cards in it."

Nearly always a hand-edited decklist. The grammar is in the format
document (`docs/architecture/DECK_PACKAGE_FORMAT.md`).

## `DECK_NOT_LEGAL` — "The deck is not legal in Open Format."

Problems come in two passes, each listed whole. First what needs no Forge:
too few cards, too many copies (`OpenFormat.kt`, `certainViolations`). Only
when there are none, and Forge has read the cards, the rest: too many cards,
the sideboard, the Contraption and Attraction decks (`validate`):

```text
Open Format requires at least 60 cards. This deck has 54.
Open Format allows at most 4 copies of "Fiery Temper". This deck has 5.
```

Open Format is 60–100 cards, at most 4 of any card, basic lands
unlimited, and a sideboard of up to 15 only when a card in the deck uses
it (`docs/game/OPEN_FORMAT.md`). Contraptions and Attractions are the one
exception: they go in their own small deck (at least 15 Contraptions
or 10 Attractions, one copy of each) and do not count toward the
60–100.

**"Any number" cards are not exempt.** Relentless Rats, Dragon's
Approach and Persistent Petitioners are limited to 4 like everything
else (owner's choice). Magic's own rules disagree; Open Format is
Arena's format.

Arena never trims a deck to fit.

## `CARDS_NOT_RESOLVED` — Forge does not recognise a card

The message names each card and why ("Line 12, Foo: ..."). Each answer
has fixed words (`CardResolution.wordsFor`); the worker's own text is
never passed on.

| Detail | Meaning |
| --- | --- |
| `Arena doesn't know this card yet.` | the name is wrong, or the card is newer than the pinned Forge |
| `This card works differently in each printing, and Arena doesn't have this one.` | a card whose printing changes what it does, in a printing Forge does not have; see below. Any other card in another printing is accepted |

With the card checker down (no worker jar, or it did not answer) the
refusal is one sentence and no list: "The cards could not be checked
just now. Try sending the deck again in a minute." The server log says
which (`card checker unavailable: ...`).

**One unresolvable card refuses the whole import.** Arena does not
import a partial deck and does not substitute another card: a deck
you cannot actually play is worse than a clear refusal.

If the card is real and current, the pinned Forge commit may predate
it. Updating Forge is not a routine bump — see `docs/development/DEVELOPER_SETUP.md`'s Forge
update warning.

### Printing mismatches

Forge's lookup does **not** fail for a wrong set or collector
number; it quietly returns another printing of the same name.
Arena **accepts** that (owner's choice): the deck keeps
your printing and picture, and Forge plays the printing it has. The
one refusal is a card whose printing changes what it does
(Attractions, Everythingamajig, Garbage Elemental, Sly Spy and the
like): that one must be a printing Forge has.

Set-code differences between Scryfall and Forge are
handled automatically — `CON` and `CFX` are both Conflux — so a
mismatch here means a genuinely different printing.

## `INVALID_ARTWORK` — an image is not a usable picture

| Code | Meaning |
| --- | --- |
| `NOT_A_PICTURE` | the file is not a WebP by its first bytes, whatever it is called (a PNG or a JPEG renamed `.webp` lands here) |
| `UNDECODABLE_IMAGE` | a picture's header, but the data is corrupt -- or the server has no `dwebp` (below) |
| `UNREASONABLE_DIMENSIONS` | smaller than 50 px or larger than 4000 px, or its header gives no size that can be read |
| `IMAGE_TOO_LARGE` | a picture over 16 MB once unpacked, though the archive declared less |

The sender sees each problem as a sentence naming the
card, never the code or the file inside the deck file: "The picture for
Foo is not a WebP file.", "... could not be opened.", "... is too
big (9000 by 9000 pixels).", "... is too small (10 by 10 pixels).", "...
has no size we can read.", "This deck's pictures are too big (more than
200 MB)." The codes above are in the server's log
("picture real_cards/... refused: NOT_A_PICTURE"), not the problem lines.

A file the archive itself declares as over 16 MB is refused before any
picture is read, as `ENTRY_TOO_LARGE` (below) rather than under
`INVALID_ARTWORK`.


### Every picture "could not be opened": the server has no `dwebp`

Every picture is a WebP, read by libwebp's `dwebp` (a
child process per picture; Java cannot read WebP). A server without it
can read **no** picture: every deck sent with pictures is refused, each
picture "... could not be opened." (`UNDECODABLE_IMAGE`). The server says
so once, at start, as an error:

```bash
docker logs proxic-arena-arena-server-1 2>&1 | grep "picture decoder"
# the picture decoder (dwebp) is missing: no card picture can be read, ...
```

The released image carries it (Alpine's `libwebp-tools`, pinned in the
`Dockerfile`; `docs/operations/SOFTWARE_INDEX.md`), so this means a
custom build or a stripped image: put `libwebp-tools` back (or `webp` on
Debian/Ubuntu), or run the released image. Without `cwebp` (the same
package) decks are still taken, but every picture is served at its full
size at the table too ("the picture encoder (cwebp) is missing" in the
log).

## Missing artwork is NOT an error

A package with fewer images than cards is **valid**. The
import succeeds and says how many cards arrived without art; those
cards render a fallback.

## `ARCHIVE_TOO_LARGE` / `TOO_MANY_ENTRIES` / `TOO_MANY_IMAGES`

Above the limits in `PackageLimits.kt`: 150 MB, 600 entries, 500
images. A 100-card deck of entirely
distinct cards is well inside them, so a package past these is not a
normal export.

## `ENTRY_TOO_LARGE` — "One of the files inside this deck file is too big (... MB; the most is 16 MB)."

One file inside the archive is over 16 MB (`PackageLimits.kt`
`MAX_ENTRY_BYTES`; `PackageInspector.kt` `entryRejection`). A card
picture is far smaller, so something put a very large file in the package.

## `UNCOMPRESSED_TOO_LARGE` — "This deck file is too big once unpacked (more than 200 MB)."

The files inside, added up, come to more than 200 MB (`PackageLimits.kt`
`MAX_UNCOMPRESSED_BYTES`). A real export unpacks to about its own size,
and a package is at most 150 MB, so this is not a normal export.

## `DECK_TEXT_TOO_LARGE` — "The deck list is too long to import. Remove some lines and send it again."

The decklist `.txt` is over 1 MB (`PackageLimits.kt`
`MAX_DECK_TEXT_BYTES`; checked in `DeckImporter.kt`). A real 100-card
decklist is a few kilobytes, so something replaced or padded it.

## `COMPRESSION_RATIO` — "This deck file unpacks to far more than its size, so Arena won't open it. Export the deck again."

A real export expands at a ratio of about **1.0001**, because its
pictures are already compressed. A ratio above 10 is not a well-packed deck.

## `UNSAFE_PATH` / `DUPLICATE_PATH` / `UNEXPECTED_ENTRY`

The archive contains a path that escapes its directory, two files
that resolve to the same name, or a member that is not one of: the
decklist, a WebP in `real_cards/` or `art_crops/`, or
`pictures.json`. A PNG or a JPEG in either picture folder is
not this: it is `OLD_PICTURE_FORMAT` (above), checked first.

Something rebuilt the archive by hand.
`UNSAFE_PATH` says "This deck file can't be opened safely. Export the
deck again from the Deck Builder."; the other two name the file.

## `UNSUPPORTED_COMPRESSION` — "This deck file can't be opened safely. Export the deck again from the Deck Builder."

A guard only (`PackageInspector.kt` `entryRejection`): Java already
refuses an archive packed some way other than stored or deflated, and a
password-protected one, when it opens it, so the answer is `NOT_A_ZIP`.

## `PICTURE_NOT_HELD` — "Some pictures were not sent and are not in any of your decks."

The package's `pictures.json` named a picture by its hash instead of
sending it, but none of the sender's own decks uses that picture. Send the package again with the picture in it.
It is also the answer when `pictures.json` can't be read, or when named and
sent pictures together are over 500; the problem line says which.

## `DUPLICATE_PACKAGE` — "You already have this deck: "...""

You imported the byte-for-byte identical package before (the check is
per account: another player may import the same file). The message names your existing deck; use that one, or
delete it first.

A deck with any change — one card, one different printing — has a
different checksum and imports normally.

## `DECK_NAME_TAKEN` — "You already have a deck called "...". Choose another name."

You already have a deck with that name (a player's
deck names are unique to that player; capitals and surrounding spaces
do not count, so "Burn" and " burn" clash). Sent for a deck whose name
you already use, and for a rename on the Decks page to such a name
(`DeckUpload.kt` `importAndRespond`, `DeckRenameRoutes.kt`). Another
player's deck of the same name does not count.

Choose another name, or rename or delete your existing deck first.

## `INVALID_DECK_NAME` — "A deck name can be up to 80 characters, on one line."

A name you typed (a new name for a send, or a rename) is empty, longer
than 80 characters, or has a line break or other control character in
it (`DeckNames.kt` `typed`). A name taken from the package itself is
never refused: it is shortened instead.

Type a shorter name on one line.

## `IMPORT_DISABLED` — "Deck import is disabled on this server."

As it should be on the live server: no page sends a deck file, so the
route is off unless `DECK_IMPORT_ENABLED=true`. Only Arena's own tests use
it, and `docker-compose.ci.yml` and `docker-compose.local.yml` switch it on
for them. Reading, renaming, deleting, sharing and icons all work without it.

## `IMPORT_FAILED` — "The deck could not be added. Try sending it again."

Not a package mistake: the server failed while importing
(`DeckImporter.kt`). The player sees the same words for both causes;
the log tells them apart: an unexpected error anywhere in the import is
logged as `import <id> failed unexpectedly` with its stack trace, and
the database refusing the deck's rows as `persisting deck <id> failed`. Nothing is
kept from a failed import: the staging folder is cleaned up and the
deck's rows are rolled back.

Send once more. If it fails again, this is the one case for the
logs: `docker compose logs arena-server` and look for those lines;
a database failure there usually means the database is unwell (see
`FOUNDATION.md`).

---

## Operator failures

### The import returns 500, or the page says the server could not be reached

Check readiness first:

```bash
docker compose exec arena-server wget -qO- http://127.0.0.1:8080/api/health/ready
```

It prints the JSON only when every check passes (`unconfigured` does
not count as failing); a `503` means one failed. Server and Checks in Admin shows the database and the Forge
worker; it has no data-folder indicator, so a 503 with both "Ready"
there is `dataRoot` (below; `FOUNDATION.md`).

| Check | Meaning |
| --- | --- |
| `database` not `ok` | see `FOUNDATION.md` |
| `forgeWorker` not `ok` | resolution will fail for every deck |

### `forgeWorker: resources-missing`

Forge's data files are not where the worker expects. In the Docker
image they are baked in at `/app/forge/res`; outside it,
`PROXIC_FORGE_RES` must point at a Forge `res` directory. Readiness
shows only the word; run the worker by hand (`FOUNDATION.md`) to see
which subdirectory is missing.

### Imports fail only for large packages

Almost certainly the route body limit rather than the package.
`/api/decks/import` accepts 150 MB;
a bug report or idea (`/api/reports`, with its screen picture of up to
10 MB and the page's log) 32 MiB;
every other endpoint accepts 1 MB. A reverse proxy in front may impose its own smaller limit —
Cloudflare's free tier caps uploads at 100 MB, which is **below**
Arena's own limit, so a 120 MB package fails at the edge with no
Arena error at all.

### `dataRoot` is not `ok`, or art disappears after a restart

`/data` must be a real volume. In the Unraid deployment it is
`/mnt/user/appdata/proxic_arena/v2/data`. If the bind mount is
missing, imports succeed into the container's own filesystem and
vanish when it is recreated.

```bash
docker compose exec arena-server sh -c 'touch /data/probe && rm /data/probe && echo writable'
```

### Storage permission failure

The server runs as `uid=100(proxic)` with a **read-only root
filesystem**. It can write only `/data` and `/tmp`. A permission
error naming any other path means something is trying to write where
it should not.

### Disk filling up

Art is de-duplicated by content hash, so decks sharing cards cost
nothing extra. The picture copy takes about 42 GB there;
that is normal. What does accumulate:

```bash
du -sh /mnt/user/appdata/proxic_arena/v2/data/art/*
du -sh /mnt/user/appdata/proxic_arena/v2/data/temp
```

`temp` holds work in hand: card list downloads, pictures being copied,
and what Print Proxies fetched and made, deleted a day later. Anything
there for more than a few days is worth reporting.

Deleting a deck does **not** delete its art at once, because another
deck may share it. A weekly sweep (`PictureCleanup`) removes
pictures neither a deck nor the picture copy has held for 30 days, never
one a game now running may show.

`art/retired/` holds old PNG and JPEG files that WebP copies replaced. It is
not a leak: the weekly sweep deletes each file 30 days after it was retired.

**A server from before 1.89.0** still holds PNG and JPEG pictures, which are
not served: each shows as a missing picture. The one-time job that turned
them into WebP is gone from today's server. Run release 1.89.0 on it once
first, then update.

### A deck imported before a Forge change now behaves differently

`deck_entry` stores what Forge said at import time, including the
resolved set and collector number. Compare that against what Forge
says now before assuming the import was wrong.
