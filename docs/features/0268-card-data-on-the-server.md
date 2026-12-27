# 0268 — Card data on the server (Phase 13, P13-01)

**Status:** **Approved with the locked Phase 13 paper** (owner, 2026-12-23, in chat: "lock it. and start building";
Decision 143). This spec is the paper's Step 1 (`PHASE_13_DECK_BUILDER_LOCKED.md`, "Step 1 — Card data on the server,
and its update") made concrete. **The Admin look** (item 10) was approved on Canvas 73 (owner, 2026-12-23, Decision
144: q1 A, its own "Cards and Pictures" section; q2 C, one line plus Check now; q4 B, a red dot on the Admin menu word;
"make sure the lines dont awkwardly cut to a second line"); this spec builds its card list part, the picture copy part
comes with P13-02. Built and released in 1.123.0. **Decision 145** (owner, 2026-12-23, after the first build):
no same-day retry after a broken download; the daily check at 4 AM Mountain Time (America/Denver); every rule that
forbade Arena talking to Scryfall or using the Windows Deck Builder's files removed; the weekly check for new Scryfall
words built now, as a weekly GitHub job (item 11).

*(2026-12-26, a documentation check: the panel's words were changed by spec 0281, 1.125.2.)*

The research is `local/notes/deck-builder-in-arena/card-data.md` and `online-checks.md` (Scryfall's rules, read
2026-12-23). The Windows Deck Builder's card-data code (`Proxic_Deck_Builder/mtgdb/database/`: `bulk_import.py`,
`semantics.py`, `sync.py`, `schema.py`) and its weekly check (`tests/taxonomy_audit.py`,
`.github/workflows/taxonomy-audit.yml`) were read and their rules carried over (ISO-002: read and used, never written).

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

1. **The daily check** (`cards/CardListUpdate.kt`). At 04:00 every day in `PROXIC_CARD_LIST_ZONE` (America/Denver
   unless named, Decision 145; every `PROXIC_CARD_LIST_HOURS` counted from 04:00: 24 in production, 0 never), a minute after the server starts, and on Check now: ask Scryfall for `default_cards`' date (`/bulk-data/default_cards`). The same date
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
9. **The test settings**: `ServerConfig.cardListHours` defaults to 0, so a Kotlin test starts no check of its own, and
   the unit tests use a fixed card file and a stand-in Scryfall so they answer the same every run (a test-design
   choice, not a ban: Decision 145). The CI override sets `PROXIC_CARD_LIST_HOURS` to "0" and the local one to 0 unless
   the shell says otherwise; a local stack may turn it on against Scryfall itself or a stand-in
   (`PROXIC_TEST_SCRYFALL_URL`, which `scripts/check-test-switch.py` keeps out of production).
10. **The Admin look** (Canvas 73, Decision 144; `AdminCards.tsx`, `cardList.ts`, `AdminPage.tsx`, `shell/Shell.tsx`):
   the "Cards and Pictures" section and its Card list panel as described above. The panel reads the state every 30
   seconds, every 3 while a check runs. The header's dot reads it a few seconds after a page opens and then at most
   every five minutes while the page is seen, for administrators outside a game; the Admin page's own reads update it
   at once. Every line is `white-space: nowrap` and measured in a real browser at 1920 x 1080.
11. **The weekly check for new Scryfall words** (Decision 140 Q16, Decision 145; `scripts/scryfall-weekly.py`,
   `.github/workflows/scryfall-weekly.yml`, Mondays and by hand). It reads what the Windows Deck Builder's weekly check
   reads: Scryfall's eleven catalogs, any `<type>-types` list Scryfall keeps for a card type Arena keeps none for, and
   from the `default_cards` file the card shapes, legality words, formats, rarities, set types and the mana symbols in
   costs. It compares them with `server/src/main/resources/cards/scryfall-known.json`, which the server reads too (the
   catalogs it keeps, and which shapes are tokens, emblems or art cards: `cards/ScryfallKnown.kt`). New words go into
   one GitHub issue in plain words, opened if none is open, updated if one is, closed once nothing is new; never two.
   It follows CARD-002 (the headers, 100 ms apart, the file once, 30 s after a 429).

Held (PHASE-004, each with its trigger):

- **The picture copy's part of Cards and Pictures** (Canvas 73 q3 A, the fill's progress bar, Stop and Resume) and its
  "disk nearly full" red dot. *Trigger:* P13-02, which builds the picture copy.
- **Picture coverage in the weekly check** (the Windows check also counts printings without a picture and mana symbols
  without a picture of their own). *Trigger:* P13-02 (the picture copy) and the Deck Builder page's mana symbols.
- **The measurements on the Unraid box** (import time, disk, database size, game speed during an import; EVID-005).
  Measured on this PC's stack D instead (As built); the box's own numbers come with the first release that turns the
  check on there. *Trigger:* that release.

Out (and why):

