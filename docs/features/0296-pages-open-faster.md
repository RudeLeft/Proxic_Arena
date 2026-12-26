# 0296 — Pages open faster (Phase 13, exit gate)

**Status:** Built, released in 1.137.0 (2026-12-26). The Phase 13 exit gate asks for page loading to be measured again; the measuring found
two slowdowns that came in after Phase 11, and this spec takes them out. Nothing looks different.

## What was slow

- **A first visit on a slow connection.** The Inter font files (spec 0288) hold every alphabet: 226 KB before the
  sign-in page could be used. The everyday letters, cut from the same files, are 40 KB. A whole file loads only when a
  letter outside them is drawn.
- **Every signed-in page, on a refresh and a page's first visit.** React 19 (spec 0130) holds a page back until 300 ms after its empty
  place was drawn, so that a loading picture never flickers. Arena draws no loading picture. `lazyPage.tsx` draws a page as soon as its
  code is in.

## Checks

| Id | What | Where |
|---|---|---|
| F-0296-A | A page is drawn when its code is in, with no time passing; at once on a second visit | `lazyPage.test.tsx` |
| F-0296-B | A page whose code cannot be fetched shows the error screen, and Try Again fetches it | `lazyPage.test.tsx` |
| F-0296-D | An emoji in the Lobby's chat fetches no whole Inter file (Amendment 1) | `e2e/lobby.spec.ts`, the chat test |
| F-0296-E | Many flyers bob in step from the moment the board is drawn (Amendment 1) | `fixes0090.test.tsx`; `e2e/bench-scenes.spec.ts` F-0090-C |
| F-0296-C | The times, before and after | MEASURED |

## Measured (2026-12-26)

`node ci/measure.mjs loading`, 3 runs, the middle one, on this PC; milliseconds until the page can be used, before and
after:

| Page | Chromium, slow 4G, first visit | Chromium, slow 4G, reload | Chromium, local, reload | WebKit, slow 4G, first visit |
|---|---|---|---|---|
| Sign-in | 2,242 to 1,417 | 201 to 213 | 26 to 43 | 2,272 to 1,414 |
| Lobby | 3,810 to 3,093 | 709 to 563 | 342 to 89 | 3,776 to 3,084 |
| Hall | 3,491 to 2,660 | 710 to 442 | 345 to 109 | 3,656 to 2,718 |
| Deck Depot | 3,544 to 2,838 | 689 to 420 | 336 to 64 | 3,671 to 2,689 |
| Deck Builder | 37,503 to 36,517 | 1,271 to 1,010 | 702 to 529 | 37,043 to 36,210 |
| Account | 3,388 to 2,397 | 699 to 401 | 327 to 50 | 3,349 to 2,439 |
| Admin | 3,617 to 2,726 | 702 to 608 | 343 to 115 | 3,472 to 2,630 |

- **Other work ran on the PC during the second set.** The Deck Builder's first local visit read 771 before and 1,504
  after, so both builds were measured again in turn, 8 times each: 1,320 before and 1,193 after; reload 1,104 before and
  827 after. WebKit's visits from inside the app were measured
  again in turn on a quieter PC, 16 times each, twice: the Hall 324 and 440 before, 117 and 125 after; Deck Depot 255 and
  244 before, 198 and 203 after; Account 93 and 91 before, 105 and 114 after; Admin 70 and 76 before, 110 and 111 after.
  So two are faster and two are 12 to 40 slower.
- **Phase 11's targets not met:** a first visit on slow 4G (2,000) by every page but sign-in, the Deck Builder by far (its
  6.6 MB card file, spec 0273); its reload, slow 4G (900) and local (100); the Hall's and Admin's local reload (100), by 9 and 15.

## Amendment 1 (2026-12-26) — an emoji fetched a whole font

The whole Inter files named no letters, so a browser that met an emoji (the Lobby's chat has 😊 on every line) fetched one,
109 KB, and the emoji was not in it. They now name the letters they are for (not the heart: the red ❤️ of the
reactions fetched one too).

**Against 1.119.0, the release that closed Phase 12:** the page files of each release behind one local server, Chrome, slow
4G, a first visit, 5 runs in turn, the middle one, milliseconds until the page and its fonts are in:

| Page | 1.119.0 | As first built | With this amendment |
|---|---|---|---|
| Sign-in | 1,789 | 1,893 | 1,874 |
| Lobby | 3,068 | 3,897 | 2,987 |
| Hall | 3,490 | 2,431 | 2,422 |
| Deck Depot | 3,494 | 2,438 | 2,438 |
| Account | 2,521 | 2,424 | 2,429 |
| Admin | 2,620 | 2,523 | 2,501 |

This waits for the fonts too, so it reads higher than the table above.

**Flyers that stood still.** With more than 12 flyers on the table they bob in step on the page's clock, each with its own
offset. A board drawn sooner than a flyer's offset (up to 5 seconds) after the page loaded had a start ahead of the clock, so
that flyer stood still until the clock got there. Pages now draw sooner, so CI met it every time (F-0090-C). Before: 10 of 20
flyers still at 1.3 to 1.6 seconds; now none. Each start is counted from one bob earlier.

**The loading measure on a stack with no card list** (CI's) waited for a count that never comes; it now takes the page's
"The card list could not be loaded." as ready.
