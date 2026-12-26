# 0292 — Nothing missing in the Deck Builder (Phase 13, Step 15)

**Status:** Built, released in 1.136.0 (2026-12-26). Approved (Decision 169, 2026-12-26), under the locked Phase 13 paper (Decision 143). The
canvas is `local/notes/canvases/canvas-92-nothing-missing/index.html`.

## What players see

- **Adding a card:** + adds the printing on show; before, it could add another one. **Side +** beside it adds to the
  sideboard. The Compare bar has **Add 1 of Each** and **To Sideboard**.
- **The search is kept:** Pat looks for red Goblins, goes to Deck Depot and comes back: the filters, the results' way of
  showing and the sort are there. Clear empties them. It is kept in that browser only.
- **How many fit:** the button says "Search · 214 Cards" (in List, printings). At none: "No card fits these filters.
  Without Legendary, 37 do." and **Take It Off**.
- **A note on each filter** says what it does, and on a faded choice why.
- **Where a card can be played** is at the top of its window: "Up to 4 copies", "Only 1 copy per deck, like every card
  there" (Commander) and "Only 1 copy: too strong for 4" (restricted in Vintage).
- **Two-faced and sideways cards:** the close-up has Turn Over and Rotate; a split card starts on its side.
- **Lists:** "// Burn (modern)" is read as a Modern deck, and a download writes it. A card that only exists online is
  found by its name.
- **Also fixed:** the Compare button of a picked card stays gold while pointed at (its mark went dark on dark), and a
  click beside the round buttons opens the card.
- **Fixed in the filters:** -1 and 0.5 can be typed; a range the wrong way round says so; a pick its list no longer
  offers is dropped; Search Scope goes back to Cards when emptied; Colorless and a color don't go together; the arrow
  keys and Enter pick a name from the list.

## How it works

- `search/picks.ts`: the picks and the kept search. `search/engine.ts` counts cards as well as printings; the advice
  asks the worker for the count without each pick (`counts`).
- `FilterNote.tsx` shows the words of `filterNotes.ts`.
- `CardFormats.kt`: where a card can be played, from Scryfall's list and the formats' own copy rules.
- `CardLookup.kt`: a list's format, and a card with no paper printing.

## Checks

| Id | What | Where |
|---|---|---|
| F-0292-A | Which printing a + adds; the Compare bar's two buttons | `nothingMissing0292.test.tsx`, `deck-builder-0274.spec.ts` |
| F-0292-B | The search is as it was left | `nothingMissing0292.test.tsx`, `deck-builder-0274.spec.ts` |
| F-0292-C | How many cards fit, on 41 searches; what to take off | `engine.test.ts`, `nothingMissing0292.test.tsx` |
| F-0292-D | Where a card can be played | `CardFormatsTest`, `CardSearchTest` |
| F-0292-E | The filters' faults and notes, Turn Over and Rotate | `nothingMissing0292.test.tsx` |
| F-0292-F | A list's format, read and written; an online-only card | `CardSearchTest`, `decklists0278.test.tsx` |
| F-0292-G | The same 258 searches in the Windows app and in Arena over the whole card list (118,467 printings), 2026-12-26: the same printings, order, counts and choices in all of them | run once by hand; the test cards' run is `windows.test.ts` |
| F-0292-H | The same 300 decks against 23 formats in both apps, 2026-12-26: 298 checks the same; the other 2 hold an Attraction, which Arena rightly leaves out of the deck's size | run once by hand |
