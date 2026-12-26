# Nothing missing: the Windows Deck Builder against Arena's page (Phase 13, step 15)

**Signed by the owner 2026-12-26: "Signed: nothing is missing" (Decision 171).** The page as in 1.136.0.

| Result | Rules |
|---|---|
| On the page | 110 |
| Not needed in a browser | 221 |
| Dropped or left by the owner | 35 |
| All | 366 |

**Both apps, side by side.** The same 258 searches over all 118,467 printings: the same printings, order and counts. The
same 300 decks against 23 formats: 298 the same; the other 2 hold an Attraction, which the Windows app counted toward
the deck's size and Arena, by the Magic rules, does not. `server/...` is `server/src/test/kotlin/net/barnflix/proxic`.

## The 25 differences found

| Item | What | Windows app | Arena | Result | Shown by |
|---|---|---|---|---|---|
| 1 | The + on a picture | Adds exactly the printing you picked. | The + adds the printing you see. | On the page | Decision 169 Q1; `frontend/src/nothingMissing0292.test.tsx` |
| 2 | Your search when you come back | Opens as you left it. | The filters and results are as you left them, in the same browser. | On the page | Decision 169 Q4; `frontend/e2e/deck-builder-0274.spec.ts` |
| 3 | Adding straight to the sideboard | A button for each board. | Side + on a picture, and To Sideboard in the Compare bar. | On the page | Decision 169 Q2; `frontend/e2e/deck-builder-0274.spec.ts` |
| 4 | Several cards at once | Pick many, then add, move or remove them all. | Pick up to 7 cards, then Add 1 of Each or To Sideboard. In the deck you still work on 1 line at a time. | On the page | Decision 169 Q3; `frontend/src/nothingMissing0292.test.tsx` |
| 5 | A deck's format in a decklist | Written and read back. | Written and read back. | On the page | `server/.../cards/CardSearchTest.kt`; `frontend/src/decklists0278.test.tsx` |
| 6 | Digital-only cards in a decklist | Found by name. | Found by name. | On the page | `server/.../cards/CardSearchTest.kt` |
| 7 | Where a card can be played | A Legality button. | Listed in the card's window, with how many copies. | On the page | Decision 169 Q7; `server/.../deck/CardFormatsTest.kt` |
| 8 | Help on the filters | Point at a filter to read about it. | Point at a filter to read about it, and why a choice is faded. | On the page | Decision 169 Q6; `frontend/src/nothingMissing0292.test.tsx` |
| 9 | How many cards fit | A live total, and advice at 0. | "Search · 214 Cards", and at 0 which filter to take off. | On the page | Decision 169 Q5; `frontend/src/nothingMissing0292.test.tsx` |
| 10 | Typing -1 and 0.5 | Works. | Works. | On the page | `frontend/src/nothingMissing0292.test.tsx` |
| 11 | A range the wrong way round | Is named. | Is named. | On the page | `frontend/src/nothingMissing0292.test.tsx` |
| 12 | A token's picture | Put the token card you like in the deck. | Change Picture beside the token. A Tokens section in a pasted list is still skipped. | On the page | Decision 169 Q8; `server/.../deck/WorkingDeckCheckTest.kt` |
| 13 | The close-up | Rotate, Flip, and zooming in further. | Rotate and Turn Over. Zooming in further on part of a card is not there. | Left by the owner (Decision 171) |  |
| 14 | Search for a card from the deck | Right click, for 1 or several cards. | Change Printing shows every printing of 1 card. | Dropped or left by the owner | Decision 169, left as it is |
| 15 | Picks that no longer fit | Dropped. | Dropped. | On the page | `frontend/src/nothingMissing0292.test.tsx` |
| 16 | No Search Scope picked | Means Cards. | Goes back to Cards. | On the page | `frontend/src/nothingMissing0292.test.tsx` |
| 17 | Colorless beside a color | A color lets go of Colorless. | A color lets go of Colorless. | On the page | `frontend/src/nothingMissing0292.test.tsx` |
| 18 | The List's heading filters | More ways to filter each column. | Fewer choices; the filters on the left do the rest. | Dropped or left by the owner | Decision 169, left as it is |
| 19 | Long lists | Picked ones first, then the most cards; Select All. | ABC order. | Dropped or left by the owner | Decision 169 Q9 |
| 20 | Name suggestions by keyboard | Arrow keys and Enter. | Arrow keys, Enter and Escape. | On the page | `frontend/src/nothingMissing0292.test.tsx` |
| 21 | Older copies of a deck | The last 8, used when the file was damaged. | None; the server's own backups. | Dropped or left by the owner | Decision 169, left as it is |
| 22 | A "Searching" sign | Shown while it works. | None; a search is almost instant. | Dropped or left by the owner | Decision 169, left as it is |
| 23 | - on the last copy | Stops at 1. | Takes the card out. | Dropped or left by the owner | Decision 169, left as it is |
| 24 | A card whose printing matters | Swapped for one Arena has. | The page says so, and you pick. | Dropped or left by the owner | Decision 169, left as it is |
| 25 | Every deck in one file | One .json with all open decks. | One deck a file. | Dropped or left by the owner | Decision 169, left as it is |

