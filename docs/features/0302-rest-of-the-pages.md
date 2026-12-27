# 0302 — The rest of the pages: card search, styles, and four faults

**Status:** Built, released in 1.140.0 (2026-12-27). Approved by the owner 2026-12-27, by prompt ("Start, fewer questions"; Decisions 177 and 178). Phase 15, Epic 6, area 2:
card search, the frame around every page, and the styles outside the game screen.

**Rules:** Presentation only -- where code and styles live, and four faults of the pages; no Magic rule changes.

Phase 15 reorganizes; looks, words and flow stay as they are.

## A. Faults, fixed

1. The List's Rules Text heading filter finds words typed with punctuation or accents, as the main Rules Text filter does.
2. A card search that cannot start says "The card list could not be loaded", with Try Again. It said "Loading" for ever.
3. A Set Type its list no longer offers is dropped when the Search Scope changes, as spec 0292 says of every pick.
4. An address with a slash at its end is the same page to the header, the notices and the tab title.

## B. Card search, `search/engine.ts` in parts by job

Bit sets; fixed choices; the card index; filters; counts; word lists; results. `engine.ts` stays as the one object the worker
uses. Code is only moved. After that, on their own: a value's bit set is made only when it is picked, and the full results are
worked out only when a page of them is asked for.

## C. Styles, `shell/app.css` in one file a page folder

1. First the rules that never take effect are removed (208 lines there, 5 elsewhere).
2. Then the rest moves to `ui`, `cards`, `depot`, `lobby`, `admin`, `account`, `match`, `shell` and `builder`, each its own file.
   `shell/app.css` stays as the list that brings them in, in one fixed order, so there is still one built file and one order.
3. Every check that reads `app.css` reads all of them.

## D. Left as they are

They would change a look: a good notice's edge is one green on Sign In and another on the signed-in pages; your own seat in a
Lobby room has a gold edge written for it that never shows.

## What proves it

- A: each fault has a test that failed before its fix.
- B: the 258 searches recorded from the Windows app answer the same; the search measure before and after.
- C: pictures of every page before and after, also at 500, 700 and 1000 px wide, are the same to the pixel; each style check
  is shown to fail on a bad color put in a moved file.
- The page tests, type check, lint and document checks; the browser tests.
