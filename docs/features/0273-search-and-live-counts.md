# 0273 — Search and the live counts (Phase 13, P13-04)

**Status:** Approved to build (owner, 2026-12-24: "Keep going unless there is a question to ask me"), under the locked
Phase 13 paper (Decision 143). This spec is the paper's Step 4 (`PHASE_13_DECK_BUILDER_LOCKED.md`, "Step 4 — Search
and the live counts") with Decision 140 Q2 (counts worked out in the player's browser), Q12 (cards Arena can't play are
shown and marked; an "Only cards Arena can play" filter that starts off) and Q13 (each pick a removable tag). The
speed pass marks are the owner's (by prompt, 2026-12-23). Built side by side with spec 0272 (the plan's
"After P13-01" note: they touch different parts).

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