## Search

| Id | What it does | Result | Shown by |
|---|---|---|---|
| SRCH-007 | The full number of matches is always shown | On the page | `frontend/e2e/deck-builder-0274.spec.ts` |
| SRCH-009 | Any, All, colors, numbers, language, format, rarity, types and sets mean what they meant | On the page | `frontend/src/search/windows.test.ts` (the same answers as the Windows app) |
| SRCH-034 | Everyday filters in view, the rest behind Advanced filters | On the page | `frontend/e2e/deck-builder-0274.spec.ts`; order in `frontend/src/BuilderFilters.tsx` |
| SRCH-021 | The filters keep their names: Mechanics, Card form, Search scope | On the page | `frontend/src/BuilderFilters.tsx` `Advanced` |
| SRCH-037 | None beside Any and All, to turn a filter around | On the page | `frontend/src/search/windows.test.ts` |
| SRCH-038 | Format: can be played, banned, or only 1 allowed | On the page | `frontend/e2e/deck-builder-0274.spec.ts`; `server/.../cards/CardSearchTest.kt` |
| SRCH-016 | Restricted cards count as playable | On the page | `frontend/src/search/windows.test.ts` |
| SRCH-036 | The Any/All/None choice looks the same everywhere | On the page | `frontend/src/BuilderFilters.tsx` `Mode` |
| SRCH-033 | Mana produced reads what a card can make; Colorless gives way to a color | On the page | item 17 |
| SRCH-039 | Mana color looks at color identity or the card's own colors | On the page | `frontend/src/search/windows.test.ts` |
| SRCH-040 | "Has multiple faces" comes from the card's real faces | On the page | `frontend/src/search/windows.test.ts` |
| SRCH-041 | A hybrid symbol counts once toward "At least" | On the page | `frontend/src/search/engine.test.ts` |
| SRCH-024 | Rules text words in any order, or a phrase in quotes | On the page | `frontend/src/search/windows.test.ts` |
| SRCH-052 | A two-faced card is found by either face | On the page | `frontend/src/search/engine.test.ts` |
| SRCH-053 | Names are found without accents or capitals | On the page | `frontend/src/search/engine.test.ts` |
| SRCH-054 | A phrase must stand on 1 face | On the page | `frontend/src/search/windows.test.ts` |
| SRCH-055 | Cards with no colors are read as colorless everywhere | On the page | `server/.../cards/CardRowTest.kt` |
| SRCH-050 | The number on a choice is what picking it gives | On the page | `frontend/src/search/engine.test.ts` |
| SRCH-019 | Clear puts every filter back | On the page | `frontend/src/BuilderFilters.tsx` `onClear`; it keeps the open deck's format (Decision 164 Q2) |
| SRCH-023 | Picks are listed on the button; Select All and Clear Selected | Dropped or left by the owner | item 19 |
| SRCH-027 | The choices come from the card list and refresh with it | On the page | `server/.../cards/CardSearchTest.kt` |
| SRCH-030 | Filters hold their place while loading | On the page | `frontend/src/DeckBuilderPage.tsx` `loading`: a loading bar, then all of them at once |
| SRCH-012 | The search comes back when the app opens again | On the page | item 2 |
| SRCH-015 | Numbers are checked, and a backwards range is named | On the page | item 10; item 11 |
| SRCH-022 | Picks that no longer exist in the scope are dropped | On the page | item 15 |
| SRCH-031 | A Search pressed too early runs by itself later | Dropped or left by the owner | item 22 |
| SRCH-032 | Helper words on the subtype and mechanics lists | On the page | item 8 |
| SRCH-035 | Each filter is explained when you point at it | On the page | item 8 |
| SRCH-045 | Live counts, the live total, and what to loosen at 0 | On the page | item 9 |
| SRCH-047 | A gold word while the app is working | Dropped or left by the owner | item 22 |
| SRCH-011 | Search for a deck card's other printings | Dropped or left by the owner | item 14 |
| SRCH-020 | Search for several deck cards at once | Dropped or left by the owner | item 14 |
| DATA-001 | The exact printing is kept in a deck and its list | On the page | `frontend/e2e/deck-builder-0278.spec.ts` |
| DATA-002 | Lists with only a set are read; every face is searchable | On the page | `server/.../cards/CardSearchTest.kt` |
| DATA-003 | Subtypes of 2 words stay whole | On the page | `frontend/src/search/engine.test.ts` |
| DATA-004 | Card types come from the real card list | On the page | `server/.../cards/CardSearchTest.kt` |
| DATA-005 | Supertypes come from the official rules | On the page | `server/.../cards/ComprehensiveRulesTest.kt` |
| DATA-006 | The 2 B.F.M. cards are both kept and read properly | On the page | `server/.../cards/CardRowTest.kt` (every search field against the Windows importer) |
| DATA-007 | A word is matched whole, never as a part of another | On the page | `frontend/src/search/windows.test.ts` |
| DATA-008 | Cards, Tokens, Emblems and Art Series; none picked means Cards | On the page | item 16 |
| DATA-009 | Formats, rarities and sets come from the card list | On the page | `server/.../cards/CardSearchTest.kt` |
| DATA-010 | Paper, Arena and MTGO printings | On the page | `frontend/src/search/windows.test.ts`; `frontend/src/BuilderFilters.tsx` `GAMES` |
| UI-008 | Suggestions work with the keyboard | On the page | item 20 |
| BEH-003 | Suggestions keep focus, keys and closing | On the page | item 20 |
| BEH-007 | Clicking away leaves a box and keeps what was typed | Not needed in a browser | A browser's text box does this by itself |
| BEH-008 | Taking away the last rules text tag leaves no empty strip | On the page | `frontend/src/BuilderFilters.tsx` `RulesText` |