- Search, the index and the counts (P13-04); pictures (P13-02); anything a game or a deck check reads (CARD-001).
- A history of past checks (Canvas 73 q2 B, not chosen; the server's log keeps every check).
- New sets in the weekly check: the Windows check lists them, but a new set needs nothing from Arena and one comes most
  weeks, so the issue would never close. Every other list it reads is read here.

## Rules and boundaries

The rule changes this spec makes, each in the same commit as its gate (the paper's R3, R4 and R5):

- **R3**, `docs/architecture/DECK_IMPORT_PIPELINE.md`: "The server owns no card database and never will" becomes the
  paper's wording ("Whether a card is playable, and what it does, is never answered from the server's own data …").
  The three code comments that said the same (`deck/check/CardResolver.kt`, `deck/depot/DeckCategoryFill.kt`,
  `Words0233Test`) now say the engine decides what is playable and the card list is for search only (CARD-001).
- **R4**, AGENTS gains the **CARD** section with **CARD-001** (gate: `CardListUpdateTest`, `CardRowTest`) and
  **CARD-002** (gate: `ScryfallTest`, `CardListUpdateTest`, `scripts/scryfall-weekly.py --self-test`,
  `scripts/check-test-switch.py`). CARD-003 comes with P13-02 and CARD-004 with P13-09.
- **Decision 145's removals**, in the same commit as their gates: CARD-002's "No test, CI run or preflight talks to
  Scryfall" and `check-test-switch.py`'s rule keeping the CI and local stacks' card list off (its
  `ServerConfig.cardListHours` check went with it); `DECK_PACKAGE_AND_ART.md` §1's "never fetches images from
  Scryfall"; ISO-002, `CLAUDE.md`, `README.md` and `DECK_PACKAGE_FORMAT.md` now say Arena may read and use the
  Deck Builder's files, never write into its folder; the code comments and the locked paper (a dated amendment) say
  the same.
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
| F-0268-I | `GET /api/admin/card-list` and `POST .../check`: an administrator gets the state, Check now with checks off says so; a player 403, signed out 401. Check now runs on the job's thread, says its step, and refuses a second press; the next check is 04:00 America/Denver by default (another zone if named), across both changes of the clocks | `AdminApiTest`, `CardListUpdateTest` |
| F-0268-L | The card list line's words in each drawn state (in use, failed, three days running, checking, off; a good check ends the run and the dot) | vitest, `cardList0268.test.ts` |
| F-0268-M | At 1920 x 1080 every line of the Card list panel is drawn on one line and wholly inside its panel, in each drawn state (with the longest cause the server words); three failed days put a red dot on the Admin menu word whose note says why, its click opens Cards and Pictures, and a good check takes the dot away; a picture of each state | browser, `e2e/admin-cards.spec.ts` |
| F-0268-J | The stand-in's switch is never in production | `scripts/check-test-switch.py` (CI) |
| F-0268-N | The weekly check: every request carries the User-Agent and Accept, 100 ms apart, 30 s after a 429; the file read once (lines or an array, a cut-off file fails); the new words found and nothing known; the report in plain words; no open issue opens one, an open one is updated (never a second), nothing new closes it; the server reads its catalogs and card shapes from the known file | `scripts/scryfall-weekly.py --self-test` (CI), `ScryfallKnownTest` |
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
- **04:00 is America/Denver** (Decision 145), a setting of its own (`PROXIC_CARD_LIST_ZONE`), not the container's `TZ`,
  so nothing else on the server moves. The Admin line still shows every time in the viewer's own time. (Before the
  decision it was the container's UTC: 9 PM on this PC's clock.)
- **The known file's first values**: the catalogs as the test card file holds them and the other lists from the
  Windows app's library (Scryfall's file of 2026-10-02, read only), so the first weekly run reports what Scryfall added
  since October. One dry run against Scryfall's catalogs was started from this PC (11 requests, within CARD-002); its
  result was lost to a file-path slip in the throwaway seeding script and was not repeated. No issue was created
  from here.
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

**Decision 145 rebuild (2026-12-23, after merging `int118`).** Changes: the 04:00 zone setting (`ServerConfig.cardListZone`,
`cards/CardList.kt` `checkZone`, the compose files and `.env.example`); the rule wordings removed (Rules and
boundaries); `cards/ScryfallKnown.kt` and `resources/cards/scryfall-known.json`; `scripts/scryfall-weekly.py` with its
fixture (`scripts/fixtures/scryfall-weekly/`), the workflow, and its self-test in `ci.yml`. Fail-first: the Denver test
("the daily check runs at 4 AM Denver time by default, across the clock changes": winter 11:00 UTC, 14 March 2027
10:00 UTC, 7 November 2027 back to 11:00 UTC, and UTC when named) failed against the old zone, then passed. The weekly
self-test was mutated (no Accept header, no 30 s wait, no 100 ms gap, a second issue instead of an update, art cards'
symbols counted): each failed it.
Server `./gradlew :server:test :server:ktlintCheck :server:detekt` after the merge: 1,286 run, 0 failed (79 skipped,
needing a built engine worker); the Python checks in `ci.yml` and `node ci/preflight.mjs --self-test` (58 steps) pass.
Stack D (this PC), rebuilt with the card list on and Scryfall at a dead address on the host (no request left the PC):
the log said "card list: checking Scryfall at 04:00 America/Denver, every 24 hour(s)"; the first check failed
("Scryfall didn't answer"); the state's next check was 2026-12-24T11:00:00Z, and the real Admin page showed it in the
viewer's time, "Next check tomorrow 4:00 AM, or press Check now" (`local/notes/p0268-shots/real-denver-0400.png`).
Stack D was started again with the card list off and its lock released.
