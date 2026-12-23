# Phase 13 — The Deck Builder in Arena

**Status: DRAFT, waiting for the owner to lock it** (written 2026-12-23). Nothing in this paper is
authorized until the owner locks it (AGENTS PHASE-001). Until then AGENTS ISO-002 and every rule this
paper proposes to change stand exactly as written; the wordings below are proposals only. Once locked,
the name keeps "LOCKED" and any change is a dated amendment (PHASE-002).

This page is the top-level paper an active phase has (AGENTS "Current work"). Its companions are in
`docs/phase-13/`:

- `docs/phase-13/PHASE_13_PLAN.md` — the specs in order, their rough sizes, what can run side by side,
  and which ones need a canvas from the owner first.
- `docs/phase-13/PHASE_13_OPEN_QUESTIONS.md` — the questions still open for the owner, each in plain
  English with a game example. They are asked one at a time, by prompt (ESC-001), each with a canvas
  example.

When the phase closes, this page and that folder move to `docs/history/phases/phase-13/`.

The research behind this paper is the owner's git-ignored pack `local/notes/deck-builder-in-arena/`
(features, card data, pictures, search, Arena today, risks, online checks) and Canvas 67
(`local/notes/canvases/canvas-67-deck-builder/`). Evidence marks follow EVID-001: SOURCE (read in code or
docs), RUN (measured), THINK (an estimate that must be measured before a spec relies on it), USER (the
owner's words).

---

## In plain English

Today a deck is made in the Windows Proxic Deck Builder and sent to Arena. Phase 13 builds a **Deck
Builder page inside Arena**, with its own button next to Deck Depot. A player searches every Magic card
ever printed, sees the pictures, puts a deck together, and saves it. The deck is in Deck Depot at once,
with nothing to send.

To do that, Arena's server keeps three things it has never kept before:

1. **Its own copy of Scryfall's card list** (every printing, about 118,000), refreshed when Scryfall
   publishes a new one. This is what search reads.
2. **A picture of every printing** (about 35 GB), each fetched once from Scryfall and turned into
   Arena's own WebP pictures. Searching, the close-up and saved decks all use these.
3. **Unfinished decks** (drafts), saved automatically as the player works, so nothing is lost.

It also prints proxy decks, as the Windows app does, from the first version.

The core page comes first. The extras the owner uses come next, one at a time. The format and
Commander Game Changer filters, the other-format checks and the .json export come last, reworked. When
a check against the Windows app finds nothing missing, the Windows app is retired.

**A game example.** Pat clicks **Deck Builder**, types "goblin" and ticks Red. The Creature box says
"201" before Pat clicks it. Pat clicks Goblin Chieftain, sees its 9 printings, picks the one with the
art Pat likes, and adds four. Pat stops for dinner with 41 cards: the deck is already in Deck Depot,
marked **Draft**. After dinner Pat finishes it, presses **Save**, and picks it in a room against
RudeLeft. The night before the game Pat presses **Print proxies** and gets a PDF of 3 x 3 card sheets.

---

## The owner's decisions this paper follows

Decision 136 (2026-12-23):

- The page: a new Arena page rebuilt from the Windows Deck Builder, its own menu button next to Deck
  Depot; decks land straight in Deck Depot, with nothing to send.
- The Windows app: owner, "I will retire it when the one in arena works". It keeps working, and
  sending, until then.
- Phase order: owner, "make the deck build our next phase and push the others up a phase number". Phase
  13 is the Deck Builder, Phase 14 sound effects, Phase 15 the full audit, refactor and security review
  (which also takes Gate 10 and the jump check by hand).
- The standing rules the page contradicts are amended **when this paper is locked**.

Decision 137 (Canvas 67, 2026-12-23):

| Question | Owner's answer |
|---|---|
| Proxies and every printing | Kept. Owner: "the reason the desktop app shows all of the prints is because it is also used to print proxic decks. since this app is only used by my family i would like to keep that function." |
| Q1 The button | A: its own "Deck Builder" button, right of Deck Depot |
| Q2 The layout | B: Arena's own style. Filters on the left (the Windows app's filters, same order), card pictures in the middle with a Pictures / List switch (List is one row per printing), the deck on the right |
| Q3 Printings in search | B: one result per card; a click opens every printing of it to pick the one to play or print |
| Q4 Pictures | B: a full copy on the server for **every printing** (about 118,000; about 35 GB), each fetched once from Scryfall's PNG at a pace inside Scryfall's limits, turned into Arena's WebP pictures (close-up, table picture, art crop), the PNG deleted; new sets topped up as they arrive. **Printing a proxy deck** fetches that deck's PNGs, makes the print sheet, and the daily clean-up removes them |
| Q5 Changing a Depot deck | C: "Save" changes the deck itself, "Save as a copy" keeps the original. Owner: "if you edit a deck it loses it record since its not the same deck anymore. There should be a notes that states this in case the player cares." |
| Q6 Unfinished decks | A: drafts in Deck Depot, marked "Draft", not pickable for a game until they pass the deck check. Owner: "there should be an autosave mechanism we dont want people to lose their work" |
| Q7 Order | B: the core first, then the extras one at a time; **proxy printing in the first version**. Extras the owner uses: comparison, deck tabs, the Results Gallery, list columns. Format filter, Game Changer filter, other-format checks, .json export: owner, "I still use theses but they can wait. we will need to rework the format and game changer filters. we can wait to the end to do these" |