## Results

| Id | What it does | Result | Shown by |
|---|---|---|---|
| SRCH-006 | Any number of results scrolls smoothly | On the page | `frontend/e2e/deck-builder-0274.spec.ts` |
| SRCH-008 | Sorting and heading filters work on every match | On the page | `frontend/src/listColumns.test.ts`; `frontend/e2e/deck-builder-0274.spec.ts` |
| SRCH-025 | No limit on results and no pages | On the page | `frontend/src/search/engine.ts` `results`; `frontend/src/BuilderResults.tsx` |
| SRCH-018 | Highlight several results and add them all, to either board, as the exact printing | On the page | item 1; item 3; item 4 |
| SRCH-043 | A highlighted range keeps the right rows | On the page | item 4 |
| SRCH-044 | Every heading filters by what its column shows | Dropped or left by the owner | item 18 |
| SRCH-046 | The Results Gallery | Dropped or left by the owner | Decision 142 Q2: the size slider replaces it (`frontend/e2e/deck-builder-0274.spec.ts`) |
| UI-015 | The Gallery's size slider | Dropped or left by the owner | Decision 142 Q2; the slider's own test is `frontend/src/cardSize.test.ts` |
| TBL-005 | Odd or old column settings are cleaned up | On the page | `server/.../deck/WorkingDeckApiTest.kt` (only columns there are) |
| TBL-006 | Cost stays first | On the page | `frontend/src/BuilderList.tsx`; Decision 163 Q3 |
| TBL-007 | Columns are kept; 1 Reset puts all of it back | On the page | `frontend/e2e/deck-builder-0274.spec.ts`; `frontend/src/ColumnsMenu.tsx` |
| TBL-010 | Clear this on 1 heading; Clear takes them all | On the page | `frontend/src/HeadingFilter.tsx`; `frontend/src/DeckBuilderPage.tsx` |
| TBL-012 | A printed * or +1 is not a number in a filter | On the page | `frontend/src/listColumns.test.ts` |

