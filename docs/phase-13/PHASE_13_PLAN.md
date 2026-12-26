# Phase 13 — plan

**Status: LOCKED** with the Phase 13 paper (`PHASE_13_DECK_BUILDER_LOCKED.md`, at the top of the
project), 2026-12-23 (Decision 143). Every step is built (P13-00
to P13-16; `ROADMAP.md` has each spec and its release). What is left is the paper's exit gate. The rest of this
page is the plan as it was made.

The specs in order, their rough sizes, what can run side by side, and which need a canvas from the
owner before building. Spec numbers are given when each spec is written (fetch main first: the checkout
is shared; spec 0267 and Decision 138's specs come before these). The P13-NN names match the paper's
steps.

**Sizes:** S = about a day; M = a few days; L = a week or more; XL = more than that. Rough, from the
research pack (`local/notes/deck-builder-in-arena/`); each spec measures its own.

---

## 1. The specs in order

| # | Spec | Size | Needs first | Canvas from the owner first? |
|---|---|---|---|---|
| P13-00 | **Lock the paper; amend ISO-002**, `CLAUDE.md`, `README.md`, AGENTS "Current work", `ROADMAP.md`; record the lock as a Decision | S | The owner's lock (the open questions are answered: Decisions 140 and 141) — **done 2026-12-23, Decision 143** | No |
| P13-01 | **Card data on the server**: daily check of Scryfall's bulk file, import into new tables, switch in one step, catalogs and supertypes, worked-out search fields, Admin status line, weekly new-values check in CI; CARD-001, CARD-002, ARCH-006 note, the "no card database" wording | L | P13-00 | A small one: the Admin status line |
| P13-02 | **The picture mirror and its first fill**: PNG to three WebP pictures (corners filled), the fill job with its pace and resume, top-ups, on-demand fetch before the fill is done, Admin progress; CARD-003, the "never fetches pictures" wording | L | P13-01 | A small one: the Admin progress line (can share P13-01's) |
| P13-02a | **Rebuilding every Deck Depot deck, once** (Decision 141 Q5): keep cards, name, icon, record, sharing, room picks; swap picture-less printings by the paste rule; every picture redone from the mirror's PNG-made copies; a dry-run report to the owner first; old pictures backed up | M | P13-02's first fill complete, and P13-03's server half (building a deck from the mirror) | No canvas; the owner reads the dry-run report and says go |
| P13-03 | **Working decks and Put in Deck Depot** (Decision 140): every working deck kept in the builder with autosave and tracked changes; the Put in Deck Depot button (same checks as an import) with Update (record restarts, note first) or Add as a new deck; the deck version and the record restart; unique names; Edit on a Depot deck, Edit a copy on a shared one | L | P13-01 (P13-02 for pictures on sending; can start with the server half first); picture rules from Decision 141 | **Yes**: the working-deck list in the builder, the Put in Deck Depot button and its two choices, the update note's words, the "changes since it was put in Deck Depot" line, the "Saved / Not saved" line, the Edit / Edit a copy buttons on Deck Depot |
| P13-04 | **Search and live counts**: every filter but format and Game Changer, the index, results, the ported differential harness | XL | P13-01 (counts in the browser, Decision 140 Q2) | No for the engine; the filter column's look is in P13-05's canvas |
| P13-05 | **The page**: the menu button, layout, filter column, Pictures / List results, the printings strip, the close-up | L | P13-02, P13-04 | **Yes**: the full page at 1920 x 1080 (filters, grid sizes, list columns, printings strip, close-up place, Advanced filters' opening), the removable filter tags, the "Can't be played yet" mark and filter, the admin-only button (Decision 140 Q1, Q12, Q13) |
| P13-06 | **Building the deck**: the deck column, quantities, move, swap printing, checks as you build, tokens / Specialize / meld / Roles brought and listed | L | P13-03, P13-05 | **Yes**: the deck column and its warnings, the tokens list |
| P13-07 | **Deck stats**: types, symbols against sources, curve, odds, sample hand | M | P13-06 | **Yes**: where the stats sit under the deck and how each chart looks |
| P13-08 | **Decklists in and out**: paste, upload, download, every accepted style, unread lines listed back | M | P13-06 | **Yes** (small): the paste / upload window and the "lines not found" list |
| P13-09 | **Proxy printing**: the PNG fetch, the PDF by the print rules, progress and Cancel, daily clean-up; CARD-004; the PDF library's software-index row | M | P13-03 (works on working decks and Depot decks) | **Yes** (small): the Print proxies button and its progress window (sheet contents and US Letter settled, Decision 140 Q10) |
| Gate A | **The owner's core play-through** | — | P13-00 to P13-09 released | — |
| P13-10 | **Comparison** (2-7 printings side by side) | M | Gate A | **Yes** |
| P13-11 | **Deck tabs** (several decks open at once) | M | Gate A | **Yes** |
| P13-12 | **Card-size slider** on the Pictures view (replaces the Results Gallery, Decision 142; smooth, no clipping) | S | Gate A | **Yes** |
| P13-13 | **List columns** (choose, order, size, sort and filter by heading) | M | Gate A | **Yes** |
| P13-14 | **Last: the reworked format and Game Changer filters, the other-format checks, .json export**; FMT-001 note | M-L | P13-10 to P13-13 | **Yes, first a canvas on the rework itself** (the owner: "we will need to rework the format and game changer filters") |
| P13-15 | **The "nothing missing" check**: the checklist against the Windows app, the fixed searches and decks compared | M | P13-14 | No canvas; the owner signs the checklist |
| P13-16 | **Retiring the Windows app's link**: device linking, Account panel, Admin Computers tab, `/api/deck-builder/*`, Deck Depot's install box; docs; ISO-002 retired | S-M | The owner's word that the Windows app is retired | **Yes** (small): what Deck Depot's side box and empty library say instead |

About 18 specs. Rough total: the core (P13-01 to P13-09) is the bulk, roughly two XL-sized pieces of
work (search, and the page with building) and several L; the extras and the end are smaller.

---

## 2. What can run side by side

```text
P13-00
  │
P13-01 ──────────────┬───────────────┐
  │                  │               │
P13-02 (mirror)    P13-04 (search)  P13-03 server half (working decks, sending)
  │   (the first fill runs for days in the background from here on;
  │    when it is complete and P13-03's server half exists: P13-02a, the one-time rebuild)
  └────────┬─────────┘               │
        P13-05 (page) ───────────────┤
           │                         │
        P13-06 (deck column) ◄───────┘
           │
   ┌───────┼──────────┬───────────┐
P13-07   P13-08    P13-09
(stats) (lists)   (proxies)
   └───────┴──────────┴───────────┘
                 │
              Gate A
                 │
   P13-10, P13-11, P13-12, P13-13  (one at a time in the owner's order; two can be built side by side,
                 │                  released one by one)
              P13-14
                 │
              P13-15
                 │
              P13-16  (on the owner's word)
```

- **After P13-01**: the mirror (P13-02), search (P13-04) and the server half of saving (P13-03) touch
  different parts and can be built at the same time by separate builders in separate worktrees.
- **The first fill starts as soon as P13-02 is released** and runs in the background while the rest is
  built, so it is done long before Gate A.
- **After P13-06**: stats, decklists and proxies are independent of each other.
- **Extras**: each is its own spec and release, in the owner's order; two may be built at once if
  they touch different parts of the page.
- **Canvases can be drawn ahead**: P13-05's page canvas and P13-03's Deck Depot canvas can be shown to
  the owner while P13-01 is being built, so no builder waits on a look.

---

## 3. What needs the owner, and when

The paper's 19 open questions were answered on Canvas 70 (Decision 140, 2026-12-23); question 15 was reopened and settled on Canvas 71 (Decision 141). What was left then (all done by 2026-12-26: Decisions 143, 149-155, 158, 160-164, 167, 169 and 171):

| When | What |
|---|---|
| Before P13-00 | The lock itself |
| Before P13-03 | The working decks / Put in Deck Depot canvas |
| Done | **Canvas 71** (Decision 141): printings with no picture, and the one-time rebuild of every Depot deck |
| Before the real rebuild (P13-02a) | The owner reads the dry-run report and says go |
| Before P13-05 to P13-09 | Each one's canvas |
| At Gate A | The core play-through; then the button opens to every player |
| Before each extra | Its canvas (order settled: comparison, deck tabs, the card-size slider, list columns) |
| Before P13-14 | The rework canvas |
| At P13-15 | The checklist sign-off (no trial period) |
| Before P13-16 | The owner's word that the Windows app is retired (one release then removes it all) |
