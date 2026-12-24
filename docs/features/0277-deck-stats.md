# 0277 — Deck stats (Phase 13, P13-07)

**Status:** Approved to build (owner, 2026-12-24: "Keep going unless there is a question to ask me"), under the locked
Phase 13 paper (Decision 143). This spec is the paper's Step 7 (`PHASE_13_DECK_BUILDER_LOCKED.md`, "Step 7 — Deck
stats") with **Decision 153** (the owner's picks on Canvas 79) for the look. The canvas is
`local/notes/canvases/canvas-79-deck-stats/index.html`; its "for the builder" lines give sizes, and its example deck
("Rakdos Goblins", 60 real cards) gives numbers to check against. Built on specs 0274 (the page, the printings window's
frame) and 0275 (the deck column and its grouping). Spec numbers 0276 and Decision 152 belong to the test deep dive.

## What players see

Only administrators until Gate A.

- **A Deck stats button** in the results header, beside Pictures and List, when a deck is open (Q1 B). It opens a
  window 1600 x 900 in the middle of the page, over everything, in the printings window's frame: title "<deck name>:
  deck stats", closed with its X or Escape. The numbers are the deck's when the window opened.
- **The top line** (Q2 A): the deck's cards, average mana value and lands as three big numbers, and **Show a sample
  hand** at the right.
- **Three columns of 496** under it, all in view at 1920 x 1080 with no scrolling and no tabs (Q2 A). At 1920 x 947 the
  window fits the screen and only the draw odds rows scroll.
  - **Left: card types** (Creatures, Instants, Sorceries, Lands and the rest the Windows app names), each with its
    count, a bar and its share; the line "a two-faced card counts by its front face" names the deck's own two-faced
    card when it has one. Under it **mana symbols and sources** (Q4 A): a row per color the deck uses: symbols in
    costs, cards that make it, a gold ! when the color is light (fewer cards make it than half its symbols), and the
    line "N cards make mana" with the light colors named.
  - **Middle: the mana curve** (Q3 A): bars 0 to 7+, lands left out, the number on every bar, a Total / By type / By
    color switch (By type and By color stack the bar in colors with a legend that names each part and its total);
    "Average mana value 2.15 · the 20 lands are not counted" under it. Then **lands in the opening hand** (Q5 B): the
    average lands in seven and the chance of 2 to 4 as two big numbers, and a bar per land count 0 to 7 with its chance
    on top, 2 to 4 in gold; the line under it gives the chance of 0 or 1 land and of 5 or more.
  - **Right: draw odds** (Q6 A): one table of every main-deck card in the deck column's order: copies, chance in the
    opening seven, by turn 3, by turn 6; the note "Going first: 7, 9 and 12 cards seen."
- **The sample hand** (Q7 A): Show a sample hand replaces the stats in the same window with seven random cards from the
  main deck only, 200 wide, their pictures (the deck's picked printings, the words when a picture is missing, as spec
  0274 does), with **Back to stats**, **New hand** (seven new cards from a full shuffle) and **Draw a card** (the next
  card from the same shuffle, added to the row; the row wraps under itself once it passes the window's width).

## How it works

- **The numbers are the Windows app's.** Port `Proxic_Deck_Builder/mtgdb/deck/analysis.py` (read only): `classify_type`
  and `front_face` (types by front face), `color_pips` and `color_sources` (symbols and sources; sources from the card's
  produced mana), the curve and `curve_breakdown` (Total / By type / By color), `average_mana_value`, `_land_odds` /
  `opening_land_stats`, `hyper_at_least` / `hyper_between`, `card_draw_odds`, `sample_hand`. The light-color rule is
  the Windows app's.
- **In the browser, from the card file.** The stats are worked out on the page from the deck and the card file spec
  0273 made (no server round trip). If the card file lacks a field the stats need (mana cost, mana value, produced mana,
  type line), add it to the file the server builds, keep the file's size in mind (say how much it grew), and bump the
  file so browsers fetch it again.
- **Main deck only**, as the Windows app: the sideboard, side decks and brought cards are not counted. The sample hand
  is drawn from the main deck only.

## Checks

- **The numbers equal the Windows app's:** port its tests for `analysis.py` (in `Proxic_Deck_Builder/tests`, the ones
  that call `analyze_deck`, `card_draw_odds`, `opening_land_stats`, `curve_breakdown`) to vitest over the same lists, and
  add the canvas's Rakdos Goblins list: 26 creatures, 10 instants, 4 sorceries, 20 lands; curve 0/20/2/10/8; average
  2.15; red 44 symbols against 18 sources (light), black 12 against 12; 2.3 lands on average, 71.7% for 2 to 4, 24.7%
  for 0 or 1; Krenko, Mob Boss 22.1% / 28.0% / 36.3%.
- **Browser test, real clicks**, at 1920 x 1080 and 1920 x 947: open a seeded deck, press Deck stats, read the numbers
  players see (types, the curve's bar labels under each switch, the light color's mark, the land odds, one draw odds
  row); nothing cut, wrapped or overlapping; Show a sample hand shows seven cards all from the main deck (a seeded deck
  with a sideboard card that never appears), Draw a card makes eight, New hand makes seven again, Back to stats returns.
  It seeds its own made-up cards and cleans up, so it passes on CI's stack without the full card list.
- **Screenshots** at 1920 x 1080 into `local/notes/p0277-shots/`, compared by eye with the canvas: stats-window,
  curve-by-type, curve-by-color, sample-hand, sample-hand-eight-cards, stats-window-947.

## Not in this step

Format legality (the deck column's warnings already do it, Decision 151 Q4); stats for the sideboard; picking a card
for turn-by-turn odds (Q6 B and C were not picked).