## Deck

| Id | What it does | Result | Shown by |
|---|---|---|---|
| DECK-001 | Exact printings, whole quantities, 2 boards | On the page | `server/.../deck/WorkingDecksTest.kt`; `frontend/e2e/deck-builder-0275.spec.ts` |
| DECK-006 | Copies are counted by card, whatever the printing; basic lands are free | On the page | `server/.../deck/WorkingDeckCheckTest.kt` |
| DUI-005 | The picked line stays picked while sorting and changing | Dropped or left by the owner | Decision 151 Q1: a line is worked on by pointing at it, nothing is highlighted |
| DUI-007 | Each board sorts and filters by column | Dropped or left by the owner | Decision 151 Q2: fixed groups, by mana value then name |
| DUI-013 | +, -, Remove and Move work on every highlighted line; - keeps the last copy | Dropped or left by the owner | item 4; item 23 |
| DUI-016 | The main deck and sideboard each show their count | On the page | `frontend/src/deckBuilder0272.test.tsx` |
| LAY-003 | Add Mainboard and Add Sideboard beside Search | On the page | item 3 |
| DECK-012 | Says which cards Arena cannot play | On the page | `server/.../deck/WorkingDeckCheckTest.kt`; `frontend/e2e/deck-builder-0272.spec.ts` |
| ARN-007 | A deck Arena would refuse cannot be put in | On the page | `frontend/e2e/deck-builder-0275.spec.ts` |
| ARN-008 | The sideboard goes only when a card uses it, and the page says so | On the page | `server/.../deck/WorkingDeckCheckTest.kt` |
| ARN-009 | 2 of a legendary card only warns | On the page | `frontend/e2e/deck-builder-0275.spec.ts` |
| ARN-010 | Shows the tokens the deck makes | On the page | `frontend/e2e/deck-builder-0275.spec.ts` (Brought with the deck, Decision 151 Q5) |
| ARN-011 | Always sends a printing Arena takes | Dropped or left by the owner | item 24 |
| ARN-013 | A token card in the deck gives that token its picture | On the page | item 12 |
| ARN-018 | Each printing keeps its own picture in a game | On the page | `server/.../deck/WorkingDecksTest.kt` |
| ARN-019 | Meld results and Specialize faces bring their pictures | On the page | `frontend/e2e/deck-builder-0275.spec.ts` |
| CMP-001 | Compared cards keep their order and exact printing | On the page | `frontend/src/compare.test.ts` |
| CMP-002 | 2 at least, 7 at most | On the page | `frontend/src/compare.test.ts` |
| CMP-008 | Pictures only, with their buttons, no names | On the page | `frontend/e2e/deck-builder-0274.spec.ts`; `frontend/src/BuilderCompare.tsx` |
| CMP-009 | No table of differences | On the page | `frontend/src/BuilderCompare.tsx` has none; Decision 160 keeps the rule |
| CMP-010 | Comparing is separate from anything else picked; Clear empties it | On the page | `frontend/e2e/deck-builder-0274.spec.ts` |
| CMP-011 | The window never scrolls, 1 or 2 rows | On the page | `frontend/e2e/deck-builder-0274.spec.ts` |
| CMP-012 | The least and most are said in the app's own look | On the page | `frontend/e2e/deck-builder-0274.spec.ts` |
| CMP-013 | Remove from the board the card came from | Dropped or left by the owner | Decision 160 Q4: Main and Side with - and + instead |
| CMP-014 | The same big pictures for a sample hand | On the page | `frontend/src/deckStats0277.test.tsx`; `frontend/e2e/deck-builder-0277.spec.ts` |
| CMP-015 | Add Mainboard and Add Sideboard under a compared card | Dropped or left by the owner | Decision 160 Q4: Main and Side with - and + instead |
| CMP-016 | An eighth card is refused where you can see it | On the page | `frontend/src/compare.test.ts`; `frontend/e2e/deck-builder-0274.spec.ts` |

