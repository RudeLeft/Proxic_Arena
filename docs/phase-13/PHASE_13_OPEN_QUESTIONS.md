# Phase 13 — open questions for the owner (ANSWERED)

**Status: ANSWERED 2026-12-23** (owner, by prompt, Canvas 70): every answer is in **Decision 140**
(`docs/decisions/DECISIONS.md`), which is the source; the paper (`PHASE_13_DECK_BUILDER_LOCKED.md`)
follows it. The questions are kept below as they were asked. Two answers went beyond the options
written here: question 5's answer (C, "Only inside the Deck Builder") replaced Decision 137 Q6, so
working decks live in the Deck Builder and Deck Depot shows only playable decks sent there with a
**Put in Deck Depot** button; questions 6 and 9 were asked reworded for that model. Question 11 was
answered C (no notice), question 17 B (no trial). **Question 15 was reopened by the owner after Decision 140 and settled
on Canvas 71 as Decision 141** (a printing with no picture is greyed and can't be picked for an Arena deck or a print
sheet; pasted lists swap it; no plain printed card; plus a one-time rebuild of every Depot deck).

---

## Before the paper is locked

**1. Who can use the page while it is being built?**
*Example:* the search part is finished but saving isn't yet. RudeLeft clicks around in it.
- A: everyone from the first release; unfinished parts simply aren't there yet.
- B (recommended): only you until Gate A (your core play-through), then everyone. The button is hidden
  from other players until then.

**2. Where are the live counts worked out?**
*Example:* Pat ticks Green, and the box beside Creature changes to "1,812".
- A (recommended): in Pat's browser. The page downloads the card list once (a few MB, again only after a
  card update) and every count after that is instant, like the Windows app, with no load on your server.
- B: on your server. Nothing to download, but every click waits for a trip to your server and back, and
  the server holds the card list in its memory beside the games (to be measured).

**3. When may the first picture fill run, and how much disk must stay free?**
*Example:* you and RudeLeft start a game at 8 pm while the fill is halfway through its 118,000 printings.
- A (recommended): all day at a gentle pace, always below games, so a game never slows; it takes as long
  as it takes (measured first; could be a few days).
- B: only at night (for example 1 am to 7 am): never near a game, but it takes several times longer.
- C: as fast as Scryfall's rules allow, all day: quickest, but more risk of slowing a game.
- And: the fill stops by itself, and tells you on the Admin page, if the Unraid share's free space falls
  under a floor. Recommended floor: 50 GB free.

**4. A printing whose picture isn't in the mirror yet** (during the first fill, or a brand-new card).
*Example:* the fill has reached the M sets; Pat looks at a Tarkir printing it hasn't fetched yet.
- A (recommended): the server fetches that one picture there and then (a short wait the first time),
  keeps it, and the fill skips it later.
- B: the card shows its name on its colour, as a picture-less card does in a game, until the fill gets
  there.

## Before saving is built (P13-03)

**5. Where are changes to a Depot deck kept before you press Save?**
*Example:* Pat opens "Red Burn" (12-4), swaps two cards, then closes the laptop without pressing Save.
- A (recommended): the changes are kept automatically as "Red Burn (changes not saved)", shown under the
  deck in Deck Depot. Red Burn itself, and its 12-4, stay as they were until Pat presses Save.
- B: every change goes straight into Red Burn as Pat works (no Save button needed, but the record
  restarts at the first change).

**6. Pressing Save while the deck is picked in a room, or being played.**
*Example:* Pat has Red Burn picked in a room with RudeLeft, waiting to start, and saves a change.
- A (recommended): the room keeps Red Burn, now with the new list; a game already running finishes with
  the old list.
