# 0149 — The Hall: leaderboard full width (top 5), the Records box below it, then the Badges

**Status:** **Approved by the owner 2026-12-04 (by prompt, after five rounds)**: canvas
`local/canvases/hall-records-below.html` (the real Hall on stack B with each change applied; the
injections are `local/canvases/hall-records-below-preview.cjs`). Follows specs 0134 and 0141. Bound
by spec 0132's **Phase 11 limits** (no new request, no extra avatars, no CSS `filter` on
medallions — `hallNoFilter.test.ts`).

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