## Saving

| Id | What it does | Result | Shown by |
|---|---|---|---|
| WSP-007 | 1 deck is always the open one | Not needed in a browser | The page may have no deck open; the first card added makes one (`frontend/src/DeckBuilderPage.tsx` `add`) |
| WSP-008 | Each open deck keeps its own state | On the page | `frontend/e2e/deck-builder-tabs.spec.ts`; column sorts are gone with Decision 151 Q2 |
| WSP-009 | Decks, printings, formats, tabs and the search are kept | On the page | item 2 |
| WSP-010 | Goes back to a saved copy when the file is damaged | Dropped or left by the owner | item 21 |
| WSP-011 | Keeps the last 8 copies | Dropped or left by the owner | item 21 |
| DUI-019 | A deck is never lost by closing it before it saved | On the page | `frontend/e2e/deck-builder-0272.spec.ts`; closing asks nothing (Decision 161) |
| ARN-014 | Goes straight to Deck Depot, no file; a name already used is handled | On the page | `frontend/e2e/deck-builder-0272.spec.ts` |

## Decklists

| Id | What it does | Result | Shown by |
|---|---|---|---|
| DECK-002 | Reads files from other programs, whatever their encoding | On the page | `frontend/src/decklists0278.test.tsx` |
| DECK-007 | Set tags, sections and the deck's format are kept | On the page | item 5 |
| DUI-010 | Open, paste and save a list; every open deck as .json | Dropped or left by the owner | item 25 |
| DUI-015 | A list is read against every card, whatever the filters say; tokens with a set come back | On the page | item 6; item 12 |
| PORT-005 | Files are read and written where the player says | Not needed in a browser | The browser's own upload and download do this |

## Printing

| Id | What it does | Result | Shown by |
|---|---|---|---|
| PRN-002 | Real card size, 9 to a page, a cutting gap, thin round borders | On the page | `server/.../deck/ProxyPdfTest.kt` |
| PRN-003 | A PDF is whole or not there | On the page | `server/.../deck/ProxyPrintsTest.kt` |
| PRN-005 | Main deck first, then the sideboard, every copy | On the page | `server/.../deck/WorkingDecksTest.kt`; `server/.../deck/ProxyPdfTest.kt` |
| PRN-006 | Good pictures are used again; broken or old ones are fetched again | On the page | `server/.../deck/ProxyPrintsTest.kt` |
| PRN-008 | Stopping leaves nothing behind | On the page | `server/.../deck/ProxyPrintsTest.kt` |
| PRN-011 | Print Deck is there to press | On the page | `frontend/e2e/deck-builder-0279.spec.ts` |

## Stats