- B: Save is not allowed while the deck is picked in a room or in a game ("Red Burn is picked in a room;
  save as a copy, or leave the room first").

**7. Which changes restart the record at 0-0?**
*Example:* Pat only renames Red Burn, or changes its icon, or swaps one sideboard card.
- A (recommended): only a change to the cards (main deck or sideboard) restarts it; a new name or icon
  keeps the record.
- B: only a change to the main deck restarts it; sideboard and name changes keep it.

**8. A deck someone shared with you.**
*Example:* RudeLeft opens Pat's shared "Red Burn" in the Deck Builder.
- A (recommended): RudeLeft can look at it and "Edit a copy", which makes his own deck; Pat's stays
  untouched.
- B: view only; to change it he must ask Pat.

**9. Drafts: names and how long they are kept.**
*Example:* Pat starts a draft called "Goblins" but already has a finished deck named "Goblins".
- Names (recommended): a draft may not take a name a deck of yours already has; the page suggests
  "Goblins 2".
- Kept (recommended): forever, until you delete it. Or: deleted after 90 days untouched, with a note in
  Deck Depot a week before.

## Before proxy printing is built (P13-09)

**10. What goes on the print sheet, and on what paper?**
*Example:* Pat prints Red Burn: 60 main-deck cards, 15 in the sideboard, and a deck that makes Goblin
tokens.
- Cards (recommended, as the Windows app): every main-deck copy, then the sideboard; both faces of a
  two-faced card. Option: also the tokens and Role sheets the deck makes; option: main deck only.
- Paper (recommended, as the Windows app): US Letter. Option: A4.

**11. The Fan Content notice.**
*Example:* a visitor opens the Deck Builder page.
- A (recommended): a one-line notice at the foot of the Deck Builder page ("Proxic Arena is unofficial
  Fan Content permitted under the Fan Content Policy. Not approved or endorsed by Wizards. Portions of
  the materials used are property of Wizards of the Coast."), with credit to Scryfall for card data and
  pictures. The exact words are copied from the policy page when it is added.
- B: on every page's foot.
- C: none (the site is private).

## Before the page is built (P13-05)

**12. Cards Arena can't play yet.**
*Example:* Pat searches "bolt"; two of the 43 cards (Boltfire, Tax Bolt) can't be played in Arena.
- A (recommended): shown, marked "Can't be played yet", plus a filter "Only cards Arena can play",
  off at first (Pat may be building to print proxies for play elsewhere).
- B: the same filter, on at first.
- C: shown and marked, no filter.

**13. Showing what you picked in a filter, without "+3".**
*Example:* Pat picks five subtypes: Goblin, Elf, Wizard, Shaman, Warrior. The Windows app shows
"Goblin, Elf +3"; your rule is to name every item.
- A (recommended): every pick named, wrapping onto more lines as needed.
- B: every pick as a small removable tag under the picker.

**14. Deck warnings while building.**
*Example:* Pat adds a fifth Lightning Bolt.
- A (recommended): a warning at once beside the deck ("5 Lightning Bolt: a deck can have at most 4"),
  and the full check again on Save.
- B: only on Save.

**15. A card Scryfall has no picture for** (about 160 printings in the October file).
*Example:* Pat adds an old promo with no scan.
- A (recommended): shown by its name on its colour, as a picture-less card already is in a game; the
  print sheet prints a plain card with its name, cost, type and rules text.
- B: the same on the page; left off the print sheet, with a note saying which cards were left off.

## Near the end (P13-10 to P13-16)

**16. The weekly check for new Scryfall values** (new card layouts, legality words, subtypes).
*Example:* a new set brings a new kind of two-faced card.
- A (recommended): Arena's CI checks weekly and opens one GitHub issue that emails you, as the Windows
  app's check does today; it moves to Arena when the Windows app retires.
- B: no check; a new kind of card is found when someone notices it.

**17. How long you use the page in place of the Windows app before retiring it.**
*Example:* Gate A is passed and the extras are done.
- A (recommended): two weeks of building and printing only on the page, then the "nothing missing"
  checklist.
- B: no trial; retire as soon as the checklist is signed.

**18. The order of the extras.**
*Example:* after Gate A, which comes first?
- Recommended: comparison, then deck tabs, then the Results Gallery, then list columns (the order you
  listed them).

**19. What retirement removes, and when.**
*Example:* the Windows app is retired; RudeLeft still has it installed and linked.
- A (recommended): one release removes everything at once: the device link, the Account page's
  "Deck Builder computers" panel, the Admin Computers tab, sending from the Windows app, and Deck
  Depot's "Get the newest Deck Builder" box. Decks already sent keep working.
- B: sending keeps working for one more month after the page is everyone's, with a note in the Windows
  app's update banner (made in that app's own session), then the same removal.