---

## Scope

### In

- A **Deck Builder** menu button right of Deck Depot, and its own page (its own lazy download, so no
  other page gets heavier).
- **Card data on the server**: Scryfall's `default_cards` bulk file (every printing), its catalogs
  (card types, subtypes, keywords) and the Comprehensive Rules supertypes; refreshed when Scryfall
  publishes a new file; status on the Admin page.
- **The picture mirror**: Arena's three WebP pictures for every printing (close-up with filled corners,
  table picture, art crop), fetched once from Scryfall's PNG, the PNG deleted; topped up after each card
  update; also the back faces, tokens, Specialize faces, meld results and Role sheets.
- **Search**: every filter of the Windows app, in its order (standard and Advanced), with the live
  counts beside every choice; results as Pictures (one per card) or List (one row per printing); every
  printing of a card on a click; the close-up with flip and rotate; name suggestions as you type.
- **The deck**: main deck and sideboard, quantities, move, remove, change printing; deck name; the deck
  checks as you build (from Arena's own deck rules), with the final word at save (the server's checks,
  as today); tokens, Specialize faces, meld results and Role sheets brought automatically; deck stats
  (types, symbols against sources, curve, opening-hand and draw odds, sample hand).
- **Saving**: drafts in Deck Depot marked "Draft", saved automatically; "Save" and "Save as a copy" for
  a deck already in Deck Depot, with the note that "Save" starts its record again at 0-0; opening any
  Depot deck (including every deck sent from the Windows app) in the page.
- **Decklists**: paste a list, upload a `.txt`, download a `.txt`, in every style the Windows app reads
  (including `4 Lightning Bolt (M11) 146`).
- **Proxy printing** in the first version: a PDF print sheet made from the deck's PNGs, by the Windows
  app's print rules.
- **Then, one spec each**: comparison (2-7 printings side by side), several decks open as tabs, the
  Results Gallery, choosing the list's columns.
- **Last, reworked**: the format filter, the Commander Game Changer filter, the other-format checks,
  the .json export.
- **The "nothing missing" check** against the Windows app, then **retiring** it: the device link, the
  Account panel, the Admin Computers tab, the `/api/deck-builder/*` routes and Deck Depot's install
  steps removed.

### Out

- Any play mode other than Open Format (FMT-001). A "legal in Commander" filter or a Commander deck
  check is a search aid for decks played elsewhere, never a game Arena offers.
- Magic rules outside the engine (ARCH-002). The page's quick checks read the engine's own deck rules
  document; the server's save check stays the authority.
- Anything a game reads from Scryfall data (ARCH-006). A game still gets every card's words and
  behaviour from the engine.
