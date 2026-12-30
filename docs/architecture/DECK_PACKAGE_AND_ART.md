# Deck pictures and card art

Where a card's picture comes from, how it is kept, and why. The package a deck may arrive in is `DECK_PACKAGE_FORMAT.md`; the steps of an import
are `DECK_IMPORT_PIPELINE.md`.

---

## 1. Where pictures come from

**Arena's server keeps its own copy of every printing's picture** (owner's choice), fetched from Scryfall once per printing by one background job
that follows Scryfall's rules (AGENTS CARD-002, CARD-003), and topped up when new cards arrive (`server/.../cards/PictureCopy.kt`).

- A player's browser loads pictures only from Arena (`img-src 'self'`).
- Nothing a game does waits on Scryfall. A game uses the deck's own pictures.
- A deck built on the Deck Builder page wears pictures from that copy; a deck that arrived in a package wears the pictures it brought.

Covered by `PictureCopyTest` and `PictureMakerTest`.

## 2. How a picture finds its card

- **By name.** Card pictures are keyed by the card's front face name as printed, compared ignoring capitals. **Accents and spaces are never
  touched**: stripping them would make Éowyn's picture unfindable. The server must keep them as sent.
- **By printing.** A deck may also bring a picture of one printing, so four different Mountains each show their own.
- **A printing Forge does not have is kept.** When Forge knows the card but not the printing a line asks for, the line keeps its printing and picture
  (`set_code`, `collector_number`, `art_sha256`) and records the printing Forge will play (`resolved_set`, `resolved_number`, `resolution_status =
  PRINTING_MISMATCH`). The room's check and the match both send Forge's. The exception is a card whose printing changes what it does (Forge's
  functional variants: Attractions, Everythingamajig, Garbage Elemental, Sly Spy): that one must be a printing Forge has. The deck rules say so
  (`printingMatters` on those cards).
- **A card with no picture** shows a text frame. It never breaks the board.

## 3. Sizes, and what is kept

Every stored picture is a WebP. A card's picture is 745 x 1040 as a rule and has two sizes, and no others; an art crop is kept once, in its own size:

| | What it is |
| --- | --- |
| the original | the WebP as it came in a package, or as the picture copy made it from Scryfall's PNG at quality 90; it is the close-up (`ArtStore.fileFor`) |
| the table copy | 384 px wide, or the picture's own width when narrower, WebP at quality 80 (`PictureCopies`) (owner's choice) |

**Why a table copy.** A card is drawn at 97.5 x 136.5 px at 1920x1080, and at 130 x 182 at 2560x1440. The original has 58 times more pixels than the
first, and 15 times more than a high-DPI screen needs. The cost avoided is decoding, not disk: a 65-card board of originals would decode about 50 MP to
draw 0.9 MP. 384 px covers twice the size at 1440p with headroom. Measure before and after any change here: this cost has been guessed wrong before.

Pictures take room in a package: a 100-card deck of all-distinct cards with art crops was about 30 MB as JPEGs. Cloudflare stops an upload at 100 MB.

## 4. Storage and de-duplication

Art is stored **once, by content hash**, and decks point at it (`ArtStore`). Per-deck storage would keep every Lightning Bolt again for every deck.
"<Card Name> [SET]" would not do as the key: it is not unique across printings.

**A picture's address is the hash of its bytes as first sent.** Some pictures were first sent as PNG or JPEG and later made WebP on the server; the file
under `<sha>` then no longer hashes to `<sha>`, and that is accepted. Nothing re-hashes a stored file, and a picture sent again is found by that hash
(`ArtStore.store`, `ArtStore.originalPath`).

Shared storage is an implementation detail and gives no knowledge of a game. A picture's one address, `/api/pictures/{sha}`, is for any signed-in player,
and a hidden card's address is never sent (`MATCH_ASSET_AUTHORIZATION.md`). Any printing's picture can also be loaded by its printing id, which says
nothing about a game.

---

## The card list and the picture copy

- The card list lives in two slots: a new list is loaded into the spare one and readers switch only when it is whole. A file with fewer than 100,000
  printings is refused. If the supertypes cannot be read from the Comprehensive Rules, the last list's are kept and the Admin page says so.
- The gap between two downloads of the card file is 23 hours, not 24, so the 04:00 check can download every day. A download that breaks off counts, so it
  is not tried again until that gap is over (owner's choice).
- `server/src/main/resources/cards/scryfall-known.json` is the one list of Scryfall's words, read by the server and by the weekly check
  (`scripts/upkeep/scryfall-weekly.py`). The check keeps one GitHub issue; adding the new words to that file closes it on the next run.
- The picture copy's Stop is kept in the database, so it lasts through a restart until Resume. Below its free-space floor the copy stops itself and also
  waits for Resume. A printing that fails is tried again an hour later; ten failures in a row pause the run for ten minutes (owner's choice).
- A picture somebody opens before the copy has reached it is fetched and kept at once, also while the copy is stopped. A printing whose picture Scryfall
  marks "missing" or "placeholder" counts as having none (owner's choice).
