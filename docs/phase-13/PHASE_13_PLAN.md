# Phase 13 — plan

**Status: DRAFT** (2026-12-23), part of the Phase 13 paper (`PHASE_13_DECK_BUILDER_LOCKED.md`, at the
top of the project), waiting for the owner to lock it. Nothing here is authorized until then.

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
| P13-00 | **Lock the paper; amend ISO-002**, `CLAUDE.md`, `README.md`, AGENTS "Current work", `ROADMAP.md`; record the lock as a Decision | S | The owner's answers to the open questions that change the paper (1, 2, 3, 4) | No (questions by prompt, each with a canvas example) |
| P13-01 | **Card data on the server**: daily check of Scryfall's bulk file, import into new tables, switch in one step, catalogs and supertypes, worked-out search fields, Admin status line, weekly new-values check in CI; CARD-001, CARD-002, ARCH-006 note, the "no card database" wording | L | P13-00 | A small one: the Admin status line |
| P13-02 | **The picture mirror and its first fill**: PNG to three WebP pictures (corners filled), the fill job with its pace and resume, top-ups, on-demand fetch before the fill is done, Admin progress; CARD-003, the "never fetches pictures" wording | L | P13-01 | A small one: the Admin progress line (can share P13-01's) |
| P13-03 | **Saving**: the page's way into Deck Depot (same checks as an import), drafts, autosave, Save / Save as a copy, the deck version and the record restart, opening any Depot deck; Deck Depot's "Draft" mark and Edit buttons | L | P13-01 (P13-02 for pictures on save; can start with the server half first) | **Yes**: the Draft mark in Deck Depot, the Edit / Edit a copy buttons, the Save note's words, the "Saved / Not saved" line |
| P13-04 | **Search and live counts**: every filter but format and Game Changer, the index, results, the ported differential harness | XL | P13-01; open question 2 answered | No for the engine; the filter column's look is in P13-05's canvas |
| P13-05 | **The page**: the menu button, layout, filter column, Pictures / List results, the printings strip, the close-up | L | P13-02, P13-04 | **Yes**: the full page at 1920 x 1080 (filters, grid sizes, list columns, printings strip, close-up place, Advanced filters' opening), plus open question 13's picker summaries |
| P13-06 | **Building the deck**: the deck column, quantities, move, swap printing, checks as you build, tokens / Specialize / meld / Roles brought and listed | L | P13-03, P13-05 | **Yes**: the deck column and its warnings, the tokens list |
| P13-07 | **Deck stats**: types, symbols against sources, curve, odds, sample hand | M | P13-06 | **Yes**: where the stats sit under the deck and how each chart looks |
| P13-08 | **Decklists in and out**: paste, upload, download, every accepted style, unread lines listed back | M | P13-06 | **Yes** (small): the paste / upload window and the "lines not found" list |
| P13-09 | **Proxy printing**: the PNG fetch, the PDF by the print rules, progress and Cancel, daily clean-up; CARD-004; the PDF library's software-index row | M | P13-03 (works on saved decks and drafts) | **Yes** (small): the Print proxies button and its progress window; open question 10 answered |
| Gate A | **The owner's core play-through** | — | P13-00 to P13-09 released | — |
| P13-10 | **Comparison** (2-7 printings side by side) | M | Gate A | **Yes** |
| P13-11 | **Deck tabs** (several decks open at once) | M | Gate A | **Yes** |
| P13-12 | **Results Gallery** (the picture grid over the whole result list, size slider) | S-M | Gate A | **Yes** |
| P13-13 | **List columns** (choose, order, size, sort and filter by heading) | M | Gate A | **Yes** |
| P13-14 | **Last: the reworked format and Game Changer filters, the other-format checks, .json export**; FMT-001 note | M-L | P13-10 to P13-13 | **Yes, first a canvas on the rework itself** (the owner: "we will need to rework the format and game changer filters") |
| P13-15 | **The "nothing missing" check**: the checklist against the Windows app, the fixed searches and decks compared | M | P13-14 | No canvas; the owner signs the checklist |
| P13-16 | **Retiring the Windows app's link**: device linking, Account panel, Admin Computers tab, `/api/deck-builder/*`, Deck Depot's install box; docs; ISO-002 retired | S-M | The owner's word that the Windows app is retired | **Yes** (small): what Deck Depot's side box and empty library say instead |

About 17 specs. Rough total: the core (P13-01 to P13-09) is the bulk, roughly two XL-sized pieces of
work (search, and the page with building) and several L; the extras and the end are smaller.

---

## 2. What can run side by side

```text
P13-00
  │
P13-01 ──────────────┬───────────────┐
  │                  │               │
P13-02 (mirror)    P13-04 (search)  P13-03 server half (saving, drafts)
  │   (the first fill runs for days in the background from here on)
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

| When | What |
|---|---|
| Before P13-00 | Open questions 1-4 (who can use it while it is built, where counts are worked out, when the fill runs and the disk floor, a picture not yet in the mirror); then the lock |
| Before P13-03 | Questions 5-9 (where an edit in progress is kept, Save while picked in a room, what restarts the record, shared decks, drafts' names and lifetime); the Deck Depot canvas |
| Before P13-05 | The page canvas; questions 12-15 (cards Arena can't play, picker summaries, warnings while building, a card Scryfall has no picture for) |
| Before P13-09 | Question 10 (what goes on the sheet, paper size); question 11 (the Fan Content notice) |
| At Gate A | The core play-through |
| Before each extra | Its canvas; question 18 (the order) |
| Before P13-14 | The rework canvas |
| At P13-15 | Questions 16-17 (the taxonomy check, the trial period) and the checklist sign-off |
| Before P13-16 | Question 19 (what retirement removes, and when) |

The questions themselves are in `PHASE_13_OPEN_QUESTIONS.md`.