- Phones and tablets (UI-006): 1920 x 1080 and up, Chrome, Edge and Firefox (Decision 113).
- Writing into `Proxic_Deck_Builder` (ISO-002, until amended, and afterwards too: retirement is the
  owner's own act there).
- Selling, paywalls, or keeping card data behind Discord (Scryfall's rules: card data reachable with a
  free account).
- Sound (Phase 14) and the full audit (Phase 15).

---

## The standing rules this paper changes

Each change is made in the spec named, in the same commit as its gate (AGENTS: "update the affected rule
in the same change"). Rule numbers in brackets are the Windows app's own, from its `AGENTS.md`.

### R1. AGENTS ISO-002 (the two projects are separate)

Today:

> **ISO-002 — MUST NOT:** Write into `Proxic_Deck_Builder`. It is a permanently separate project handled
> in its own session; no merge is planned or expected. Read and copy freely. _REVIEW._

Proposed (at lock, spec P13-00):

> **ISO-002 — MUST NOT:** Write into `Proxic_Deck_Builder`. **AMENDED (owner, Decisions 136 and 137,
> Phase 13 locked <date>).** Its features are being rebuilt as Arena's own Deck Builder page (Phase 13);
> no code is merged and nothing in Arena runs or imports it. It is still a separate project, handled in
> its own session, until the owner retires it after Phase 13's "nothing missing" check. Read and copy
> freely (ISO-003 still applies to what is copied: a copied rule or test is re-checked against Arena, not
> trusted because it worked there). _REVIEW._

At retirement (spec P13-16), ISO-002 becomes **RETIRED** in the same way as ISO-001, with the owner's
words and date.

Also amended at lock, to say the same: `CLAUDE.md`'s paragraph on `../Proxic_Deck_Builder`, and the
Deck Builder row of `README.md`'s project-locations table.

### R2. "Arena never fetches pictures from Scryfall while running"

Today, `docs/architecture/DECK_PACKAGE_AND_ART.md` §1 (owner, 2026-10-15):

> Card art is **player-supplied, via the deck package**. Proxic Arena never fetches images from Scryfall
> or anywhere else at runtime.

Proposed (spec P13-02, the picture mirror):

> Card art is **player-supplied, via the deck package**. Proxic Arena never fetches images from Scryfall
> or anywhere else at runtime.
>
> **AMENDED (owner, Decision 137 Q4, Phase 13).** Arena's server keeps its own copy of every printing's
> picture, fetched from Scryfall once per printing by one background job that follows Scryfall's rules
> (AGENTS CARD-002), and topped up when new cards arrive. A player's browser still loads pictures only
> from Arena (`img-src 'self'`); nothing a game does waits on Scryfall; a game uses the deck's own
> pictures, as before. Printing proxies fetches the deck's PNGs from Scryfall at the player's request,
> and the daily clean-up deletes them. Decks still sent from the Windows app keep working, with their
> own pictures, until it is retired.

### R3. "The server owns no card database"

Today, `docs/architecture/DECK_IMPORT_PIPELINE.md` ("Forge resolution"):

> The server owns no card database and never will. Resolution is a question asked of a worker process:

and the same claim in code comments (`deck/CardResolver.kt`, `deck/DeckCategoryFill.kt`, the test
`Words0233Test`, citing ARCH-001).

Proposed (spec P13-01, card data):

> **Whether a card is playable, and what it does, is never answered from the server's own data.** Since
> Phase 13 (owner, Decision 137) the server keeps a copy of Scryfall's card list for searching and
> building decks (AGENTS CARD-001). That copy names cards, printings and pictures; it is never asked
> whether a card is playable, which printing the engine accepts, or what a card does. Resolution is
> still a question asked of a worker process:

The three code comments are corrected in the same spec to say "the engine decides what is playable; the
card list is for search only (CARD-001)".

### R4. A new AGENTS section: CARD — the card list and the pictures

Proposed (spec P13-01 adds CARD-001 and CARD-002; P13-02 adds CARD-003; P13-09 adds CARD-004):

> ## CARD — Card data and pictures on the server (Phase 13)
>
> - **CARD-001 — MUST:** Keep the server's card list (Scryfall's `default_cards`, its catalogs, and the
>   Comprehensive Rules supertypes) for **search and deck building only**. Nothing in a game, a deck check
>   or a refusal reads it: the engine decides what is playable and what a card does (ARCH-002, ARCH-006).
>   A new card list replaces the old one in one step only after it is complete and checked; a failed or
>   partial download leaves the old one in place, and a schema change upgrades the list in place, never
>   by emptying it. _AUTO._ (Gate: the card-update tests in P13-01.)
> - **CARD-002 — MUST:** Talk to Scryfall only as its published rules allow: an accurate `User-Agent`
>   (Arena's name and version) and an `Accept` header on every request; card data from the bulk files,
>   never card by card from the API; the bulk file fetched at most once a day and only when Scryfall's
>   date for it has changed; at most 2 search-type requests a second and 10 others; a `429` answer stops
>   every request for at least 30 seconds; a failed check of Scryfall is "could not check", never "nothing
>   new". No test, CI run or preflight talks to Scryfall: tests use a fixed card file and a stand-in
>   picture server. _AUTO._
> - **CARD-003 — MUST:** Keep card pictures as Scryfall's rules ask: never cover, crop or cut off a
>   card's artist and copyright line (art crops are shown only beside the whole card); never stretch,
>   blur, sharpen or recolour; resizing and WebP are allowed. Each printing's PNG is fetched once, turned
>   into Arena's three WebP pictures, and deleted; nothing in the mirror is committed to git (GIT-001).
>   _REVIEW._ / _AUTO._ (the size and corner checks in P13-02.)
> - **CARD-004 — MUST:** Make proxy print sheets only for a signed-in player, from that player's own
>   deck or a deck shared with them, and delete the fetched PNGs and the finished PDF in the daily
>   clean-up. The site stays a private, invitation-only family site; Wizards' Fan Content Policy does not
>   cover proxies (owner's choice, Decision 137). _REVIEW._

### R5. AGENTS ARCH-006 (Scryfall text is never game behaviour)

ARCH-006 stands as written. Proposed addition (spec P13-01), to close a gap the page opens:

> *(Phase 13, owner Decision 137.)* Showing and searching Scryfall's words (Oracle text, type lines,
> keywords, legalities) on the Deck Builder page is identity, not behaviour, and is allowed. Nothing a
> game or a deck check decides reads them (CARD-001).

### R6. The escalation list

"Changing the Scryfall / Forge responsibility boundary" and "adding a second source of game legality"
are on the escalation list. This paper is that escalation. The boundary after Phase 13: **Scryfall
supplies names, printings, words to search and pictures; the engine supplies rules and decides what
is playable; the server's save check is the only deck authority.** The page's warnings while building
read the engine's own deck rules document (`/api/deck-rules`), so they are a preview of the one source,
not a second one. No wording change to the list itself.

### R7. Deck Depot: decks that change, and drafts

Today (`docs/architecture/DECK_DEPOT.md`, `DECK_IMPORT_PIPELINE.md`; SOURCE): a deck is an imported
package whose cards never change; every deck in Deck Depot has passed the deck check; decks come from
the Windows app.

Proposed (spec P13-03), in `DECK_DEPOT.md`:

> **Since Phase 13** a deck is made or changed on the Deck Builder page as well as sent from the Windows
> Deck Builder (until it is retired). A deck that has not passed the deck check is a **draft**: it is kept
> in Deck Depot marked "Draft", saved automatically as its owner works, and is never offered for a game,
> shared, or counted in the Hall. Pressing **Save** on a Depot deck changes the deck itself: it keeps its
> name, icon, shares and id, and its record starts again at 0-0 (owner, Decision 137 Q5: "it's not the
> same deck anymore"), after a note that says so. **Save as a copy** makes a new deck and leaves the
> original as it was. A game already running keeps the list it started with (the frozen match setup).

### R8. AGENTS FMT-001 (one play mode) — at the last step only

Proposed note (spec P13-14, the reworked format filters):

> **Note (owner, Decision 137, Phase 13):** the Deck Builder page's format filter, Commander Game Changer
> filter and other-format checks help a player build a deck to play **elsewhere**. They offer no game, no
> room choice and no deck rule in Arena; every Arena game is still Open Format.

### R9. Wording rules the page meets as written (no change)

- **No "N more"** (owner, 2026-12-21). The Windows app's picker summaries ("Goblin, Elf +3", its
  SRCH-023) do not come across; the page names every picked item. Open question 13 asks how.
- **Hover notes, not tooltips** (Phase 12 Standard 7): the Windows app's help text on every filter (its
  SRCH-035) becomes the page's hover notes.
- **No "Forge" in player text** (`PLAYER_WORDS.md`, `scripts/check-wording.py`), no screen-reader code,
  one button look, icon sizes 28/40/56/80/120 (UI-008).
- **ENV-005**: every new library (a PDF maker, any image or list library) gets its row in
  `docs/operations/SOFTWARE_INDEX.md` in the same commit.
- **ARCH-007**: every spec gets its row in `docs/register/RULES_FIDELITY.md`. Most are "presentation
  only"; the saving spec names CR 100.2a and 100.4a (deck size and the sideboard) and says the Open
  Format policy (FMT-002) is unchanged.

---

## The steps, in order

Each step is one spec (or a few), approved by the owner before it is built, numbered when it is written
(fetch main first: the checkout is shared). Names here are placeholders: P13-00 to P13-16. Sizes and
parallel tracks are in `docs/phase-13/PHASE_13_PLAN.md`.

Every check is a real one (AGENTS TEST-011, the owner's "real tests, tight code"): what a player sees
and clicks on the real page, or what the server really stored, never hidden words in the page.

### Step 0 — Lock the paper and amend the rules (P13-00)

**What.** The owner locks this paper. The same commit amends ISO-002 (R1), `CLAUDE.md`, `README.md`,
AGENTS "Current work" (Phase 13 active), `ROADMAP.md`, and records the lock as a Decision. R2-R8 are
amended later, each by the spec that makes it true.

**Check.** `scripts/check-doc-refs.py` and the CI documentation checks pass; the owner's Decision is
quoted.

### Step 1 — Card data on the server, and its update (P13-01)

**What.**

- A server job asks Scryfall once a day for the date of its `default_cards` file. When the date has
  changed it downloads the file (about 500 MB, SOURCE) to `/data/temp/` (never `/tmp`, which is memory
  in the container), reads it a piece at a time (never the whole file in memory), and fills **new**
  tables beside the live ones. It then checks them (at least 100,000 rows, every required field present,
  the catalogs present) and switches to them in one step. The old tables are kept until the switch.
- Also refreshed: the catalogs (card types, every subtype list, keyword abilities and actions, ability
  words) and the supertypes from the current Comprehensive Rules.
- Worked out once per card at import, as the Windows app does: the name with accents and joined letters
  folded ("eowyn" finds Éowyn), the rules text normalized over every face, colour and identity and
  produced-mana masks, coloured pip counts, trait flags, and the back-face fields for two-faced cards (a
  filter matches when either face fits, its SRCH-052).
- The Admin page shows the card list's date, the last check, and any failure, in plain words.
- The weekly check of new Scryfall values (new layouts, legality words, subtypes, picture coverage)
  moves into Arena's CI as the Windows app has it (its VER-009, VER-015), telling the owner by one
  GitHub issue.
- Rules: CARD-001, CARD-002, R3, R5.

**Check.**

- Tests read a fixed slice of a real Scryfall file (a few thousand rows, committed; card text, no
  pictures) and a stand-in Scryfall: a new date downloads and switches; the same date downloads nothing;
  a broken, short or cut-off file leaves the old list in place and says so on the Admin page; a `429`
  waits 30 seconds; every request carries the two headers.
- Measured on the Unraid box (EVID-005, never estimated): import time, disk used, database size, and
  that a game running during the import keeps its speed (the match-speed numbers before and after).
- Counts checked against the Windows app's own library from the same Scryfall file: the same number of
  printings, cards, tokens, emblems and art series.

### Step 2 — The picture mirror and its first fill (P13-02)

**What.**

- For every printing with a picture (118,305 of 118,467 in the October file, RUN), and every face with
  its own picture: fetch Scryfall's PNG once, make Arena's three WebP pictures (the close-up at WebP 90
  with its see-through corners filled in the border colour, as the Windows app does today; the 384 px
  table picture at WebP 80; the art crop at WebP 80), store them in Arena's picture store, and delete the
  PNG. About 300 KB per printing (RUN-based, spec 0121's sizes), so about 35 GB in all.
- **The first fill**: one background job, one picture at a time, at a pace inside Scryfall's rules
  (the picture host has no published limit; the job still keeps a steady, modest pace and stops on any
  `429` or error burst), at lower priority than games and deck checks. It can be stopped and resumes
  where it left off. The Admin page shows how far it has got ("61,204 of 118,305 printings") and the
  disk it uses. Open question 3 asks when it may run.
- **Topping up**: after each card update, only the new printings are fetched, and a printing whose
  picture Scryfall has changed (its picture date) is fetched again.
- **Before the fill is done**: a printing not yet in the mirror is fetched the first time someone looks
  at it (open question 4), or shows its name on its colour, as a picture-less card does in a game today.
- Saved decks take their pictures from the mirror. A deck sent from the Windows app still brings its
  own, until retirement.
- The weekly picture clean-up never deletes a mirror picture (they are kept on purpose); it keeps
  deleting unused pictures that only a deck brought.
- Rules: CARD-003, R2.

**Check.**

- Against the stand-in picture server: a printing is fetched once, never twice; the PNG is gone after;
  a `429` pauses the job; a stopped job resumes at the next printing; a changed picture date fetches
  again.
- The pictures match what players see today: a test compares the server's close-up and crop for a fixed
  set of cards (a two-faced card, a split card, a borderless card, a token, an old white-bordered card)
  with what the Windows app makes from the same PNG, by size and by pixels, corners included.
- Measured on the Unraid box: time per printing (download plus three conversions), so the first fill's
  real length is known before it starts; disk used after 1,000 printings; game speed during the fill.
- By eye: the close-up shows the artist and copyright line, uncut, on a dozen printings of different
  frames.

### Step 3 — Saving decks: drafts, autosave, Save and Save as a copy (P13-03)

**What.**

- A new way into Deck Depot: the page sends the deck's list (printings by Scryfall id, quantities,
  sideboard); the server builds the deck from the mirror's pictures and runs **the same checks as an
  import** (Open Format's size and copies, the sideboard rule, the engine's resolve, unique name). A deck
  that passes is a normal Depot deck. One that does not is kept as a **draft**.
- **Autosave**: every change on the page is saved to the server a moment after the player stops (THINK:
  about 2 seconds), and on leaving the page. A small line on the page says "Saved" or "Saving..." or
  "Not saved: no connection, trying again". A draft never needs the engine; only "Save" runs the full
  check (the engine check costs about 3 s and 611 MB, SOURCE).
- **Drafts in Deck Depot**: marked "Draft", with the reason it can't be played yet ("41 cards: a deck
  needs at least 60"). Not offered in a room, not shareable, not in the Hall.
- **Save / Save as a copy** on a deck already in Deck Depot: "Save" keeps the deck's id, name, icon and
  shares, replaces its cards, and starts its record again at 0-0. Before it saves, a note says so: "Saving
  changes Red Burn itself. Its record (12-4) starts again at 0-0, because it is not the same deck any
  more. To keep the record, choose Save as a copy." "Save as a copy" makes a new deck beside it.
- The record restart: each deck gets a version number; the Hall keeps its games as they are, and the
  deck's record counts only games played with its current version (the Hall's history is not edited).
- Opening a Depot deck in the page: every deck's lines already carry the Scryfall set and number
  (SOURCE), so any deck, including every deck sent from the Windows app, opens with its printings.
- Rules: R7. RULES_FIDELITY row: CR 100.2a, 100.4a, Open Format unchanged.

**Check.**

- Server tests for each refusal, in the player words the import uses today.
- A browser test, real clicks: build 41 cards, close the tab, open the page again: all 41 are there and
  Deck Depot shows the draft marked "Draft", not offered in a room. Pull the network mid-change: the page
  says it is not saved, then saves when the network returns.
- Save on a deck with a record: the note appears with the record in it; after saving, Deck Depot shows
  0-0 and the same name, icon and shares; a shared friend sees the new list. Save as a copy: two decks,
  the original's record unchanged.
- A game started before the Save keeps the old list to its end.

### Step 4 — Search and the live counts (P13-04)

**What.**

- Every filter of the Windows app, in its order: the standard ones (Card Name with suggestions,
  Supertype, Card Type, Subtype, Mana Color with identity or colours, Power and Toughness) and the
  Advanced groups (Search Scope; Mana: value, produced, symbols in cost, cost features; Card: loyalty,
  defense, mechanics, rules text, card form, special properties; Printing & Status: printings, rarity,
  released, product and status). The format filter and the Game Changer status wait for Step 14.
- **Live counts** (the Windows app's SRCH-045): about 200 ms after each change, every choice shows how
  many cards it would leave with everything else as it is; a choice that would leave nothing is crossed
  out and can't be picked; one already picked stays removable; number boxes show the range still
  possible. The count always equals what picking it returns (its SRCH-050).
- **Results** on Search (not live): one result per card in Pictures, one row per printing in List, no
  cap and no paging the player sees (a long list draws only what is on screen).
- Where the counts are worked out (in the player's browser, or on the server) is open question 2.
  Either way the in-memory index the Windows app proved (a bitset per filter value, about 1 ms a pick,
  RUN) is the method, and its traps are carried over exactly (`search.md`).
- The word lists in the pickers come from Scryfall's catalogs and the Comprehensive Rules, never a
  hand-kept list.

**Check.**

- **Differential tests**, ported from the Windows app's harness (`tests/search_diff_harness.py`,
  `tests/test_search_differential.py`; copying is allowed): for every filter and a fixed set of
  combinations, every count shown equals the number of results that choice returns; run with the page's
  **real default settings** (the Windows app's index sat unused for weeks because its tests did not use
  the screen's defaults).
- The same fixed set of searches run in the Windows app and in Arena over the same Scryfall file give
  the same results (the list of printings, in order).
- Measured, not estimated: the time from a click to the counts on the page at 1920 x 1080 in Chrome,
  Edge and Firefox, from outside the home network; the server's memory with the index loaded (open
  question 2).

### Step 5 — The page: layout, results, printings, close-up (P13-05)

**What.** The **Deck Builder** button right of Deck Depot. The page in Arena's style (Decision 137 Q2):
filters on the left, results in the middle with the Pictures / List switch, the deck on the right. A
card's printings open on a click (one strip of every printing, with set, year and artist) to pick one
to add or to swap in the deck. The close-up as in Deck Depot and games: flip, rotate (split and battle
cards turn by themselves), and the full card always shown beside any art crop. Exact sizes, the
printings strip and the close-up's place come from a canvas first.

**Check.** A browser test with real clicks at 1920 x 1080 and in a browser window (about 1920 x 947):
type "goblin", tick Red, read the count beside Creature, click it, press Search, open Goblin Chieftain's
printings, pick one, see its close-up. Screenshots compared by eye with the approved canvas (the owner's
"screenshot before claiming done"). The page's first visit and revisits measured against Phase 11's
loading targets; the other pages' loading numbers unchanged.

### Step 6 — Building the deck: the deck column, checks, tokens (P13-06)

**What.** Main deck and sideboard lists with `+` / `–`, Remove, Move to sideboard / main deck, change
printing, the deck's name. Checks as you build, read from Arena's own deck rules (`/api/deck-rules`):
size, copies (basic lands unlimited), sideboard 15 and kept only when used, side decks for Contraptions
and Attractions, cards Arena can't play yet, printings that matter, more than one copy of a legendary
permanent (its ARN-009, a warning). Tokens, Specialize faces, meld results and Role sheets the deck needs
are worked out and brought automatically, and listed, as the Windows app's Tokens list does.

**Check.** Browser tests, real clicks: a 101-card deck shows the size warning and Save explains why it
is a draft; five Lightning Bolts warns; a Brisela piece brings Brisela; a Role maker brings its Role
sheet; a Specialize card brings its five faces. The page's warning and the server's refusal agree on a
fixed set of decks (one source: the engine's deck rules).

### Step 7 — Deck stats (P13-07)

**What.** The Windows app's Deck Stats: card types (a two-faced card counted by its front face), mana
symbols against sources per colour, the mana curve (total, by type, by colour), opening-hand land odds
and a card's draw odds, a sample hand of seven with big pictures.

**Check.** The numbers for a fixed set of decks equal the Windows app's for the same lists (its
`deck/analysis.py` tests ported); the sample hand is seven cards from the main deck only; checked by eye
on the canvas layout.

### Step 8 — Decklists in and out (P13-08)

**What.** Paste a list, upload a `.txt`, download a `.txt`, in every style the Windows app reads (its
DECK-002, DECK-007, DUI-015, DUI-017): `4 Lightning Bolt`, `4x`, `[M11]`, `[M11:146]`, `(M11) 146` with
`*F*` / `*E*`, the exact printing first, else one from the set, else the whole line as a name ("Hazmat
Suit (Used)"); section headings; byte-order marks and UTF-16 files. A line that names nothing is listed
back to the player, not dropped silently.

**Check.** The Windows app's reader tests ported and passing against Arena's reader over the same card
file; a browser test uploads a Moxfield-style file and the deck appears with the right printings; a
downloaded list pasted back gives the same deck.

### Step 9 — Proxy printing (P13-09)

**What.** A **Print proxies** button on the page and on the deck's Deck Depot page. The server fetches
the deck's PNGs from Scryfall (each face of a two-faced card printed as its own proxy; each copy
repeated; main deck then sideboard), makes the PDF by the Windows app's print rules (its PRN-001 to
PRN-008: US Letter, 2.5 x 3.5 in cards, a 3 x 3 grid of nine per page, a 0.04 in cutting gap, rounded
hairline borders, pictures never stretched), and offers it to download. A progress line while it works;
Cancel. The fetched PNGs and the finished PDF go in the daily clean-up. Rules: CARD-004.

**Check.** The PDF for a fixed deck has the right number of pages and card places, at the right sizes in
points, both faces of a two-faced card, measured from the file (as the Windows app's renderer tests do);
printed once by the owner on paper and cut, to check the size against a real card. The clean-up removes
the files the next day. The PDF maker has its row in the software list.

### Gate A — the core play-through

Before any extra starts: the owner builds a deck from nothing on the page, stops halfway (the draft is
there), finishes it, saves it, plays a game with it, changes it with "Save" (the note, 0-0) and "Save
as a copy", prints its proxies, and says the core works. Owner's words recorded as a Decision.

### Steps 10-13 — The extras, one spec each (P13-10 to P13-13)

Each with its own canvas, in the owner's order (open question 18 confirms it):

- **P13-10 Comparison**: 2 to 7 printings side by side at full size, add one straight to a board (its
  CMP-001 to CMP-016).
- **P13-11 Deck tabs**: several decks open at once as tabs, each saved automatically (its WSP rules,
  less what only a Windows program needs).
- **P13-12 Results Gallery**: a grid of card pictures over the whole result list with a card-size
  slider, smooth scrolling, click to enlarge, rotate and flip (its SRCH-046).
- **P13-13 List columns**: choose, order and size the list's columns; sort and filter by each heading
  (its TBL rules), remembered per player.

**Check (each).** The Windows app's rules for the feature listed and each one shown met by a real
browser test or by eye; screenshots against the canvas.

### Step 14 — Last: the reworked format filters, other-format checks, .json export (P13-14)

**What.** Owner: "we will need to rework the format and game changer filters". A canvas first shows how
they work today in the Windows app and the options for the rework. Then the format filter, the Commander
Game Changer filter, the other-format checks (Commander, Brawl, Oathbreaker and the 60-card formats)
and the .json export. Rule note: R8.

**Check.** Decided by the rework's canvas; at least a fixed set of decks checked against Scryfall's own
legalities in the card file.

### Step 15 — The "nothing missing" check (P13-15)

**What.** A checklist of every feature and rule of the Windows app (`features.md` and its `AGENTS.md`
"Rule → enforcing test map"), each marked: on the page (with the test or screenshot that shows it), not
needed in a browser (with why: a Windows window, the updater, device linking), or dropped by the owner
(with the Decision). A fixed set of searches and decks run in both apps over the same Scryfall file gives
the same answers.

**Check.** The owner reads the checklist, uses the page in place of the Windows app for a while (open
question 17), and signs it off item by item.

### Step 16 — Retiring the Windows app (P13-16)

**What.** Only after the owner says the Windows app is retired: remove device linking
(`/api/auth/device-link`, the device tokens), the Account page's "Deck Builder computers" panel, the
Admin **Computers** tab, the `/api/deck-builder/*` routes, the device-token path of `/api/deck-rules`, and
Deck Depot's "Get the newest Deck Builder" box and install steps (replaced by a button to the page). The
deck-package import stays for Arena's own tests, or the tests move to the page's save path. Docs
amended (`DECK_PACKAGE_AND_ART.md`, `DECK_PACKAGE_FORMAT.md`, `DECK_DEPOT.md`, `README.md`). ISO-002
retired (R1). The owner archives the Windows app's own repository himself.

**Check.** Every removed route answers "not found"; the Account and Admin pages and Deck Depot load with
nothing missing but the removed parts (screenshots); every deck sent from the Windows app still opens,
plays and edits.

---

## Risks

| Risk | What could happen | How it is kept small |
|---|---|---|
| **Disk** | About 35 GB for the mirror (THINK, from RUN sizes), plus the card list (THINK: 300-500 MB in the database), plus a 500 MB download while importing, plus print PNGs (about 1.2 MB each, a 100-card deck about 120 MB until the clean-up). Back faces add more. Unraid's free space is not known to us | The owner's 35 GB decision; the Admin page shows the mirror's size and the share's free space; the fill stops by itself, and says so, if free space drops under a floor (open question 3); measured after the first 1,000 printings |
| **Load on Scryfall** | The first fill downloads about 118,000 PNGs (about 145 GB in all, THINK). Too fast could get Arena's address banned, which would stop every top-up | CARD-002: one job, one picture at a time, a modest steady pace, a hard stop on `429`, resumable, the headers on every request; card data from the bulk file only; never a test against Scryfall |
| **Fill length and CPU** | Three WebP conversions per printing on the Unraid box: a slow box could take days, and could slow games | Measure the time per printing first (Step 2); run below games' priority; one at a time; game speed measured during the fill; the owner chooses when it runs (open question 3) |
| **Memory of search** over about 118,000 printings | An index on the server sits beside games (each game worker is about 611 MB, SOURCE); no memory limits are set in the compose files | Measured before choosing (open question 2): the Windows app's index was about 60 MB plus 50-60 MB of rows (RUN, Python); the browser option puts it in the player's tab instead |
| **Search counts drift** from results | The bug class that took weeks in the Windows app | The ported differential harness, with the page's real defaults, in CI |
| **The import disturbs games** | A 500 MB file read and written while a game runs | Read a piece at a time into new tables; switch in one step; measure game speed during it |
| **Losing work** | A draft lost to a closed tab or a dropped connection | Autosave a moment after each change and on leaving; the page says when it is not saved; a test pulls the network mid-change |
| **A changed deck in a room** | "Save" while the deck is picked in a room or in a game | The id stays, so the room keeps it; a running game keeps its frozen list; open question 6 |
| **Two answers to "is this legal"** | The page's warning and the server's refusal disagree | Both read the engine's deck rules; the server stays the authority; a fixed set of decks compared in CI |
| **Proxies and the Fan Content Policy** | Wizards' policy, as read online 2026-12-23, does not cover making proxies; the site is reachable from the internet | Owner's choice for a family-only site (Decision 137); proxies only for signed-in players on their own or shared decks (CARD-004); the site stays invitation-only; the Fan Content notice shown (open question 11). Not legal advice |
| **Scryfall's image rules** | An art crop or a cut picture without the artist line | CARD-003; the art crop always beside the whole card; checked by eye |
| **Retiring too early** | The owner loses a feature he relies on | The checklist signed item by item; the owner uses the page in place of the Windows app first |
| **Size of the work** | The Windows app is about 35,000 lines and 280 rules; search alone about 9,000 lines | A phase with Gate A; one spec at a time; the lean build brief |
| **Test time** | More browser tests and CI time | The lean build brief: targeted checks per spec, the full suite on CI and once per release |

---

## How work runs

- **One spec at a time**, each approved before it is built, with a canvas first when players will see
  something new (the owner approves looks on canvases: `docs/phase-13/PHASE_13_PLAN.md` lists which).
  Questions go by prompt (ESC-001), in plain English with a game example and a canvas example for every
  option.
- **The lean build brief** (TEST-012/013): per spec, its own tests, its browser specs, tsc, eslint,
  prettier, vitest and the server gates; one real-click session when a player clicks something new; the
  full suites on CI and once per release. `node ci/preflight.mjs` before every push.
- **Real tests, tight code**: tests check what players see and what the server stored; no unrequested
  extras.
- **Code and eyes** before saying it works (TEST-011): a screenshot of the real page for every visible
  change.
- **No test touches Scryfall** (CARD-002): a fixed card file and a stand-in picture server.
- **Each spec's RULES_FIDELITY row** (ARCH-007).
- **The Windows app stays read-only** until retirement (ISO-002).

---

## Exit gate

Phase 13 passes when all of these hold:

1. **Every step built and released**, each with its spec's As built and evidence; only the owner drops
   one, with the reason recorded.
2. **Card data**: the daily check runs on the live server; at least one real Scryfall update has arrived
   and switched in by itself; the Admin page shows it; a deliberately broken file was refused in a test.
3. **The mirror**: every printing with a picture on Scryfall has its three pictures (the Admin count
   equals the card list's count), measured disk recorded; a new set's printings arrived by themselves
   after a card update.
4. **Search**: the differential harness passes in CI for every filter; the fixed search set gives the
   Windows app's answers; click-to-counts time measured in Chrome, Edge and Firefox, from outside the
   home network.
5. **Saving**: drafts, autosave, Save (with the note and the 0-0 restart) and Save as a copy proven by
   browser tests with real clicks; no work lost when the tab closes or the network drops.
6. **Proxies**: a printed sheet measured against a real card by the owner.
7. **Gate A passed** (the owner's core play-through) and **each extra** seen by the owner.
8. **Loading**: the Deck Builder page measured against Phase 11's loading targets; no other page slower
   than before Phase 13.
9. **Nothing missing**: the checklist signed by the owner, item by item.
10. **Retired**: the Windows app's link removed (Step 16), ISO-002 retired, the docs say decks are made
    on the Deck Builder page.
11. **CI green** on main for the release that closes the phase, no re-runs.
12. **The owner accepts** the phase.

On acceptance: this paper, `docs/phase-13/` and the exit gate move to `docs/history/phases/phase-13/`
unedited, and Phase 13 is marked complete in `AGENTS.md`, `CLAUDE.md`, `ROADMAP.md` and `README.md`.

---

## Not in Phase 13

- Sound (Phase 14); the full audit, refactor and security review, Gate 10 and the jump check by hand
  (Phase 15).
- Commander or any other way to play (FMT-001, FMT-005).
- A phone or tablet layout (UI-006).
- Anything in the Windows app itself (ISO-002).
