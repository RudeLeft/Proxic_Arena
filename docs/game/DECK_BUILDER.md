# The Deck Builder

The page where a player searches every card and builds a deck. How a deck then gets into Deck Depot is in
`DECK_DEPOT.md`; the card list, the pictures and their limits are AGENTS CARD-001 and on, and
`docs/architecture/DECK_PACKAGE_AND_ART.md`. The code is in `frontend/src/builder`, the search in `frontend/src/search`.

## Searching

- The results change only when Search is pressed; the live counts beside every choice update at once. A count is
  always exactly what picking that choice would return: cards in Pictures, printings in List (owner's choice).
- Pictures shows one result per card, and a click opens every printing of it. List shows one row per printing
  (owner's choice).
- Every result can be reached by scrolling: no pages and no cap. Only the rows on screen are drawn, and they are read
  from the search worker as they come into view (owner's choice).
- Every card Scryfall has stays visible. One Arena can't play yet is marked "Can't be played yet", never hidden; the
  filter "Only Cards Arena Can Play" starts off (owner's choice).
- Arena's search must answer as the retired Windows Deck Builder's did, in results, order, counts and word lists:
  `frontend/src/search/windows.test.ts` checks it against that app's recorded answers. The differences made on purpose
  are listed at the top of `search/engine.ts`; add a new one there.
- The words a filter offers (types, subtypes, mechanics) come from Scryfall's catalogs, the Comprehensive Rules'
  supertypes and the card list itself. Never add one by hand.
- Names are found without accents, a two-faced card by either face, and a hybrid mana symbol counts once toward a
  minimum.
- In the List the Name column always stays; the other columns, their order and widths are kept with the account. The
  last search with its filters, and the card size, are kept only in that browser (owner's choice).

## Printings and pictures

- A printing with no picture is shown greyed and can't be added to a deck or printed. A card with no picture on any
  printing may sit in a working deck, but Put in Deck Depot and printing wait until one arrives, and the page says why
  (owner's choice).
- A player picks the picture of each token a deck brings, and Deck Depot and the game both show that pick (owner's
  choice).
- Compare holds two to seven exact printings in the order they were picked, and the picks last through new searches
  until Clear or leaving the page. Its window shows no names and no table of differences (owner's choice).
- When the card size changes, the top left card stays in place and the cards glide to their new places by transform
  only (owner's choice).

## Working decks

- A working deck saves itself about 2 seconds after the last change and when its tab or the page is left; a failed save
  is tried again by itself. The server refuses a save made from an older list than the one it holds, and Put in Deck
  Depot waits until the newest list is saved (owner's choice).
- Closing a deck's tab only puts the deck away and asks nothing. The open tabs are kept with the account, and a working
  deck is kept until its player deletes it (owner's choice). A player has at most 500 here and 500 in Deck Depot.
- A list that is pasted, uploaded or dropped always makes a new deck, so nothing already built is overwritten. Nothing
  is dropped quietly: every line that names no card, every section not read and every swapped printing is listed before
  the deck is made (owner's choice). A list is at most 20,000 characters and 600 lines.
- "Changes not in Deck Depot yet" counts, per printing with main deck and sideboard apart, the copies taken out and the
  copies put in, and shows the larger, so a swap counts once. It compares with what Put in Deck Depot would keep, so a
  sideboard that would be left out is no change. Only the Deck Builder says it: Deck Depot shows nothing about what is
  happening here (owner's choice).

## Deck stats

- The stats read the main deck only. A two-faced card counts as its front face, lands are left out of the mana curve,
  and draw odds are for going first: 7, 9 and 12 cards seen. A color is "light" when no card makes it or fewer cards
  make it than half its symbols (owner's choice).

## Formats

- A deck may be built for a format played elsewhere. That format's check only helps: it never stops Put in Deck Depot or
  a game, because Arena does not play that format.
- A Commander deck is held to all of Commander's rules, its commander's colors too: what breaks one stops Put in Deck
  Depot (owner's choice). The faults are listed once, in Commander Check at the bottom, never again under the gold button;
  a refused Put in Deck Depot opens it.
- Formats' names come only from `cards/Formats.kt`, and their deck rules only from `FormatCheck.RULES`, which the deck's
  check and the card's window both read. A format with no rule there has only its cards checked, and the page says so.

## Left out on purpose

The owner was asked about these and chose not to have them, so do not add them as if they were forgotten: a further
zoom on the close-up, a Fan Content or Scryfall notice, Undo, a list of the changes since Deck Depot, one file holding
every deck, and older copies of a deck.