| Id | What it does | Result | Shown by |
|---|---|---|---|
| DECK-003 | Types, mana, chances, curve and sample hands | On the page | `frontend/src/deckStats0277.test.tsx` |
| DECK-008 | The same sums as the Windows app; a two-faced card counts by its front | On the page | `frontend/src/deckStats0277.test.tsx` |
| DUI-002 | The curve in total, by type or by color; draw odds; sample hand | On the page | `frontend/e2e/deck-builder-0277.spec.ts` |
| DUI-008 | A sample hand is drawn from the main deck as it is now | On the page | `frontend/src/deckStats0277.test.tsx`; the window reads the deck as it opens (Decision 153 Q1) |
| DUI-012 | The hand as 7 big cards, copies shown apart | On the page | `frontend/e2e/deck-builder-0277.spec.ts` |
| LAY-009 | Deck stats under the card preview | Dropped or left by the owner | Decision 153 Q1: a window of its own |
| LAY-010 | Stats laid out plainly, in everyday words | On the page | `frontend/e2e/deck-builder-0277.spec.ts` (nothing cut); how it looks is the owner's to judge |

## Formats

| Id | What it does | Result | Shown by |
|---|---|---|---|
| DECK-004 | A deck is checked for size, sideboard, copies, banned and restricted cards | On the page | `server/.../deck/WorkingDeckCheckTest.kt` |
| DECK-011 | Commander, Brawl and Oathbreaker rules; an unknown format says it was not checked | On the page | `server/.../deck/WorkingDeckCheckTest.kt` |
| DUI-014 | 1 format per deck, picked from a list | On the page | `frontend/e2e/deck-builder-0274.spec.ts` |

## Pictures and data

| Id | What it does | Result | Shown by |
|---|---|---|---|
| IMG-008 | Sideways cards turned, both faces, and the card's formats | On the page | item 7 |
| IMG-011 | Gallery, Legality, Rotate and Zoom on a card | Left by the owner (Decision 171) | item 7; item 13 |
| ARN-004 | A missing picture is said and never hidden | On the page | `frontend/src/deckBuilder0272.test.tsx`; Decision 141 Q4 makes the deck wait for it |
| DBS-006 | The old card list stays until a whole new one is in | On the page | `server/.../cards/CardListUpdateTest.kt` |
| DBS-007 | Nothing is downloaded when nothing is new | On the page | `server/.../cards/CardListUpdateTest.kt` |
| DBS-008 | Leftover downloads are removed and the old list survives | On the page | `server/.../cards/CardListUpdateTest.kt` |
| DBS-013 | A missing list of card words is asked for again | On the page | `server/.../cards/CardListUpdateTest.kt` |
| DBS-016 | What was downloaded is recorded with the cards | On the page | `server/.../cards/CardListUpdateTest.kt` |
| DBS-017 | "Could not check" is never said as "nothing new" | On the page | `server/.../cards/CardListUpdateTest.kt` |
| DBS-018 | A failing source is tried on a schedule | On the page | `server/.../cards/CardListUpdateTest.kt` |
| DBS-019 | The update's words fit the reason; Update Database | On the page | `frontend/e2e/admin-cards.spec.ts`; `server/.../cards/CardListUpdateTest.kt` (Check now, for the administrator) |
| DBS-020 | Never says there are no cards while the list is only being swapped | On the page | `server/.../cards/CardListUpdateTest.kt` |
| DATA-012 | New kinds of card data are noticed | On the page | `.github/workflows/scryfall-weekly.yml`, `scripts/scryfall-weekly.py` |
| PORT-003 | A broken download never replaces good cards | On the page | `server/.../cards/CardListUpdateTest.kt` |
| VER-009 | A weekly look for new card words | On the page | `scripts/scryfall-weekly.py` (Decisions 140 Q16 and 145) |
| VER-013 | That look really runs against today's data | On the page | `.github/workflows/scryfall-weekly.yml` |
| VER-015 | The owner gets 1 message when it finds something | On the page | `scripts/scryfall-weekly.py --issue` |

