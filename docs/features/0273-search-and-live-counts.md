# 0273 — Search and the live counts (Phase 13, P13-04)

**Status:** Built and released in 1.124.0 (2026-12-24; measured below). Approved to build (owner, 2026-12-24: "Keep going unless there is a question to ask me"), under the locked
Phase 13 paper (Decision 143). This spec is the paper's Step 4 (`PHASE_13_DECK_BUILDER_LOCKED.md`, "Step 4 — Search
and the live counts") with Decision 140 Q2 (counts worked out in the player's browser), Q12 (cards Arena can't play are
shown and marked; an "Only cards Arena can play" filter that starts off) and Q13 (each pick a removable tag). The
speed pass marks are the owner's (by prompt, 2026-12-23). Built side by side with spec 0272 (the plan's
"After P13-01" note: they touch different parts).

*(2026-12-26, a documentation check: the search is open to every signed-in player since spec 0282.)*

**This step is the search engine, not the page's look.** The filter column, the results grid and list, the tags and the
"Can't be played yet" mark are drawn on step 5's canvas and built in step 5. Step 4 delivers everything under them,
proven by tests and measured in real browsers. No player sees anything new; the Deck Builder stays admin only.

## What it does

- **The card file**: the server makes a compact search file from its card list (spec 0268) once per card list update
  and serves it with a long cache and the update's id in its address, so a browser downloads it once per update and
  keeps it. Only the Deck Builder page asks for it. The file carries what every filter and the results need, and whether
  the engine can play the card (from the engine's deck rules, the same source Deck Depot's checks use).
- **The index in a background worker**: the page builds the Windows app's bitset index (`mtgdb/search/facet_index.py`:
  a bitset per filter value; RUN: about 1 ms a pick) in a Web Worker, so typing and clicking never wait on it.
- **Every filter of the Windows app, in its order** (the paper's list): the standard ones (Card Name with suggestions,
  Supertype, Card Type, Subtype, Mana Color with identity or colours, Power and Toughness) and the Advanced groups
  (Search Scope; Mana: value, produced, symbols in cost, cost features; Card: loyalty, defense, mechanics, rules text,
  card form, special properties; Printing & Status: printings, rarity, released, product and status). Not the format
  filter or Game Changer status (step 14). Plus "Only cards Arena can play", starting off.
- **Live counts**: about 200 ms after each change, every choice's count with everything else as it is; a choice that
  would leave nothing is reported as such (step 5 crosses it out); a picked choice stays removable; number filters
  report the range still possible. A count always equals what picking it returns.
- **Results on Search**: one per card (Pictures) or one per printing (List), every result, in the Windows app's order;
  drawing only what is on screen is step 5's.
- **Exact look-ups** stay on the server, from the same card list: a card by exact name, every printing of a card, a
  pasted list's lines (already there from spec 0268 where present; add what is missing).
- **The semantics carried over exactly**: every trap in `local/notes/deck-builder-in-arena/search.md` §1 ("The semantics
  that must be carried over exactly") and the Windows app's search code (`../Proxic_Deck_Builder/mtgdb/search/`,
  `database/search_queries.py`, `ui/search_filters.py`; reading and copying allowed). The word lists come from
  Scryfall's catalogs and the Comprehensive Rules the server already loads, never a hand-kept list.
- No test touches Scryfall: the fixed test card file (`server/src/test/resources/cards/`, 2,081 printings) and a
  larger fixed file if the speed checks need real size (made from a kept Scryfall file, not fetched in a test).

## Checks

- **Differential tests**, ported from the Windows app's harness (`tests/search_diff_harness.py`,
  `tests/test_search_differential.py`): for every filter and a fixed set of combinations, every count shown equals the
  number of results that choice returns, run with the page's **real default settings**.
- **Same results as the Windows app**: a fixed set of searches run by the Windows app's own search code and by Arena's
  over the same card file give the same list of printings in the same order. The Windows app's side is run once to
  make the expected file (kept in the repository with how it was made); it is never written into.
- Server tests for the card file (made once per update, its address changes with the update, only what the index
  needs) and for the exact look-ups.
- **Speed, measured, not estimated**, in Chrome, Edge and Firefox at 1920 x 1080, with the card file already kept:
  filters ready within **1 second** of opening, each pick updates every count within **0.2 seconds**. Also measured and
  written into this spec: the first open after an update, the card file's size and first download on Phase 11's
  "slow 4G" link, the tab's memory with the index built, and that no other page downloads the file. The measurement
  runs in the real app on a local stack (a test-only way to drive the worker is fine; nothing a player can reach).

## Not in this spec

The page, the filter column's look, tags, the "Can't be played yet" mark and the results' drawing (step 5); the format
filter and Game Changer (step 14); deck building (steps 3 and 6).

