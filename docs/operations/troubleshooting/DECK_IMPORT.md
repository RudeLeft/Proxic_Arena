# Troubleshooting — deck import

PHASE_02 §2.125. Each entry names what the player or operator sees,
what it means, and what to do.

**The import never asks anyone to read container logs for an
ordinary package mistake.** Every rejection below is shown with its
reason: since 1.11.0 (spec 0022) in the Deck Builder's Proxic Arena
Export window, which sends decks straight to the Deck Depot. If you
find one that is not, that is a bug in the error view, not in the
package.

The contract is `docs/architecture/DECK_PACKAGE_FORMAT.md`; the
mechanism is `docs/architecture/DECK_IMPORT_PIPELINE.md`.

---

## `OLD_PICTURE_FORMAT` — "This deck's pictures are in an older format that Proxic Arena no longer takes. Update Proxic Deck Builder to 1.4.9 or later, then send the deck again."

Since spec 0165 (owner 2026-12-07) Arena takes WebP card pictures and
art crops only. The deck came from a Deck Builder before 1.4.9: before
1.4.0 it sends PNG pictures, 1.4.0-1.4.7 JPEG pictures, 1.4.8 WebP
pictures with JPEG art crops. Any one PNG or JPEG card picture or art
crop in the package (`real_cards/*.png|.jpg|.jpeg`,
`art_crops/*.png|.jpg|.jpeg`), or named in its `pictures.json`, refuses
the **whole** deck, with this one sentence and no list (every picture
would say the same). It is read off the names before anything else is
checked or unpacked (`OldPictures`, called first by `PackageInspector`),
so an old Deck Builder's player always sees this and never
`UNEXPECTED_ENTRY`.

Fix: update Proxic Deck Builder to 1.4.9 or later and send the deck
again; it reads `/api/deck-rules` (`format.pictures`: `formats` and
`cropFormats` both `["webp"]`) and sends WebP. Nothing on the server
needs doing. Pictures sent as PNG or JPEG in earlier releases are WebP on
the server already (spec 0161) and keep working.

## `NOT_A_ZIP` — "That file isn't a deck file Arena can open. Export the deck again from the Deck Builder."

The upload is not a readable ZIP. A `.zip` extension is not
evidence.

