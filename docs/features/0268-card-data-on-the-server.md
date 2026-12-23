# 0268 — Card data on the server (Phase 13, P13-01)

**Status:** **Approved with the locked Phase 13 paper** (owner, 2026-12-23, in chat: "lock it. and start building";
Decision 143). This spec is the paper's Step 1 (`PHASE_13_DECK_BUILDER_LOCKED.md`, "Step 1 — Card data on the server,
and its update") made concrete. **The Admin look** (item 10) was approved on Canvas 73 (owner, 2026-12-23, Decision
144: q1 A, its own "Cards and Pictures" section; q2 C, one line plus Check now; q4 B, a red dot on the Admin menu word;
"make sure the lines dont awkwardly cut to a second line"); this spec builds its card list part, the picture copy part
comes with P13-02. Built on branch `p0268`; not released. One part of Step 1 is held, with its reason and trigger:
**the weekly check of new Scryfall values** waits for the owner's word on a conflict in the paper.

The research is `local/notes/deck-builder-in-arena/card-data.md` and `online-checks.md` (Scryfall's rules, read
2026-12-23). The Windows Deck Builder's card-data code (`Proxic_Deck_Builder/mtgdb/database/`: `bulk_import.py`,
`semantics.py`, `sync.py`, `schema.py`) was read and its rules carried over as knowledge, not code (ISO-002).

## What the owner sees

