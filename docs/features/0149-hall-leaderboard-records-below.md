# 0149 — The Hall: leaderboard full width (top 5), the Records box below it, then the Badges

**Status:** **Approved by the owner 2026-12-04 (by prompt, after five rounds)**: canvas
`local/canvases/hall-records-below.html` (the real Hall on stack B with each change applied; the
injections are `local/canvases/hall-records-below-preview.cjs`). Follows specs 0134 and 0141. Bound
by spec 0132's **Phase 11 limits** (no new request, no extra avatars, no CSS `filter` on
medallions — `hallNoFilter.test.ts`). *(2026-12-22, a documentation check: released in 1.84.0.)*

**Owner request and decisions** (2026-12-04, by prompt, verbatim where quoted):

1. "move the records, rivalries, etc below the leaderboard and stretch it horizontally. that way we
   have leaderboard, records box then badges".
2. "keep the box short. the boxes as displayed are way to wide": the Records box has a fixed
   height and scrolls inside; the record cards stay narrow (about today's width, ~270 px), so about
   six sit in a row at 1920 px, like the badge cards.
3. "the rival section at the bottom is really stretched out": **Your rival** becomes one compact,
   centred pill: "Your rival" label · You · 6 to 16 · Pat.
4. "the leaderboard can be shrunk a little. lets show top 5 the rest scroll": the leaderboard shows
   five rows; the rest scroll inside it (its header row stays put).
5. "have the columns dynamically size a little so the deck name doesnt get cut short": the
   leaderboard's columns size to their content, so a deck name shows in full; only a very long one
   ends in "…" (it must never push the other columns off the table).
6. "change December and January standings to reference the Season Number": the standings title
   reads **"Season 3 standings"** (seasons numbered as spec 0142: Oct 1, Nov 2, Dec-Jan 3,
   Feb-Mar 4, …).

## What the player sees

Pat opens the Hall at 1920 x 1080. The Belt and **Season 3 standings** sit at the top as today; under
them the **Leaderboard** runs the whole width, five players showing, the rest a scroll away inside
it, each favourite deck name whole. Just below starts the **Records** box (Records, Rivalries,
Latest, Past seasons): records six to a row, two rows showing, the rest scrolling inside; Latest's
games three to a row; at the bottom of the box a small centred "Your rival" pill. Then the Badges.

## Checks

The Hall's layout tests (`frontend/e2e/lobby.spec.ts` Hall tests and any "fits one screen" test)
move to the new order and sizes, measured on stack B and kept with the CI Linux font rule (numbers in
Barlow 700, Segoe text with ~20% spare or wrapping); unit tests for the season-number title; the
`hallNoFilter` guard stays green; screenshots of each change on the real app before handover;
Phase 11 loading measure for the Hall same-session A/B against the previous build.

## As built (2026-12-04)

Built as approved, from the preview's CSS and DOM move, as real rules:

- **Order** (`HallPage.tsx`): the first screen is the title row, the Belt and standings, then the
  leaderboard; the Records box (`Side`) is its own block after it, then the badge wall. The
  `.pa-hp-lower` two-column grid is gone. The page scrolls inside the window as it did to reach the
  wall; the window itself still never scrolls.
- **(1, 2) The Records box**: the whole width, 470 px tall on a desktop (min-width 1100 px), its
  tab body scrolling inside it. Record cards `repeat(auto-fill, minmax(270px, 1fr))`: six to a row
  at 1920, two rows showing. Rivalries, Latest and Past seasons cards
  `repeat(auto-fill, minmax(360px, 1fr))`: four to a row at 1920, as on the approved canvas (the
  "three to a row" above was an estimate; the canvas picture shows four). A narrow window keeps
  everything one column and the box its natural height.
- **(3) Your rival**: the label beside one centred pill (You · 6 to 16 · Pat), a rounded border,
  each side its full name. The two faces are the Hall's own (no new picture).
- **(4) Five rows**: `useFiveRows` sets the list's `max-height` to its header and first five body
  rows, measured (a row of badges may wrap, so not a fixed number), again whenever the table
  changes size; five rows or fewer, no limit. The header is `position: sticky`, so it stays put
  while the rest scroll under it.
- **(5) Columns**: `table-layout: auto` with no fixed widths (the `colgroup` and the `.pa-hp-c-*`
  widths are gone); a deck name is whole up to 340 px and only a longer one ends in "…"; the
  badges wrap before the table is pushed wider than its box.
- **(6) "Season N standings"**: the Hall answer already carried the season's number
  (`season.number`, from `Seasons.number`, tested in `HallSeasons0142Test` and `HallTest`), so
  there is no payload change; the title reads it. Past seasons' cards keep their months' names. *(2026-12-06, a documentation check: the title is "Season N Standings", in title case since spec 0151, 5fa363e6, `HallPage.tsx` `Podium`.)*

Phase 11 limits: no new request, no new picture, no CSS `filter` (`hallNoFilter.test.ts`
unchanged and green). Tests: `hall0149.test.tsx` (order, the title, five rows measured, the rival
pill, the CSS rules, no `!important` on the Hall), `hall0134.test.tsx` (the titles by number), and
`frontend/e2e/lobby.spec.ts` "spec 0149" (a served Hall with nine rows, 18 records and a rival:
the order and widths, five rows and the header staying put, every deck name whole but the very long
one with 12-letter names and the every-badge row, the box 470 px with six cards to a row, the pill)
plus the first Hall test's title by number.