Usually the wrong file. Send the deck again from Proxic Deck Builder
(Arena's Decks page has no upload since spec 0022); a renamed decklist
is not a package.

## `NO_FILE` — "No deck file arrived. Try sending it again."

The send arrived with no file in it, or with an empty one
(`DeckRoutes.kt` `handleImport`, for both the browser's import and the
Deck Builder's send).

Usually a send cut off before the package was attached, or a package
file that is 0 bytes on disk. Send the deck again from Proxic Deck
Builder; if the package file itself is empty, export it again.

`NOT_A_FILE`, with the same words, is the package check's own guard
(`PackageInspector.kt` `inspect`: the saved upload is not a file).
`handleImport` refuses a missing upload as `NO_FILE` first, so a send
reaches it only if the saved upload vanished in between; do the same:
send again.

## `EMPTY_ARCHIVE` — "This deck file is empty. Export the deck again."

A readable ZIP with nothing inside it (`PackageInspector.kt` `examine`).
Deck Builder never exports one; something made or emptied the archive.
Export the deck again and send that.

## `NO_DECK_LIST` — "This deck file has no deck list in it."

The archive has no `.txt` at its root.

Likely an archive made by hand, or one where the decklist was put in
a folder. The decklist must be at the top level.

## `MULTIPLE_DECK_LISTS` — "This deck file has two deck lists in it. It should have one."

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
document §3.1.

## `DECK_NOT_LEGAL` — "The deck is not legal in Open Format."

Every problem is listed at once (`OpenFormat.kt` `validate`):

```text
Open Format requires at least 60 cards. This deck has 54.
Open Format allows at most four copies of "Fiery Temper". This deck has five.
```

Open Format is 60–100 cards, at most 4 of any card, basic lands
unlimited, and a sideboard of up to 15 only when a card in the deck uses
it (OPEN_FORMAT.md §4.2a). Contraptions and Attractions are the one
exception: they go in their own small deck (at least 15 Contraptions
or 10 Attractions, one copy of each) and do not count toward the
60–100.

**"Any number" cards are not exempt.** Relentless Rats, Dragon's
Approach and Persistent Petitioners are limited to 4 like everything
else (owner decision). Magic's own rules disagree; Open Format is
Arena's format.

Arena never trims a deck to fit. Fix it in Deck Builder and export
again.

## `CARDS_NOT_RESOLVED` — Forge does not recognise a card

The message names each card and why ("Line 12, Foo: ..."; spec 0114
gives fixed words for each answer, `CardResolution.wordsFor`, and never
passes the worker's own text on).

| Detail | Meaning |
| --- | --- |
| `Arena doesn't know this card yet.` | the name is wrong, or the card is newer than the pinned Forge |
| `This card works differently in each printing, and Arena doesn't have this one.` | a card whose printing changes what it does, in a printing Forge does not have; see below. Any other card in another printing is accepted (spec 0024) |

With the card checker down (no worker jar, or it did not answer) the
refusal is one sentence and no list: "The cards could not be checked
just now. Try sending the deck again in a minute." The server log says
which (`card checker unavailable: ...`).

**One unresolvable card refuses the whole import.** Arena does not
import a partial deck and does not substitute another card: a deck
you cannot actually play is worse than a clear refusal.

If the card is real and current, the pinned Forge commit may predate
it. Updating Forge is not a routine bump — see the README's Forge
update warning.

### Printing mismatches

Forge's lookup does **not** fail for a wrong set or collector
number; it quietly returns another printing of the same name. Since
spec 0024 (owner 2026-10-27) Arena **accepts** that: the deck keeps
your printing and picture, and Forge plays the printing it has. The
one refusal left is a card whose printing changes what it does
(Attractions, Everythingamajig, Garbage Elemental, Sly Spy and the
like): that one must be a printing Forge has.

Set-code differences between Deck Builder (Scryfall) and Forge are
handled automatically — `CON` and `CFX` are both Conflux — so a
mismatch here means a genuinely different printing.

## `INVALID_ARTWORK` — an image is not a usable picture

| Code | Meaning |
| --- | --- |
| `NOT_A_PICTURE` | the file is not a WebP by its first bytes, whatever it is called (spec 0165; a PNG or a JPEG renamed `.webp` lands here; before spec 0165 PNG and JPEG were taken too) |
| `UNDECODABLE_IMAGE` | a picture's header, but the data is corrupt -- or the server has no `dwebp` (below) |
| `UNREASONABLE_DIMENSIONS` | smaller than 50 px or larger than 4000 px |
| `IMAGE_TOO_LARGE` | a picture whose data turned out larger than the archive declared |

Since spec 0114 the player sees each problem as a sentence naming the
card, never the code or the file inside the deck file: "The picture for
Foo is not a WebP file." (spec 0165; "... is not a PNG, JPEG or WebP file." before), "... could not be opened.", "... is too
big (9000 by 9000 pixels).", "... is too small (10 by 10 pixels).", "...
has no size we can read." The codes above are in the server's log
("picture real_cards/... refused: NOT_A_PICTURE"), not the problem lines.

A file the archive itself declares as over 16 MB is refused before any
picture is read, as `ENTRY_TOO_LARGE` (below) rather than under
`INVALID_ARTWORK`.

Re-export. If it recurs for the same card, the cached art in Deck
Builder is probably damaged.

### Every picture "could not be opened": the server has no `dwebp`

Since spec 0165 every picture is a WebP, read by libwebp's `dwebp` (a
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

A package with fewer images than cards is **valid**. Deck Builder
omits art it could not fetch and still exports, deliberately. The
import succeeds and says how many cards arrived without art; those
cards render a fallback.

## `ARCHIVE_TOO_LARGE` / `TOO_MANY_ENTRIES` / `TOO_MANY_IMAGES`

Above the limits in `PackageLimits.kt`: 150 MB, 600 entries, 500
images (300 and 200 before spec 0051). A 100-card deck of entirely
distinct cards is well inside them, so a package past these is not a
normal export.

## `ENTRY_TOO_LARGE` — "One of the files inside this deck file is too big (... MB; the most is 16 MB)."

One file inside the archive is over 16 MB (`PackageLimits.kt`
`MAX_ENTRY_BYTES`; `PackageInspector.kt` `entryRejection`). A card
picture from Deck Builder is far smaller, so something put a very large
file in the package. Export the deck again; if it recurs for the same
card, the cached picture for it in Deck Builder is probably damaged.

## `UNCOMPRESSED_TOO_LARGE` — "This deck file is too big once unpacked (more than 200 MB)."

The files inside, added up, come to more than 200 MB (`PackageLimits.kt`
`MAX_UNCOMPRESSED_BYTES`). A real export unpacks to about its own size,
and a package is at most 150 MB, so this is not a normal export. Export
the deck again.

## `DECK_TEXT_TOO_LARGE` — "The deck list is too long to import. Remove some lines and send it again."

The decklist `.txt` is over 1 MB (`PackageLimits.kt`
`MAX_DECK_TEXT_BYTES`; checked in `DeckImporter.kt`). A real 100-card
decklist is a few kilobytes, so this is not a decklist.

Not produced by Deck Builder. Something replaced or padded the
decklist; export again.

## `COMPRESSION_RATIO` — "This deck file unpacks to far more than its size, so Arena won't open it. Export the deck again."

A real export expands at a ratio of about **1.0001**, because its
pictures (PNG then, WebP now) are already compressed. A ratio above 10 is not a well-packed deck.

## `UNSAFE_PATH` / `DUPLICATE_PATH` / `UNEXPECTED_ENTRY`

The archive contains a path that escapes its directory, two files
that resolve to the same name, or a member that is not one of: the
decklist, a WebP in `real_cards/` or `art_crops/` (spec 0051), or
`pictures.json` (spec 0022). A PNG or a JPEG in either picture folder is
not this: it is `OLD_PICTURE_FORMAT` (above), checked first.

Not produced by Deck Builder. Something rebuilt the archive.
`UNSAFE_PATH` says "This deck file can't be opened safely. Export the
deck again from the Deck Builder."; the other two name the file.

## `UNSUPPORTED_COMPRESSION` — "This deck file can't be opened safely. Export the deck again from the Deck Builder."

A file inside the archive is packed some way other than stored or
deflated, which includes an encrypted (password-protected) ZIP
(`PackageInspector.kt` `entryRejection`). Deck Builder uses deflate, so
something re-packed the archive: export the deck again and send that,
never a re-zipped or password-protected copy.

## `PICTURE_NOT_HELD` — "Some pictures were not sent and are not in any of your decks."

The package's `pictures.json` named a picture by its hash instead of
sending it, but none of the sender's own decks uses that picture
(spec 0022). The Deck Builder only names pictures Arena told it the
player's decks already hold, so this means a deck was deleted between
that question and the send. Send again: the Deck Builder asks again
and sends the picture in full.

## `DUPLICATE_PACKAGE` — "You already have this deck: "...""

You imported the byte-for-byte identical package before (the check is
per account since PHASE 4 AMENDMENT 4: another player may import the
same file). The message names your existing deck; use that one, or
delete it first.

A deck with any change — one card, one different printing — has a
different checksum and imports normally.

## `DECK_NAME_TAKEN` — "You already have a deck called "...". Choose another name."

You already have a deck with that name (PHASE_07 §7.65: a player's
deck names are unique to that player; capitals and surrounding spaces
do not count, so "Burn" and " burn" clash). Sent for a deck whose name
you already use, and for a rename on the Decks page to such a name
(`DeckRoutes.kt` `importAndRespond`, `DeckRenameRoutes.kt`). Another
player's deck of the same name does not count.

The Deck Builder asks for another name and sends again with it. Or
rename or delete your existing deck first.

## `INVALID_DECK_NAME` — "A deck name can be up to 80 characters, on one line."

A name you typed (a new name for a send, or a rename) is empty, longer
than 80 characters, or has a line break or other control character in
it (`DeckNames.kt` `typed`). A name taken from the package itself is
never refused: it is shortened instead.

Type a shorter name on one line.

## `IMPORT_DISABLED` — "Deck import is disabled on this server."

`DECK_IMPORT_ENABLED=false` on this server. Only importing is off
(the Deck Builder's sends included); reading, renaming, deleting,
sharing and icons still work. The server reads it (default `true`), but no
compose file passes it through, so on the Compose/Unraid stack it is
only off if someone added it to the `arena-server` environment; remove
it there (or set `true`) and Compose Up again.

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
`/api/deck-builder/decks` and `/api/decks/import` accept 150 MB;
a bug report or idea (`/api/reports`, with its screen picture of up to
10 MB and the page's log) 32 MiB;
every other endpoint accepts 1 MB. The Deck Builder leaves out
pictures the player's decks already hold (spec 0022), so only a first
send of a big deck comes near the cap. A reverse proxy in front may impose its own smaller limit —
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
nothing extra. What does accumulate:

```bash
du -sh /mnt/user/appdata/proxic_arena/v2/data/art/*
du -sh /mnt/user/appdata/proxic_arena/v2/data/temp
```

`temp` should be nearly empty — staging is removed after every
import. Anything persistent there is a bug worth reporting.

Deleting a deck does **not** delete its art at once, because another
deck may share it. A weekly sweep (`PictureCleanup`, spec 0052) removes
pictures no deck has held for 30 days, never one a game now running
may show.

**After updating to the release with spec 0161**, `art/retired/` holds
the old PNG and JPEG files the one-time WebP job replaced (about the
size `art/original` was before). It is not a leak: the weekly sweep
deletes each file 30 days after it was retired. The job logged its
start and end ("card pictures to WebP" in the log of that release).
Spec 0165 removed the job and its Admin row ("Card pictures"): every
server had run it (the live one showed "All card pictures are WebP" on
2026-12-07). A server updated straight from a release before 1.89.0 to
one with spec 0165 never ran it: its PNG and JPEG pictures are no longer
served (each shows as a missing picture) until its decks are sent again,
or the release with spec 0161 is run once first.

### A deck imported before a Forge change now behaves differently

`deck_entry` stores what Forge said at import time, including the
resolved set and collector number. Compare that against what Forge
says now before assuming the import was wrong.