A new section on the Admin page, **Cards and Pictures** (in the Server group, between Server and Checks and Email
Account), with one panel for now, **Card list**: its state word ("In use", "Checking", "Check failed", "Check failed 3
days running", "No list yet", "Off"), a **Check now** button, and two lines, each on one line at 1920 x 1080:

- In use: "Scryfall's list of Dec 23 · 118,467 printings" / "Checked today 4:00 AM, new list switched in · next check
  tomorrow 4:00 AM".
- Failed (a red notice, Check now in gold): "Today's check failed: the download stopped at 61%. Still using Dec 22's
  list." / "Next check tomorrow 4:00 AM, or press Check now".
- Three days running: "The checks of Dec 21, 22 and 23 all failed (Scryfall didn't answer). Still using Dec 20's list."
- Checking (Check now greyed): "Downloading Scryfall's list of Dec 23: 34%" / "Still using Dec 22's list until the new
  one is checked and switched in. Games carry on as normal."

After three failed days in a row a small red dot sits on the **Admin** menu word (administrators only; never in a
game) and on the section's name; pointing at it says "Card list check failed 3 days running (Dec 21, 22 and 23). Open
Admin to see it."; clicking Admin then opens Cards and Pictures. Both go by themselves once a check goes fine. Dates
and times are the game's own words in the viewer's clock (spec 0232). Everything else is data the Deck Builder's search
will read (P13-04).

**A game example.** On Tuesday at 04:00 Scryfall publishes a new card file. Within a day Arena's server asks Scryfall
for the file's date, sees it is new, downloads it (about 500 MB) into `/data/temp/card-list/`, reads it a card at a
time, and fills the spare copy of its card list with every printing, Scryfall's card-type and subtype lists, and the
supertypes from the current Comprehensive Rules. It checks the new copy (at least 100,000 printings; every printing
with its id, name, set, number and language; every list there) and switches to it in one step. The old copy is then
emptied and the download deleted. If Scryfall is down, or the file arrives cut off, the list Arena had stays exactly as
it was, and the Admin page says why in plain words: "Today's check failed: the download stopped at 61%. Still using
Dec 22's list." The owner can press Check now to try again at once (a file already downloaded that day waits for the
next day, Scryfall's once-a-day rule, and the line says so). A game
running meanwhile never reads the list: whether a card is playable is still the engine's answer.

## Scope

In:

1. **The daily check** (`cards/CardListUpdate.kt`). At 04:00 server time every day (every `PROXIC_CARD_LIST_HOURS`
   counted from 04:00: 24 in production, 0 never), a minute after the server starts, and on Check now: ask Scryfall for `default_cards`' date (`/bulk-data/default_cards`). The same date
   as the live list's: nothing is downloaded (UNCHANGED). A new date, but a file was already downloaded under 24 hours
   ago: wait for tomorrow (NOT_YET). Otherwise download, load and switch (NEW_LIST). Any failure: FAILED, with the
   reason in plain words; the live list is untouched. The job runs on its own thread at the lowest priority.
2. **The download** goes to `<data root>/temp/card-list/` (never `/tmp`, which is memory in the container), only from
   an `https` address (or the stand-in's own), whole (a body shorter than its `Content-Length` is a failure), and is
   deleted whatever happens. Gzip is read as gzip.
3. **Reading** a card at a time (`kotlinx.serialization`'s `decodeToSequence`), never the whole file in memory. A
   broken or cut-off file, or a printing without its id, name, set, collector number or language, fails the whole
   load.
4. **The catalogs**: Scryfall's eleven (card types; artifact, battle, creature, enchantment, land, planeswalker and
   spell types; keyword abilities, keyword actions, ability words), all required: one missing fails the load. **The
   supertypes** from the Comprehensive Rules: Wizards' rules page names one TXT link, and rule "Supertypes" a lists
   them (`cards/ComprehensiveRules.kt`, the Windows app's DBS-014 rules: no supertype is written in the code, any
   doubt is a failure). Wizards' site changing must not stop a card update, so when the rules cannot be read the new
   list keeps the last list's supertypes and says so.
5. **The worked-out search fields**, once per printing at load, exactly as the Windows Deck Builder works them out
   (`cards/CardRow.kt`): the name with case, accents and joined letters folded; every face's rules text with
   punctuation and spacing folded; the whole type line (B.F.M. repaired); card / token / emblem / art from the layout;
   colour, identity and produced-mana masks; coloured pip counts over both faces; the trait flags (two faces, hybrid,
   Phyrexian, X, `*` stats, power above toughness, colour indicator); the back face's cost, stats and colours; and the
   set-wide crossover mark (Universes Beyond). Plus Scryfall's picture state (`image_status`), which P13-02 reads for
   "No picture" (Decision 141).
6. **Two slots and one switch** (`V052__card_list.sql`, `cards/CardListStore.kt`). `card_printing` is partitioned by
   slot (1 and 2); the next list is loaded into the spare slot while the live one is untouched, checked, and made live
   by one `UPDATE card_list_state SET live_slot`. The old slot is then emptied (a `TRUNCATE` of its own partition). A
   reader asks for the live slot and the rows in one statement (`JOIN card_list_state ON live_slot = slot`), so a
   switch is seen whole. Flyway still owns the schema: the job creates and drops no table, and a later schema change
   alters these tables in place, never by emptying them (CARD-001).
7. **Talking to Scryfall** (`cards/Scryfall.kt`, CARD-002): `User-Agent: ProxicArena/<version>` and an `Accept` header
   on every request; requests to the API at least 100 ms apart; a `429` stops every request, to any Scryfall host, for
   at least 30 seconds (longer if `Retry-After` says), then the request is tried again, three tries in all; a failed
   check is FAILED with its cause ("Scryfall didn't answer", "Scryfall answered with an error (HTTP 503)", "Scryfall
   kept asking us to slow down", "the download stopped at 61%"), never "nothing new". Card data comes only from the
   bulk file.
8. **The Admin API**, administrators only (403 for a player, 401 signed out). `GET /api/admin/card-list`: whether
   checks are on, the live list's Scryfall date, when it was switched to, its printings, cards, tokens, emblems and art
   series, the rules' date, the last check (when and what it came to), the cause in plain words, the first and latest
   failed check of the current run (`failing_since`, `failed_at`; a good check clears them), the next check's time,
   and while a check runs its step (asking, downloading with its percent, loading) and the new file's date.
   `POST /api/admin/card-list/check` (Check now): 202 with the state, the check started on the job's own thread; 409
   "A check is already running." or "This server doesn't check Scryfall. That's switched off in its settings."
9. **Off in every test**: `ServerConfig.cardListHours` defaults to 0; the CI override sets `PROXIC_CARD_LIST_HOURS`
   to "0" and the local one to 0 unless the shell says otherwise; on a local stack Scryfall can only be a stand-in
   (`PROXIC_TEST_SCRYFALL_URL`, test only, never in production). `scripts/check-test-switch.py` holds all three.
10. **The Admin look** (Canvas 73, Decision 144; `AdminCards.tsx`, `cardList.ts`, `AdminPage.tsx`, `shell/Shell.tsx`):
   the "Cards and Pictures" section and its Card list panel as described above. The panel reads the state every 30
   seconds, every 3 while a check runs. The header's dot reads it a few seconds after a page opens and then at most
   every five minutes while the page is seen, for administrators outside a game; the Admin page's own reads update it
   at once. Every line is `white-space: nowrap` and measured in a real browser at 1920 x 1080.

Held (PHASE-004, each with its trigger):

- **The picture copy's part of Cards and Pictures** (Canvas 73 q3 A, the fill's progress bar, Stop and Resume) and its
  "disk nearly full" red dot. *Trigger:* P13-02, which builds the picture copy.
- **The weekly check of new Scryfall values in CI** (new layouts, legality words, subtypes, picture coverage, one
  GitHub issue; Decision 140 Q16). The paper puts it "into Arena's CI", and in the same breath its CARD-002 says "No
  test, CI run or preflight talks to Scryfall". A weekly CI job that downloads Scryfall's file is a CI run that talks
  to Scryfall. The server already holds the whole list, so the server could run the check weekly against its own copy
  instead (no extra Scryfall request) and open the issue; or CARD-002 could name the weekly job as its one exception.
  This is the owner's choice (PHASE-003), not the builder's. *Trigger:* the owner's answer; then its own spec.
- **The measurements on the Unraid box** (import time, disk, database size, game speed during an import; EVID-005).
  Measured on this PC's stack D instead (As built); the box's own numbers come with the first release that turns the
  check on there. *Trigger:* that release.

Out (and why):

- Search, the index and the counts (P13-04); pictures (P13-02); anything a game or a deck check reads (CARD-001).
- A history of past checks (Canvas 73 q2 B, not chosen; the server's log keeps every check).

## Rules and boundaries

The rule changes this spec makes, each in the same commit as its gate (the paper's R3, R4 and R5):

- **R3**, `docs/architecture/DECK_IMPORT_PIPELINE.md`: "The server owns no card database and never will" becomes the
  paper's wording ("Whether a card is playable, and what it does, is never answered from the server's own data …").
  The three code comments that said the same (`deck/CardResolver.kt`, `deck/DeckCategoryFill.kt`,
  `Words0233Test`) now say the engine decides what is playable and the card list is for search only (CARD-001).
- **R4**, AGENTS gains the **CARD** section with **CARD-001** (gate: `CardListUpdateTest`, `CardRowTest`) and
  **CARD-002** (gate: `ScryfallTest`, `CardListUpdateTest`, `scripts/check-test-switch.py`). CARD-003 comes with
  P13-02 and CARD-004 with P13-09.
- **R5**, AGENTS **ARCH-006** gains the paper's note: showing and searching Scryfall's words on the Deck Builder page
  is identity, not behaviour; nothing a game or a deck check decides reads them.
- **ARCH-001/002**: no Forge code in the server; no Magic rule here. The fields are text folding and counting symbols,
  for search; the list is never asked whether a card is playable.
- **ARCH-007**: "presentation only" row in `docs/register/RULES_FIDELITY.md`; the Open Format policy is unchanged.
- **ENV-005**: no new library. The download, the JSON reading and the stand-in use what the server already has (the
  JDK's `HttpClient` and `HttpServer`, `kotlinx.serialization` 1.8.1).
- **"No Forge in player text"**: the problem sentences name Scryfall, the card file and the Comprehensive Rules, never
  the engine.

## Checks

| ID | Check | Evidence |
|---|---|---|
| F-0268-A | Every worked-out field of every printing in the test file (2,081, cut from the Windows app's library: every layout, the odd cases, a spread of the rest) equals what the Windows Deck Builder's own importer computed from the same objects; the card / token / emblem / art counts equal its counts | unit, `CardRowTest` |
| F-0268-B | A new date downloads, loads and switches; the catalogs and supertypes come with it; the download is deleted | Postgres + stand-in, `CardListUpdateTest` |
| F-0268-C | The same date downloads nothing; a new date under a day after the last download waits | `CardListUpdateTest` |
| F-0268-D | A broken file, a cut-off file (plain and gzip), a short file, a printing with no name and a missing catalog each leave the old list in place, and the state says why | `CardListUpdateTest` |
| F-0268-E | A failed check of Scryfall is FAILED with its cause in plain words, never UNCHANGED; a download that breaks off says how far it got ("the download stopped at 61%"); failed checks are counted from the first and a good one ends the run; a check that waits for tomorrow keeps the failure it follows | `CardListUpdateTest` |
| F-0268-F | While a list loads, a reader sees the old list whole; after the switch, the new one whole; the old slot is emptied | `CardListUpdateTest` |
| F-0268-G | Every request carries the User-Agent and Accept; API requests 100 ms apart; a 429 waits 30 s and retries, also for the file hosts; three 429s fail; a bulk file not on https (or the stand-in) is refused | unit + stand-in, `ScryfallTest` |
| F-0268-H | The supertypes are read from the rules' TXT link; two links, a foreign host, no list or an odd word fail | `ComprehensiveRulesTest` |
| F-0268-I | `GET /api/admin/card-list` and `POST .../check`: an administrator gets the state, Check now with checks off says so; a player 403, signed out 401. Check now runs on the job's thread, says its step, and refuses a second press; the next check is 04:00 server time, across a change of the clocks | `AdminApiTest`, `CardListUpdateTest` |
| F-0268-L | The card list line's words in each drawn state (in use, failed, three days running, checking, off; a good check ends the run and the dot) | vitest, `cardList0268.test.ts` |
| F-0268-M | At 1920 x 1080 every line of the Card list panel is drawn on one line and wholly inside its panel, in each drawn state (with the longest cause the server words); three failed days put a red dot on the Admin menu word whose note says why, its click opens Cards and Pictures, and a good check takes the dot away; a picture of each state | browser, `e2e/admin-cards.spec.ts` |
| F-0268-J | No test stack talks to Scryfall: the CI and local overrides and the server's default keep the check off; the stand-in's switch is never in production | `scripts/check-test-switch.py` (CI) |
| F-0268-K | On a local stack that already has data: the migration applies, the server starts, the check loads a full-size list from a stand-in (never Scryfall), the switch is atomic, the counts equal the Windows app's library, and the lobby, Deck Depot and a real-click game still work | stack D (As built) |

## As built (2026-12-23) -- what was built, not a change to the spec

**Files.** Server: `cards/` (`CardRow.kt`, `CardText.kt`, `CardMana.kt`, `Scryfall.kt`, `ComprehensiveRules.kt`,
`CardListStore.kt`, `CardListRecord.kt`, `CardListUpdate.kt`, `CardList.kt`), `admin/AdminCardListRoutes.kt`,
`DataKeeping.kt` (starts the upload clean-up and the card list; split from `Application.kt`, whose start-up function
had reached detekt's length limit), `V052__card_list.sql`. Frontend: `cardList.ts`, `AdminCards.tsx`, and the section,
the side dot and the menu dot in `AdminPage.tsx` and `shell/Shell.tsx`. Tests: `cards/CardRowTest`,
`ScryfallTest`, `ComprehensiveRulesTest`, `CardListUpdateTest` (with `CardFixtures`, `ScryfallStandIn`), `AdminApiTest`
(the two routes), `DatabaseTest` (the five new tables), `cardList0268.test.ts`, `e2e/admin-cards.spec.ts`. The test
card file (`server/src/test/resources/cards/`) is 2,081 printings rebuilt in Scryfall's shape from the Windows app's
library, with what the Windows importer computed for each (its README says how they were made).

**Decisions made while building** (none changes a rule):

- **The once-a-day download is 23 hours apart, not 24.** With the check at 04:00, a file downloaded at 04:00:05 would
  make the next day's 04:00:00 check "under a day" and wait another day, so the list would only move every other day
  (`CardListUpdateTest` "the next day's 04 00 check downloads": fails at 24 hours). 23 hours still allows at most one
  download per daily check (CARD-002).
- **Check now after a download that broke off waits for the next day**, as CARD-002 says ("at most once a day"); the
  line says so ("Downloaded once in the last day (Scryfall's limit) · the next check after tomorrow 1:59 PM tries
  again"). Check now still retries at once after any failure before the download (Scryfall not answering, an error,
  a 429). If the owner wants a broken-off download retried the same day, that is a CARD-002 change.
- **04:00 is the server's clock.** The container has no time zone set, so on Unraid today 04:00 is 04:00 UTC (9 PM on
  this PC's clock, which the Admin line shows in the viewer's time: "next check today 9:00 PM"). Setting `TZ` on the
  Unraid container would move it; not done here (a server setting, not this spec's).
- The supertypes note (rules unreadable, last list's kept) is kept in the state's `problem` with a good check, and in
  the server's log; the Admin line shows a cause only for a failed check (the canvas drew no line for it).

**Checks run (2026-12-23).** Server `./gradlew :server:test :server:ktlintCheck :server:detekt`: 1,205 passed, none
failed (the skipped ones need a built engine worker, as before); the card tests 36/36 (`CardListUpdateTest` 21,
`ScryfallTest` 6, `CardRowTest` 5, `ComprehensiveRulesTest` 4); `node ci/preflight.mjs --self-test` passed; vitest 3,512/3,512 with the new file; `tsc`, `tsc -p tsconfig.e2e.json`, `npm run lint`,
`npm run format`; `check-test-switch.py` (+ self-test), `check-doc-refs.py`, `check-rules-fidelity.py`,
`check-wording.py --source` (0 hits), `check-software-index.py` (86, no new library), `check-question-record.py`, the
`ci/check-*.mjs` look checks, `browser-shard.mjs --check`.

**Fail-first and mutations** (each put back): a hybrid symbol counted at 3 halves, no minimum-count check, the quiet
time after a 429 at 1 s, the same-date check off, no Accept header, the download gap at 24 hours: each failed its
test. The one-line measure was checked by narrowing the panel to 760 px in the browser: the three-days line was
reported as running out of its panel.

**Stack D proof (this PC, 2026-12-23).** Stack D held real data (17 accounts, 498 games, schema 051). Rebuilt from this
branch with `PROXIC_CARD_LIST_HOURS=24` and `PROXIC_TEST_SCRYFALL_URL` at a stand-in on the host (a Python server in
`local/tmp`, gone now) serving a **full-size** file: all 118,467 printings of the Windows app's library rebuilt in
Scryfall's shape (260 MB of JSON), the 11 catalogs and the rules page and TXT. No request went to Scryfall.

- Flyway applied V052 over the existing data ("now at version v052", 0.04 s); the accounts and games were untouched.
- A minute after start the check asked the stand-in (`User-Agent: ProxicArena/1.121.0`, the Accept header), downloaded,
  loaded and switched in **28 seconds**: 118,467 printings = 112,206 cards, 3,156 tokens, 140 emblems and 2,965 Art
  Series, **exactly the Windows app's counts**; 903 catalog values (the 11 lists and 5 supertypes, rules of September
  25, 2026); the loaded slot is 239 MB in the database; `/data/temp/card-list/` empty afterwards.
- Through the real Admin page (Playwright, 1920 x 1080; pictures `local/notes/p0268-shots/real-*.png`): Check now with
  the same date: "In use", "Checked today 3:10 PM · next check today 9:00 PM"; the stand-in answering 503: "Today's
  check failed: Scryfall answered with an error (HTTP 503). Still using Oct 2's list."; a new date within a day of the
  download: still failed, "Downloaded once in the last day (Scryfall's limit) · the next check after tomorrow 1:59 PM
  tries again"; the date back: "In use" again, the failure cleared. Every line on one line.
- `e2e/admin-cards.spec.ts` (3/3, pictures `cards-*.png`, `menu-dot.png`); `decks.spec.ts` and `lobby.spec.ts` 31
  passed, 2 skipped (they need a real export on the PC, as before); `match-clicks.spec.ts`, a real-click game, passed.
- Stack D was then started again with the card list off (its default) and its lock released. Its database keeps the
  card tables (V052) until it is next reset.

**Not measured:** the Unraid box's own numbers (held above), and the game's speed during an import (the 28-second
load ran with no game on; the job's thread is the lowest priority).