## As built (2026-12-24) -- what was built, not a change to the spec

**Files.** Server: `cards/SearchPrinting.kt`, `SearchFile.kt` (the file's format, version 1), `CardSearch.kt` (made
once per card list update and deck rules version, kept in memory; routes), `CardLookup.kt` (exact look-ups),
`V055__card_printing_name.sql` (an index for the exact-name look-up; V055 because spec 0272, built at the same time,
has V054), `Application.kt` (routes; `/api/cards` guarded: signed in, CSRF on POST), `HttpEfficiency.kt` (the file
is never gzipped twice), `deck/DeckRulesRoutes.kt` (`deckRulesOf`, so the search reads the same deck rules).
Frontend: `src/search/` (`semantics.ts`, `types.ts`, `engine.ts` the index, `worker.ts`, `client.ts`, `protocol.ts`,
`DevSearchPage.tsx` the measuring page at `/dev/search`, admin only, not reachable from any menu).
Tests: `cards/CardSearchTest` (6), `src/search/engine.test.ts` (47: differential checks and the traps),
`src/search/windows.test.ts` (221: same as the Windows app), `tools/measure/search.spec.ts` (the speed measure).

**Routes.** `GET /api/cards/search` answers `{file, bytes}`; `GET /api/cards/search/{id}` is the file (gzip,
`private, max-age=31536000, immutable`; an old id is 404). `GET /api/cards/named?name=` and `POST /api/cards/lines`
(a pasted list, at most 20,000 characters; a port of the Windows `deck_from_text`: sections, `4 Name (SET) 123`,
`[SET-123]`, quantity 0 skipped, unresolved lines listed). All admin only, as the Deck Builder is.

**The file**: one gzipped JSON: each distinct card once (names, rules text, costs, stats of both faces, colours,
identity, produced mana, traits, keywords, layout, kind, reserved, Arena can play), each set once, each printing as
indexes plus number, rarity, date, language and games. Full list (Scryfall's file of 2026-10-02, 118,467 printings):
**6,256,051 bytes** (6.0 MB); made in 2.6-2.8 s on the first ask after an update.

**Same as the Windows app.** `scripts/search-windows-expected.py` runs the Windows app's own search code (read only,
`python -I -B`, cache outside its folder) over the test card file with the page's real defaults: 220 searches (about
50 named traps and 170 random ones, seed 273) into `frontend/src/search/testdata/windows-expected.json.gz`, with 35
word lists and context reads. Arena gives the same printings in the same order, the same counts, word lists and
ranges for **220 of 220**. Differential checks: every count equals what picking that choice returns, over the
defaults and 40 of those searches. A mutation check (colour "within" made always true) failed 25 of the 47.

**Windows filters not carried over**: Format and Game Changer (step 14, as the spec says). **Deliberate differences**:
number ranges and counts read stats by the filter's own rule ("+1" is not a number), so a range reported is exactly
what picking it returns; a mana-symbol minimum above 1 is answered in the browser (Windows sent it to its database);
zero-result relaxation suggestions are not built (step 5's page decides); ties within one name are ordered newest
first, then set, number and id. Added: "Only cards Arena can play" (off by default), from the deck rules' names with
the Windows `card_key` folding.

**Measured** (2026-12-24, stack E, the full list above served by a stand-in for Scryfall from the Windows app's
library, 1920 x 1080, installed Chrome and Edge, Playwright's Firefox; 18 scripted picks per open):

| Browser | Ready from opening, file kept (3 opens) | Slowest pick (median) | First open, nothing kept | Slow 4G first open | Index memory |
| --- | --- | --- | --- | --- | --- |
| Chrome | 328, 331, 323 ms | 26 ms (5) | 391 ms | 32.4 s (download 31.5 s) | 42 MB |
| Edge | 356, 334, 329 ms | 26 ms (5) | 389 ms | 32.4 s (download 31.5 s) | 42 MB |
| Firefox | 365, 365, 373 ms | 46 ms (7) | 412 ms | 32.2 s (download 31.5 s) | not readable (no DevTools heap in Firefox) |

Marks: ready within 1 s and every pick within 0.2 s, met in all three. "Ready" is from the page starting to every
count of the default search back; a pick is from the change to every count back. Memory is the page's JavaScript
heap with the index built once more on the page thread (`?inPage=1`), garbage collected, minus without it.
**First open after an update** (the server makes the file on the first ask): 3.1 s in Chrome (2.8 s of it the
server making the file). No other page asked for the file (Play, Deck Depot, Hall, Account, Admin; all three).

**Open**: the first open after an update waits about 3 s for the server to make the file; making it when the list
switches would remove that wait (not built: not asked for). The slow 4G first download (about 31 s for 6 MB) is
once per update; step 5's page shows its own waiting state.
