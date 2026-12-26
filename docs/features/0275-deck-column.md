# 0275 — Building the deck: the deck column, checks, tokens (Phase 13, P13-06)

**Status:** Built, released in 1.125.0 (2026-12-24; departures below). Approved to build (owner, 2026-12-24: "Keep going
unless there is a question to ask me"), under the locked
Phase 13 paper (Decision 143). This spec is the paper's Step 6 (`PHASE_13_DECK_BUILDER_LOCKED.md`, "Step 6 — Building
the deck") with **Decision 151** (the owner's picks on Canvas 78) for the look, and Decisions 140 Q14 (checks at once,
again on Put in Deck Depot), 141 and 142 (no Undo). The canvas is
`local/notes/canvases/canvas-78-deck-column/index.html`; its "for the builder" lines give sizes. Built on spec 0274 (the
page and its 380-wide deck column), 0272 (working decks, autosave, Put in Deck Depot) and 0273 (the card file).

*(2026-12-26, a documentation check: changed since: open to every player, spec 0282; the "Your decks" bar became tabs, 0284;
`/api/deck-rules` went, 0291; the column is 440 wide, 0297.)*

## What players see

Only administrators until Gate A.

- **The top of the column never moves** (Q6 A): the deck's name (click to rename), the "Saved" line, the "changed since"
  line, Put in Deck Depot, and the warnings under it.
- **The main deck list** scrolls inside the column under the top; the heading of the group in view stays at the top of
  the list (Q6 A). "Main deck" with its count ("60", or "58 of 60" in red while it is short).
- **Groups** (Q2 A): Deck Depot's own groups, Creatures, Spells, Lands, in that order, each heading with its count;
  inside a group by mana value, then name. Use the same grouping code as Deck Depot (`decks.ts`), not a copy.
- **A line** (Q1 A): number, name and mana cost (Arena's mana symbols), 32 high. Pointing at a line puts five 28-pixel
  buttons where the cost was, each named when pointed at: **−**, **+**, **Move to sideboard** (in the sideboard: **Move
  to main deck**), **Change printing** (opens Decision 150's printings window for that line; the picked printing
  replaces the line's), **Remove**. While pointing, the line's card picture (its printing) shows to the left of the
  column, over the results, top level with the line, kept inside the page. A long name fades at its end while the
  buttons show.
- **The sideboard and side decks** (Q3 C): folded bars pinned at the bottom of the column, each with its name and count
  ("Sideboard 7", "Attraction deck 10", "Contraption deck"), shown only when the deck has one (the sideboard bar always,
  so cards can be moved there). A click opens one over the lower part of the list, with the same lines and buttons;
  a click on its bar closes it. The sideboard keeps Arena's note "Sideboard left out: nothing in this deck uses it."
  when that is so (the sender's own words, `SideboardUse.kt`).
- **Brought with the deck** (Q5 C): a third folded bar beside them, "Brought with the deck 8", shown when the deck
  brings anything. Opened: one line each for the tokens, Role sheets, meld results and Specialize faces the deck needs,
  each with what brings it ("Token creature, from Krenko, Mob Boss"; "Meld result of Bruna and Gisela"; "Specialize face
  of Lae'zel"), and the Windows app's note under them ("Token cards go along for their pictures only. They don't count
  toward the deck's size."). Worked out on the server from the card list's related parts, as the Windows app's
  `deck/arena_tokens.py` and `arena_check.py` do (porting allowed; the Windows folder is read only). They are brought
  automatically on Put in Deck Depot with their pictures.
- **Warnings** (Q4 A), shown at once as Pat builds, read from Arena's own deck rules (the engine's deck rules
  document, the same source as the import's check and `/api/deck-rules`), in the import's words: size (60 to 100),
  copies (at most 4; basic lands unlimited), sideboard at most 15, side decks (Contraptions 15, Attractions 10 or
  more), cards Arena can't play yet, printings that matter, and more than one copy of a legendary permanent (a
  warning only, the Windows app's ARN-009 wording). Listed right under Put in Deck Depot: a red X before each reason
  that stops the deck, a gold ! before one that only warns. Each line a warning is about gets the same mark beside
  its cost. After a refused Put in Deck Depot only the "was not put" line (Decision 149) is added above the same list.
- No Undo (Decision 142).

## Checks

- **The page's warnings and the server's refusals agree** on a fixed set of decks (one source of rules): a test runs
  each deck through the page's check and the server's Put in Deck Depot check and compares the reasons word for word.
- Browser tests, real clicks (the paper's): a 101-card deck shows the size warning at once, and Put in Deck Depot
  refuses it with the same reason, leaving it in the builder; five Lightning Bolts warns with the red mark on its
  line; two copies of a legendary creature shows the gold warning and does not stop the deck; a Brisela piece brings
  Brisela; a Role maker brings its Role sheet; a Specialize card brings its five faces (whatever the test card file
  holds for these, or the CI stack's seeded card data). Also: −, +, Move to sideboard and back, Change printing,
  Remove, each saved ("Saved"); the sideboard bar opens and closes; a 100-card deck scrolls with the top fixed and
  the group heading staying.
- Measured nothing cut, wrapped or overlapping at 1920 x 1080 and 1920 x 947.
- Screenshots at 1920 x 1080 to `local/notes/p0275-shots/`, compared by eye with Canvas 78's picked options: a line
  pointed at with its picture, the groups, warnings with marks, a refused deck, the sideboard bar open, Brought with
  the deck open, a 100-card deck scrolled, and 1920 x 947.

## Not in this spec

Stats (step 7), decklists in and out (step 8), proxy printing (step 9), the extras, format checks (step 14).

## Departures (as built)

- **One check, on the server.** The page's warnings come from `POST /api/working-decks/check` (`WorkingDeckCheck`),
  the same code Put in Deck Depot runs first; the page holds no copy of the rules. Put in Deck Depot now refuses with
  every stop the rules document finds (size, copies, sideboard, side decks, cards Arena can't play, printings that
  matter) instead of only the "certain" ones; it still asks the engine when they pass, and falls back to the old
  check when the rules document is not there.
- **A line's group, mana cost and "legendary"** come from the card list's type line (deck building only); the stops
  come only from the engine's document. A card the card list does not hold sits in Spells.
- **Ordinary tokens are brought too** (the spec's "tokens"; the Windows app brought only Roles, meld results and
  Specialize faces). "Meld result of" and "Specialize face of" name the cards by the part before the comma, as the
  spec's examples do. An Update keeps the deck's own token cards and adds the brought ones it lacks.
- **"Your decks" folds** to a 42-high bar at the top of the deck column while a deck is open (Canvas 78 has no deck
  list; the list would otherwise push the top and the list down); a click opens it over the column. With no deck open
  it is the open list, as before.
- **The warnings list** scrolls inside the top past 220 pixels, so a deck with many reasons keeps its list on screen.
- **A line's buttons are named** by a tip drawn above the button on pointing (no browser tooltip).