## Window and look

| Id | What it does | Result | Shown by |
|---|---|---|---|
| LAY-001 | 3 columns of fixed width | Dropped or left by the owner | Decision 150 Q1: filters 480, deck 380, results the rest (540 and 440 since Decision 172) |
| LAY-004 | The compare bar under the deck's name | Dropped or left by the owner | Decision 160 Q2: along the bottom of Results |
| LAY-005 | Deck tabs, New Deck, columns, and a bar to drag between the boards | Dropped or left by the owner | Decision 151 Q3 folds the sideboard, so nothing is dragged; tabs and columns are in `frontend/e2e/deck-builder-tabs.spec.ts` and `frontend/e2e/deck-builder-0274.spec.ts` |
| LAY-011 | Search and Clear stay in view however many filters are open | On the page | `frontend/src/BuilderFilters.tsx` (the filters scroll above them); `frontend/e2e/deck-builder-0274.spec.ts` |
| UI-013 | Capitals on buttons and count headings | Dropped or left by the owner | Decision 166: Arena's own capitals |
| ARN-006 | 1 Export window for everything about sending | Dropped or left by the owner | Decision 168; Put in Deck Depot does the job |
| ARN-012 | Linking a computer by a code | Dropped or left by the owner | Decision 168 |
| ARN-001, ARN-002, ARN-003, ARN-005, ARN-015, ARN-016, ARN-017 | How the app packed and sent a deck to Arena | Dropped or left by the owner | Decision 168: sending from the Windows app is removed |
| CLR-001, CLR-002, CLR-003, CLR-004, CLR-005, CLR-006, CLR-007, CLR-008 | The app's own colors | Not needed in a browser | The page wears Arena's look (Decision 137 Q2); `frontend/src/oneStyle0132.test.ts` |
| TYP-001, TYP-002, TYP-003 | The app's own font | Dropped or left by the owner | Decision 165: Beleren and Inter; `frontend/src/typeScale.test.ts` |
| SIZ-001, SIZ-002, SIZ-003, SIZ-004 | Button and row sizes at 100%, 125% and 150% | Not needed in a browser | The browser scales the page; Arena has its own sizes |
| LAY-002, LAY-006, LAY-007, LAY-008 | Exact spacing of the old filter form | Not needed in a browser | The page was drawn anew and approved (Decision 150) |
| UI-011, UI-012, UI-014, UI-016, UI-017, IMG-012 | Small looks of the old windows | Not needed in a browser | Arena's own styles do this for every page |
| WIN-001, WIN-002, WIN-003, WIN-004, WIN-005, WIN-006, WIN-007, WIN-008, WIN-009, WIN-010, WIN-011, WIN-012, TBL-011 | Opening, sizing and moving Windows windows | Not needed in a browser | There is no Windows window: the browser does it |
| PORT-006 | Only 1 copy of the app runs | Not needed in a browser | 2 browser tabs are safe: an older save never overwrites a newer one (`server/.../deck/WorkingDecksTest.kt`) |

## How it is built

| Id | What it does | Result | Shown by |
|---|---|---|---|
| GOV-001, GOV-002, GOV-003, GOV-004, GOV-005, GOV-006, GOV-007 | How work on the Windows app is agreed | Not needed in a browser | Rules for its builders; Arena has its own |
| LAYER-001, LAYER-002, LAYER-003, LAYER-004, LAYER-005, LAYER-006 | Which code may use which | Not needed in a browser | About the Windows code only |
| NAM-001, NAM-002, NAM-003, NAM-004, NAM-005, NAM-006 | Naming its files | Not needed in a browser | About the Windows code only |
| CHG-001, CHG-002, CHG-003, CHG-004, CHG-005, CHG-006, CHG-007, CHG-008, CHG-009 | How a change is made to it | Not needed in a browser | Rules for its builders |
| DOC-001, DOC-002, DOC-003, DOC-004, DOC-005, DOC-006 | Which documents it has | Not needed in a browser | About its own repository |
| SRCH-001, SRCH-002, SRCH-003, SRCH-004, SRCH-005, SRCH-010, SRCH-013, SRCH-014, SRCH-017, SRCH-026, SRCH-028, SRCH-029, SRCH-042, SRCH-048, SRCH-049, SRCH-051 | How its search runs and stays fast | Not needed in a browser | The page has its own search, held to the same answers by `frontend/src/search/windows.test.ts` |
| DBI-001, DBI-002, DBI-003, DBI-004, DBI-005, DBI-006, DBI-007, DBI-008, DBI-009, DBI-010, DBI-011 | How its database is laid out | Not needed in a browser | Arena's server keeps the card list its own way |
| DBS-001, DBS-002, DBS-003, DBS-004, DBS-005, DBS-009, DBS-010, DBS-011, DBS-012, DBS-014, DBS-015 | How it downloads cards | Not needed in a browser | The server does it for everyone (`server/.../cards/CardListUpdateTest.kt`) |
| DATA-011 | Which words may be fixed in the code | Not needed in a browser | A rule for its builders |
| DECK-005, DECK-009, DECK-010 | Where its deck code lives | Not needed in a browser | About the Windows code only |
| DUI-001, DUI-003, DUI-004, DUI-006, DUI-009, DUI-011, DUI-017, DUI-018, DUI-020 | Where its deck screen code lives | Not needed in a browser | About the Windows code only |
| WSP-001, WSP-002, WSP-003, WSP-004, WSP-005, WSP-006, WSP-012, WSP-013, WSP-014, WSP-015 | How its save file is written | Not needed in a browser | Decks are saved on the server (`server/.../deck/WorkingDecksTest.kt`) |
| CMP-003, CMP-004, CMP-005, CMP-006, CMP-007 | Where its compare code lives | Not needed in a browser | About the Windows code only |
| IMG-001, IMG-002, IMG-003, IMG-004, IMG-005, IMG-006, IMG-007, IMG-009, IMG-010, IMG-013, IMG-014, IMG-015, IMG-016, IMG-017 | How it fetches and keeps pictures | Not needed in a browser | The server holds the pictures (`server/.../cards/PictureCopyTest.kt`) and the browser keeps them |
| PRN-001, PRN-004, PRN-007, PRN-009, PRN-010, PRN-012 | Where its print code lives | Not needed in a browser | About the Windows code only |
| BGJ-001, BGJ-002, BGJ-003, BGJ-004, BGJ-005, BGJ-006, DUR-001 | Its background work and leftover files | Not needed in a browser | About the Windows program only |
| TBL-001, TBL-002, TBL-003, TBL-004, TBL-008, TBL-009 | Where its table code lives | Not needed in a browser | About the Windows code only |
| UI-001, UI-002, UI-003, UI-004, UI-005, UI-006, UI-007, UI-009, UI-010 | Its shared buttons, boxes and lists | Not needed in a browser | Arena has its own shared parts |
| BEH-001, BEH-002, BEH-004, BEH-005, BEH-006 | Keeping it working while its look changes | Not needed in a browser | Rules for its builders |
| PORT-001, PORT-002, PORT-004, PORT-007 | Where it keeps its files and how it is packed | Not needed in a browser | Nothing is installed |
| BLD-001, BLD-002, BLD-003, BLD-004, BLD-005, BLD-006, BLD-007, BLD-008, BLD-009, BLD-010 | Building the Windows program | Not needed in a browser | Nothing is installed |
| VER-001, VER-002, VER-003, VER-004, VER-005, VER-006, VER-007, VER-008, VER-010, VER-011, VER-012, VER-014 | Testing the Windows program | Not needed in a browser | Arena has its own tests |
| REL-001, REL-002, REL-003, REL-004, REL-005, REL-006, REL-007, REL-008, REL-009 | Releasing the Windows program and its update banner | Not needed in a browser | The page is always the newest |
