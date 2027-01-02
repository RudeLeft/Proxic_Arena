# Screen standards

How the game screen and the pages look and behave. **This file is the authority.** The owner approved every numbered
item, so none may change without asking. Under each "More rules" list, the owner's own choices are marked
"(owner's choice)"; the rest are technical rules that must hold too.

`AGENTS.md` and `docs/register/compliance-matrix.json` cite these as "Standard 5 item 9": never renumber a Standard or an
item. An item that goes keeps its number with one line.

Fonts and sizes are in `FONTS.md`, capital letters in `CAPITALS.md`, wording in `docs/game/PLAYER_WORDS.md`. A button or
window title quoted below in small letters is drawn in main words: "Keep This Hand?".

| Standard | About | AGENTS rule |
|---|---|---|
| 1 | Layers and input | UI-009 |
| 2 | The look of the game screen | UI-006, UI-008, UI-010, UI-015 to UI-020 |
| 3 | Messages and words | UI-011 |
| 4 | Clicks and choices | UI-012 |
| 5 | Casting a card and the stack | UI-013 |
| 6 | Card information | UI-014 |
| 7 | Pages | |

## Standard 1 — Battlefield layers and input

1. **One list, same tree.** Every layer number on the game screen is a name from one list, `layers.ts`, which also writes
   the CSS custom properties (`--layer-...`). The screen's tree stays flat: no new stacking context on any card, no
   bands. `ci/look/check-layers.mjs` fails the build on a game-screen `z-index` or `zIndex` that is not a name from the
   list.
2. **The list** (bottom to top, as `layers.ts` has it): table, rail, cards, table light, raised cards, stack, pile fans,
   hand, arrows, flights and effects, player marks, rail pop-outs, casting, notices, prompts, replay, report windows,
   decision windows, game-state windows (result, pause, away), gear, chat, close-ups, loading, dev-only. Marks on a card
   are part of the card.
3. **Where the special pieces go:** the aiming ribbon and the settled arrows are one drawing on one level. What opens from
   a plate (status list, watching list, "This turn" list, known cards, dungeon map) is drawn through a portal, above
   cards, arrows and the stack. The pause and result windows share the away window's level. The turn sweep and the
   "nothing to do" note are on the notices' level. The Report dialog is on the close-ups' level. No unused layer number
   stays in the code.
4. **The arrow place:** one arrow drawing, never changing level between aiming and settled. It is over the table's cards,
   the stack, pile fans and hand, and under windows, prompts, pop-outs and the casting card. A card never hides an arrow.
   Arrows still route round the stack. **A window wins over an arrow**; Peek shows the arrow through it.
5. **The chat stays on top,** docked or floating, above every game window including decision windows. Only close-ups and
   loading are above it. It is a communication tool outside the game; players move or close it. **Its button** is
   "Chat & Log", beside List choices, in the small buttons' look, with the unread count in gold.
6. **Input:** arrows, table light, flights and effects, player marks, notices and the replay never take the pointer.
   Windows, cards and pop-outs take it on their own shapes. A required decision is never covered below the close-ups
   except by a game-state window. A window faded by Peek takes no clicks. A stack card under its own flight takes none
   until it lands. The reading card's click goes to its own card.
7. **One key, one owner.** Escape closes only the top-most thing, in this order: close-up, game menu, plate pop-out,
   action pop-up, cancel a target or payment, unselect attackers. Space: typing in chat, then "resolve now", then Peek.
   Enter: the Concede or Abandon question, then the game's window. Concede and Abandon ask in the normal game window
   beside the gear; there Escape, Enter and the gold "Keep playing" all keep playing. Once turn 1 has begun, Abandon Game asks the other player in a window on
   the away window's level, answered before anything else on the table; Escape and Enter there keep playing (Decision 186).
8. **Behind the scenes:** Tab stays inside an open window. A pointed-at attacker that leaves combat lets go. Marks end in
   their own time. The window helpers are written once, and so is the card lookup every window and the game screen share.
   `/dev/board` loads the game's own style sheet. **Redraws:** a part is drawn for a card only when it shows something,
   and nothing redraws when nothing changed.
9. **Protections:** work on layers never touches `layout()` or a card's transform, and is measured for redraws and
   loading before and after. Check it on the real screen from both seats, and with a targeted jump check on the Lab
   scenarios that open a status list, aim a spell, fight and venture. The real-screen check covers: an arrow over a
   battlefield, stack, hand and fan card; the ribbon before and after the click; arrows past the plates while a dungeon
   map steps; the target sign on a battlefield and a pile-fan card; a card leaving under or over arrows; marks on and
   beside a card; arrows under every window and pop-out; the arrows during a replay.
10. **Not changed by this standard:** the arrows' and pay marks' looks and timing, the away window, the casting card, the
    gear above wide windows, and the result window closing any open report and standing above it.

### More rules of this standard

- The floating game chat never covers your hand or the column with the act button: the chat moves, never the table. In
  its own browser window it is still drawn by the game page, so it closes when that page is refreshed or left (owner's
  choice).
- The loading screen never holds the table up. It shows only when loading takes longer than 0.4 s, the table is drawn
  under its ending at once, and it ends on a timer, not on animation frames, because a tab in the background draws no
  frames.
- A click outside a list, which closes it, does nothing else: it never also plays or picks the card under it (owner's
  choice). "Closing things" below has the rest.
- **Closing things** (owner's choice, Decision 203), on the pages and in the game:
  - **One ×** (`ui/WindowClose.tsx`): a square with 8 px corners, a 1 px edge and its cross in the middle. 36, 12 px in
    from its window's top right corner; 28 (`small`) on notices, the chat and deck tabs. The card close-up on the pages
    has it beside the card's top right corner.
  - **An × to look, a word to answer.** A window you only look at has the × and no word. A window that asks you to do
    something has Cancel at the left of its gold button, and no ×. The game's report column keeps its Close button.
  - **Escape** closes what is on top. In a window with something typed it asks first (`useKeepsTyping.tsx`: "Throw Away
    Your List?"). "You're Out", "Connection Dropped" and "Away" take it as their safe button. Notices, the chat and the
    report column stay until they are closed.
  - **A click outside** closes windows you only look at, menus, choosers and renaming, and the 2 lists you open yourself
    (a card's own abilities, List Choices). It never closes a window that asks, in the game or on a page.
  - **The words** are in `docs/game/PLAYER_WORDS.md`. **A bin** deletes or removes; an × never deletes.
  - `frontend/src/testing/closing.test.tsx` refuses a second × style, and `window-margins.spec.ts` measures each one.
- The rail (`.gs-rail`) is scaled with a transform, so it is its own stacking context: a layer number set inside it only
  orders things inside the rail and can never lift a piece over the cards. That is why everything that opens from a
  plate goes through the portal (`PopOut.tsx`).
- An open question window never blocks the table: cards, hand and plates stay clickable, because many questions are
  answered there. Only the Tab key is held inside the window; do not make the table inert. The one exception is the
  other player's request to end the game, which is answered first (Decision 186).

## Standard 2 — The look of the game screen

1. **One window family.** Every game window, the close-up and the game menu included, has the same frame: green surface
   `#121a17`, 1 px `#3a4a42` edge, 12 px corners, the thin gold inner line, the same shadow.
2. **One WHO line,** the same size, weight and gold in questions and reports. Titles are in the card face and one size in
   every window, the close-up included.
3. **One button set.** One main button (the window gold), one second button (outlined gold), one
   "unavailable" look.
4. **One colour, one meaning:**

   | Colour | Means | On |
   |---|---|---|
   | Gold | You can click or choose it | Choosable and playable cards, the act button, a window's main answer, your aim and your target corners and number banner (dark blue, gold trim), "Your turn" and the step now |
   | Orange | Attack and damage | The attack sword, attacker glow, the attacking emblem (a steel sword with orange enamel), the attacked life circle, damage numbers, the act button while choosing attackers, any side button with a sword |
   | Blue | Block | The block chain, a block line where a blocker is not in line, the blocking emblem (a steel shield with blue enamel), the blocker's glow, the act button while choosing blockers, any side button with a shield. Paying from the hand never borrows it |
   | Dark red | The other player's | Their aim, the corners round what their stack item aims at, their stack card's edge, the ring while they choose, their source lit on the table. Their words are a lighter red that reads on a dark window |
   | Dark violet | Something you lose | Picked to discard or sacrifice, the Discard act button, the can't / must sigil rims, a nearly empty library (3 or fewer: a light violet edge and number), an empty library (the full violet) |
   | Green | Gains and growth | Life gained, +1/+1, power and toughness up, a player back |
   | Ice | Protection | Shield, ward, prevented damage, phased out |
   | White ring + dark halo | Keyboard focus only | Whatever the Tab key reaches: cards, the act button, window buttons, options, menu rows, chat. Never colour alone |

   Hover, count bubbles and other non-meanings are never gold; count bubbles are one light bubble with dark figures. No
   red on the combat act buttons: dark red is the other player's.

   **The Tab order:** Tab and Shift+Tab move through the table's cards in the order they stand on screen, row by row from
   the top, left to right in a row (`tabOrder.ts`), then on to what follows the table; never in the order the cards came
   into play.
5. **One named colour list.** Every game-screen colour is a name from `colours.ts`; `ci/look/check-colours.mjs` fails the
   build on a loose colour.
6. **One of each:** one number bubble, one way to draw close, corners from a short list (2, 4, 8 or 12 px, or round), and
   only the fonts and sizes of `FONTS.md`, whose check reads `battlefield.css` and `font:` shorthands too.
7. **Kept:** the medallion faces, Peek and "or hold Space", the bubble pointer, the picture sizes (AGENTS UI-008), the
   card-type frame colours, counters' colour plus symbol, match speed and reduced motion.
8. **Elsewhere:** the sigils are Standard 6; where windows point is Standard 4.
9. **The game screen grows as one.** Windows, words and the corner buttons grow with the screen by screen height / 1080,
   as the board and side rail do: 3840x2160 at 100% looks like 1920x1080 twice as big (AGENTS UI-006).
10. **Every look value has one shared name** (AGENTS UI-015). Shadows, times, easing curves, spacing, corner radii,
    opacity, font weights, line heights and border widths are named by value in `look-tokens.css` (`--space-8`,
    `--radius-round`, `--o-60`, `--weight-700`, `--lh-1-15`, `--border-1`). The code reads the same list through
    `lookValues.ts`, which is written from it, never by hand. Close values stay separate names until the owner merges
    them. Lengths that follow the card stay proportions. The three mana looks and the painted tiles stay. Moving a value
    onto a name changes nothing visible.
11. **One window shell** (AGENTS UI-016). Every game window is drawn by `WindowShell` (`GameWindow.tsx`): the frame (one
    of `FRAMES`), the WHO line and title, Peek, Tab held inside, Escape, a close-up's click-away and the placement beside
    its card are written once. Every window button is `WindowButton`. The game menu is a menu, not a window.
    `ci/look/check-windows.mjs` checks it.
12. **One note** (AGENTS UI-017). A control explains itself with the game's own note, never the browser's grey tooltip:
    no `title` on the game screen.
    - A control carries its title and line (`noteAttrs`); the screen's one `ControlNotes` (`ControlNote.tsx`) draws the
      sigils' note beside it on pointing and on the Tab key's focus, not a click's and not a touch. Its layer is
      `LEVEL.note`, over windows and the chat. `ci/look/check-notes.mjs` checks it.
    - A control that is only a picture is named by its note; there is no screen-reader name (AGENTS TEST-014). Every ×
      says "Close". The companion card on the plate and the game's report coin have the note too.
    - **A card drawn only as its picture names itself:** a card in a choice list, a whole card on the stack, an
      opening-hand card and the pile viewer's cards carry the note with the card's name. None where the name is written
      beside the picture. The note is on the button that holds the card, so Tab shows it too.
    - The card being cast and the ability being paid for have none: the pointer passes through them. A choice drawn only
      in mana symbols needs none: the symbols are its words.
    - Every hover note has the windows' 12 px corners.
    - **A note about the card it points at** (choice lists, the opening hand, the pile viewer, the library top, the
      stack) looks like the trigger popup: the side column's box with a heading, the name in its owner's colour and a
      pointer 8 px clear of the card. It stands beside the card toward the table, at the side column's scale, never over
      the card, the side column or the Next label (`cardNoteAttrs`, `CardNote`, `cardNotePlace`). Other notes keep the
      sigils' look.
13. **One button look, in the game, the game chat and the pages:** the game's gold, 8 px corners, the white focus ring
    with its dark halo, the outlined second button, its letter spacing. The page family (`pa-btn` in `shell/base.css`)
    reads the game's own names (`look-tokens.css`, `colours.ts`); the game chat's buttons are the game's `gs-win-btn`.
    The pages keep their own two button sizes, 40 px and 32 px.
    - A window button is `main` (gold) or `second` (outlined, the default). The decline button (Escape's) is the second
      look with its `decline` flag, not a third look. The gold button stays gold when pointed at; the pages' hover rule
      never reaches the game's window buttons and tiles.
    - One soft tint means "this one is on" (`gs-btn-on`), never solid gold: the open pile tab, the card and dice filter
      chips.
    - The outlined button: List choices, Stop, Switch sides, the card pop-up's Look closer, the gear, the
      number dial's − and +, the chat's head buttons (round where they are round) and "Jump to latest" (small).
    - The opening-hand button follows the main button's rule.
14. **The plate's lines:** a name, and under it the "This turn" button. One click opens the turn's list, which stays until
    the button, a click elsewhere or Escape. "Dropped" or "Away 12 min" takes its place while the game is paused. A long
    name shrinks and is never cut. The plate shows a plain picture and no hand count; pointing at the picture says who it
    is, their place in the Hall of Champions and the Belt. Nothing on it overlaps, with Bigger text too
    (`plate-lines.spec.ts`).
15. **Faint small words** use the smallest lift that passes 4.5 to 1: the colour `quiet` in `colours.ts`, for passed and
    skipped steps, zero counts, the waiting button's second line and the chat's step lines (`look.test.ts`).
16. **Coolness:** Rainbow Dash's coolness is a Coolness row on the plate, its number "60%", for both players; its note
    says what it means. It is the player's, so it stays when she leaves.
17. **The pages:**
    - **Asking first:** Sign out everywhere, Make admin, Disable account, Remove email settings, and Close room when
      somebody else is in it. "No" comes first and says what you keep; "yes" comes last and says what it does, red when
      risky, gold when not. One piece, `Ask.tsx`. The game's Concede window keeps its own look.
    - **Emails:** every email in one look, dark words on the gold button, a darker bottom line (`EmailFrame`,
      `EmailLookTest`).
    - **Every page matches:** the error page and the sign-in titles have the same look. A tab is named page first ("Deck
      Depot - Proxic Arena", `tabTitle.ts`). There is no Server check page: Admin's Server and Checks has the checks.
      Admin is no option for a player: its address lands in the Lobby, with no notice.
    - **The chosen one** is a softly gold button, `.pa-choice`, on every page, with one keyboard ring, one drop-down
      arrow, readable faint words and one title lettering.
    - **A waiting email change** has one line until it is confirmed or runs out. **The room's orange line** keeps the
      box's margin.
    - **In place, one close, one arrow:** Remove a player and "You need a room" are asked in place with `Ask.tsx`, and
      Admin's Invite someone shows in place under its title; no page has a floating box for these. Every page draws one
      drop-down arrow (`DropArrow`), and closes as "Closing things" below says.
18. **The damage that kills:** while Zilortha is out, a creature of yours whose power and toughness differ shows its true
    size and the damage it takes: "7/3 7 to kill", then "4 to kill" after 3 damage; gold, orange once damaged. The card's
    details say "Dies at 7 damage (its power)".
19. **A long stack** has no "+N" button. The mouse wheel rolls the name strips; the front card, the next to happen, stays.
    A drag and a click on an arrow mark ("8 more") roll too. The mark is gold while one out of sight there can be chosen.
    The stack rolls back by itself when it changes, never under a pressed pointer; strips glide. The card being cast
    stands left of the marks, clear of them.
    - **Graveyard targets with the spell:** while the front spell or ability aims at cards in a graveyard, it steps down
      to its 1.5 size at the top of the space its big card takes. Those cards stand beside it at table-card size, each
      saying whose graveyard ("Your graveyard", "Bob's graveyard") on the line above it: two under it, the third left of
      it; four or more overlap down its left, each name bar showing (`stackPlaces.ts` `withSpellBoxes`). Nothing new is
      covered and no row moves. While a card under the column may be chosen, they stand in the strip by the plate
      instead; exile targets always do.
20. **Even windows:** every game window has the same space on its left and its right. Its cards, piles, dice, colors and
    short answers stand in the middle, each wrapped row too. Words start at the left and wrap, and never widen the
    window, which is as wide as its cards (with a least width). Peek is at the bottom left, the buttons at the bottom
    right (`WindowActions`, one footer for trays and bubbles). What scrolls keeps its scrollbar's width on both sides. No
    search box over card pictures: All, Spells and Lands, and scrolling. A long list of words has the box, ready to type
    in. `e2e/window-margins.spec.ts` measures every catalog window, a new one included.
21. **The game's answers are the standard note:** a refusal beside the act button, "This card can't do anything right now"
    and a wrong click's reason are drawn by one `MessageNote` (`ControlNote.tsx`) in item 12's note: a title, and the
    reason below it when there is one. A problem line inside a window or menu is the orange `orange-78`.
22. **The act button** (AGENTS UI-020): one place, one size (216 x 58, 12 px corners), one shape, always there. It says what pressing it
    does, or whose move it is, and one short fact; no card names, no sentences: the details are in its hover note.
    - While a window holds the choice it reads "Your move" with what the window asks under it.
    - Its coin is dark, with a ring in the button's own colour (gold; attack orange, block blue, discard violet, cancel
      and waiting grey), holding the owner's pictures, each inside its circle.
    - "Attack with Everything" and "Let it all resolve" stand above the button and never move it.
    - With List choices open, the combat and Cancel buttons are held (greyed); Next and Pass stay live.
    - No note that only repeats the button ("To attacks", "Your turn next"); notes that say more stay.
23. **One small-icon scale** (AGENTS UI-008): small icons are 16, 20, 24, 28 or 40 px, and a check keeps new ones on it.
    Faces and deck icons keep UI-008's five sizes; mana symbols are words and follow the text.

### More rules of this standard

- Every dropped connection has one and the same pause look, whichever player drops and whatever the game was doing: a
  dimmed table, "Game paused" with a clock on the act button, the plate's sign, and a window shown once per drop. It
  names the player and never uses a pronoun (owner's choice).
- The pause look appears 1.5 s after the drop, so a quick refresh shows nothing, but at once when the player tries a move.
  A click during "is back" only ends the look and never acts. Spectators get the act button's words and the plate's sign
  only, with no dim and no window (owner's choice).
- The away window stands in front of the waiting player's own windows, so before turn 1 they can end the game without
  first answering their opening-hand question. "Keep waiting" puts it away again (owner's choice).
- The top right of the table holds only connection and site notices. What the game itself has to tell a player is a report
  window, never a notice there (owner's choice).

## Standard 3 — Messages and words on the battlefield

1. **Say what the card says, and no more.** Card-printed headers are titles as printed; a sentence or two only where the
   choices are confusing. **Trigger text:** a trigger's text on the stack and in its windows is the card's own words. The
   engine's bracketed note after it ("[Number Attackers: ...]") is never shown, and the word check fails it. No keyword
   lines of our own and no "what set it off" line.
2. **The word list.** The writing rules and "One word for one thing" in `docs/game/PLAYER_WORDS.md` are binding for all
   battlefield text. `ci/look/check-words.mjs` flags retired words, "the line above" among them, in the game screen's
   code and every worker file (AGENTS UI-011).
3. **Reports.** Every report kind waits for Close, in one column at the top left of the battlefield: WHO · CARD once, one
   sentence, small pictures; the newest open, older ones folded.
   - The column holds the last 10. Older ones are named in its footer, "Earlier: Ponder and Opt, in the play log", a link
     to the play log.
   - Close closes the column; there is no × on any report. Peek works as in every window. Pointing at a picture shows the
     card big; clicking lights where it is now; the medallion replays.
   - The column is 440 px wide at 1920 x 1080 and scales. Every report sentence, open or folded, is 16 px reading text.
     No small card picture on a folded line. Cards stand centred, wrapping in centred lines.
   - An open report may cover the left half of the other player's first land. It stays that way: it is open only long
     enough to be read. Peek (or holding Space) shows the table under it, and only Close ends it.
   - **A card that changes into another:** when a card specializes, the other player gets the standard report window
     ("Skanos, Dragon Vassal specialized into Skanos, White Dragon Vassal.", the new card and the chosen colour's plate,
     no "-> battlefield" tag). The same for flip cards and a face-down card turned face up by an effect. The player who
     did it gets no window.
   - **Nothing found outside the game:** "Burning Wish found nothing: this deck has no sideboard."
   - **Another player searches for you** (Opposition Agent): the searching player's window reads "Controls you while you
     search your library." while the search lasts, then what was found and where it went, until closed ("Searched your
     library for you and exiled Grizzly Bears.", or "... and found nothing.").
   - **A hand you have seen** stays as it was seen, with a "Since then" line of what everybody saw, from the first card
     that leaves unseen; the hand itself is card backs again. The line never says more than everybody at the table knows.
   - **Small words:** "Choosing who goes first". The piles window names the caster when another player splits or chooses.
     A rebalanced card goes by its real name, and only its window says it is "MTG Arena's rebalanced version of this
     card".
   - **Stickers:** the other player gets a report for every sticker put on, art stickers included.
4. **Target windows.** No card sentence when the card is big on screen; never repeat the title. The sentence stays for
   triggers and abilities of battlefield cards. A "may", "up to", "target", each target's own amount and "Next, you'll pay
   its cost" always stay visible. "Any target" includes battles. The small picture opens the close-up.
   - **What and how many:** the heading names what is chosen and how many, from the game's counts and the card's words:
     "Choose up to 8 targets", "Choose 2 targets", "Choose a creature card", "Choose a creature to enchant"; never a plain
     "Choose a target" when the words give the noun. A line is said once: the hint under the heading only says what the
     heading doesn't. An "up to" window counts "None chosen yet", "2 chosen"; a window needing an exact number keeps "1 of
     2". A modal spell's every target window is headed by its mode's words, whole.
   - **"Cast with no target"** is the second (outlined) button while nothing is picked, where the game allows no target;
     the gold button comes with the first pick.
   - **Whose, one per line, and the extra cost:** "Chosen so far:" lists each target on its own line with whose it is
     ("RudeLeft's Grizzly Bears"). A spell whose extra targets cost more says so from the game's own cost rule: "Each
     target after the first costs 1 more mana."
5. **Buttons, never tick boxes,** in windows for playing cards on the battlefield. Copies of one trigger: one window,
   clicking aims all, "Choose each one", and "Don't ..." declines all. Yes/no copies: "Yes to both", "Choose each one",
   "No to both".
6. **Numbers are digits in our own words** ("Draw 2 cards?", "1 of 2"), and "both" for two. A card's printed text stays as
   printed. "a"/"an", "once"/"twice", "first" to "tenth" and "no cards" stay words. `ci/look/check-words.mjs` catches
   slips.
   - **The minus** in our own words is the true minus "−" ("Perpetually +1/−1"); a card's own words keep the game's
     hyphen.
   - **No count of what is left unsaid:** a search too long to name sends no "You are looking at" sentence, and the play
     log's overflow line is "Lots more happened this round, too much to list here."
   - **Rows without reminders:** a row of ways to play leaves out a bracketed reminder (the close-up keeps it). A tray
     where every pick is made shows Done only. Every row in a card's pop-up starts at the left.
   - **Titles:** a label title is a question or a command ("Heads or tails?", "Keep this hand?").
   - **Long questions:** a card's question too long for a title gets a short title made from it ("Choose a permanent
     card") with the rest below. The title is the question's own command verb and the card it asks for, never a word the
     question doesn't say. "Choose from these" only when no short title can be made.
   - **The companion window** asks "Use Lurrus of the Dream-Den as your companion?".
   - **In the game's own sentences too:** a refusal explains itself (Mogg Flunkies can't attack alone), a card's own
     yes/no is a sentence, and missed moves go to the play log.
7. **Game over for a failed game:** "Something went wrong, so this game has no winner. The admins have the details." The
   failure record names the card, the engine question, turn, step and stack, and the Admin page shows it.
8. **Kept:** "Resolves in 3", which counts 2.5 seconds, and only the player pauses it. When you are passed over, the act button says "Passing" with "Nothing to play" under it, and
   its note gives the reason after "Nothing to play:". No explaining window for the one who did it, with the exceptions
   below. Mulligans are shown before turn one only.
9. **Safe fallbacks:** the worker tells the page which answer is yes and which is no, as roles, never by the words. Every
   engine text shown for want of our own is recorded. Rewriting engine text by pattern is allowed only with a test that
   pins it for named cards.
   - **"Game", never "match",** in the game screen too ("End this game for both players?" before turn 1, "Ask Pat to end this game?" after it).
   - **Whose vote:** a vote's window says "Your vote", or "Pat's vote" with "You choose how Pat votes." One extra vote is
     a yes or no ("Vote one more time?"); two or more show the counter.
   - **Notices past three:** one small line names the waiting ones ("Waiting: Update coming · ..."), no count.
10. **Elsewhere:** where windows point is Standard 4; card states and sigils are Standard 6; the pages are Standard 7.

### More rules of this standard

- As a rule a report never goes to the player who made the choice or played the card, because they already know; it goes
  to the other player, so they understand what happened. This covers extra turns and extra combats too: whoever played
  the card gets no window, and a player given a turn by someone else does (owner's choice).
- The exceptions are told to the one who did it as well: a spell or ability that did nothing (its targets gone, or its
  cost not paid), a coin flip (luck, not a choice), and a look at a hand or library with no cards in it (owner's choice).
- A creature that survives (umbra armor, a shield, indestructible) never gets a report window: the table shows it
  (owner's choice).
- The colour of mana an ability or spell makes is never shown as a window or notice to anyone. Real choices (a named
  colour, a coin flip, a named card) still are (owner's choice).
- A report can be replayed (its medallion or the R key, at half speed) only while the table is still the board that
  report came with. The next board removes the offer, so a replay always ends on what the table already shows (owner's
  choice).
- A choice of a card or player is asked in the card's own words only where Forge's title is generic (a card moved between
  zones, a card or a player chosen). Elsewhere Forge's title stays, because it names the choice better ("Choose your
  Ring-bearer").
- A bounce, a return or a counter gets no report window when the table already showed all of it: every card shown was a
  target of the resolving spell or ability, all landed face up in one kind of place (hand, graveyard, exile or
  battlefield), nothing hidden was looked at, revealed or shuffled, and nothing else moved but a draw or the source
  itself. Anything else keeps its window, and the play log always keeps its line (owner's choice).
- A report window dims the table only after a click on one of its pictures. Clicking that picture again, clicking the
  table or closing the window brings the table back; pointing at a picture never dims (owner's choice).
- Triggers count as copies of each other only when player, card, words and targets all match. The worker removes Forge's
  "(Targeting: ...)" note from the words, so the page must compare the `targets` field to tell two copies with different
  targets apart.

## Standard 4 — Clicks and choices on the battlefield

Binding on every battlefield question, window and choice, now and in future.

1. **Windows point at their card:** the hand card before casting, the casting card, the stack card while resolving, a
   trigger's source while choosing; with no card, a fixed mid-table spot and no pointer.
   - Placement order: beside the card; above or below it; over cards not asked about (your lands first, then the other
     player's, then the rest); the fixed spot above the action button. It never covers its card, choosable cards or life
     totals, the stack or its caption.
   - The notch sits on the edge facing the card with **one fixed notch-to-card gap on every side**; a thin dashed gold
     line only at the fixed spot. The gap is measured from the card's outline as drawn, turned by its lean (an attacking
     card), not its upright box.
   - The action pop-up follows the same rule.
2. **One choosing look,** the same on cards, life totals, stack cards and window tiles: soft gold glow = choosable; gold
   edge + a **number banner** (dark blue, gold trim; a tick when order means nothing) = chosen, "N of M" in the window; no glow + a reason on pointing = can't. A second click
   takes back, targets and undoable mana included; mana that can't be undone says why.
   - **Except a card tapped to pay mana:** a land, mana rock or mana creature, and a creature or artifact tapped to help
     pay a cost's mana (Convoke, Improvise, Waterbend), shows the tap sign and no number banner. The Done button stays. The
     tap sign is the one grey tap mark (Standard 6 item 8). The number banner is only where order or count matters:
     targets, sacrifice and discard picks, attackers and blockers being chosen, ordering windows, damage.
   - **A choosable life shield** has no square box: a gold glow follows the shield's own outline, about twice a card's
     brightness at its peak, one breath every 1.8 s with the shield swelling about 8% and back. With reduced motion a
     still, bright glow.
   - **A cost is one move.** Several parts with nothing to choose: one window naming them all, "Pay both" or, for three or
     more, "Pay all". Parts and one choice: one question that names the rest, and the pick pays everything. Two choices:
     one question each, and the last pays everything. Cancel at any point has paid nothing.
3. **Confirming:** one pick = the click answers. Several or "up to" = Done with the count, never automatic. One decline,
   named for the effect, only for a "may". Cancel only where legal, saying what comes back; no Cancel on a mandatory
   trigger. A "may" is asked once. Never auto-choose (the countdown and auto-pass stay), with 2 exceptions of
   the owner's: a required choice with 1 answer you can see is made for you, its card under the banner first; crewing ends at
   enough power. "Always This Order" repeats your own order for the rest of that game. A "you may" trigger with a target
   keeps the rules' order: the target when it goes on the stack, the one "no" when it resolves.
   - **A starting bid:** the caster must open (0 is allowed); only topping the bid is optional. The question has no Pass
     while the spell resolves, reads "Your starting bid", opens at 0 and confirms "Bid N life".
   - **Choose X** opens at 0 too; "Most you can pay" sets the most. Nothing is sent until the button is pressed.
4. **Table or window:** cards on the table are chosen on the table (targets, costs, attackers, blockers, damage). Hidden
   cards, ordering, modes, numbers, names, dice, piles, scry and yes/no stay windows. Damage and divided damage: click a
   card to add 1, shown as an **orange damage banner**; − on a banner takes one back; Start over; Done only when all is
   assigned; the game checks it.
5. **The waiting player:** the card ringed and the right card named; unfinished picks private until sent. **The ring** is
   the other player's dark red, and there is none on a card shown on the stack or on the card they are casting. **No
   target corners ahead of the table:** never while their cast is still hidden on its way, never on their targets before
   they are sent.
6. **Wrong clicks:** a shake, then the game's reason at the card; picks kept. When the game gives no reason: "Wait for
   your turn to act" while the other player has the move; "This card can't do anything right now" on your own move.
7. **Action button and keys:** no misleading words while a window holds the answer. Enter = main button, Escape =
   decline, cancel or start over; no number keys. Escape presses every window's "no": an optional cost's "No" and a "Pass"
   too; a "Done" is not one.
8. **Ordering:** click pictures in turn in a window, banner numbers, take back from a number on, Start over, Done when
   all are numbered.
9. **Rules safety:** the game alone decides legality, counts and refunds. Nothing is skipped, chosen for the player,
   hidden or re-timed. Hidden cards stay hidden. Standards 1-3 apply.
   - **A choice that can't be picked** shows greyed in its place, with why (Cryptic Command with nothing on the stack:
     "Counter target spell", "No spell to counter"); the same for any card's choice that can't be picked right now.
   - **The take-backs stay:** Cancel during a cast (at "Choose one" too) and taking back a land just tapped for mana. They
     go beyond CR 734.1; both end exactly as a legal take-back would. They are RD-003 in
     `docs/register/RULES_DISCREPANCIES.md` and "Proxic's rule exceptions" in `forge_patches/README.md`. So is the
     engine's mode-before-stack order (RD-002): accepted, recorded.
   - **A cost Proxic can't pay yet:** every cost form known to the card pool is asked with a question the game already
     has. If a new one turns up on a player's own spell or ability, it is taken back with the report "Proxic can't do this
     yet: ... Nothing happened, and your {R} is back." instead of ending the game. A cost the game itself asks for keeps
     failing loudly.
   - **Engine faults are fixed in the engine:** prove it first, then patch (AGENTS VEND-002). A declined attack or block
     tax refunds what was paid (Forge patch 0003). No page or worker workaround. Every change names the rules it touches
     (AGENTS ARCH-007).
10. **Paying for something, said plainly:**
    - **A tax:** an attack or block tax (Propaganda, Ghostly Prison, War Cadence) is never drawn as the creature's own
      ability: no ability card on the stack. The window comes from the tax's source, with that permanent's small picture
      in its corner and the source lit in its controller's colour: "Pay {2} for Grizzly Bears to attack" ("to block"),
      "Propaganda: pay it, or pass and Grizzly Bears doesn't attack.", "Don't attack with Grizzly Bears / Nothing is
      spent." The coins still to pay sit at the foot of the creature being paid for.
    - **"Unless", the extra-cost dial and clash:** no corner picture (the window points at the asking spell). "Pay {2} for
      Giant Growth?", the asking spell's sentence, and "Don't pay / Giant Growth is countered."; "Pay the extra cost how
      many times?", the dial opening at 0 ("Cast Taste of Paradise" / "Pay it twice"), real X spells keeping "Choose X";
      "Clash: top or bottom?" with "both players saw these cards" on both seats.
11. **The sideboard's windows:** a wish asks in the choosing window (the library-search window), showing only the
    sideboard cards it can take. At game start the companion window asks "Use Lurrus of the Dream-Den as your companion?"
    with "Use Lurrus of the Dream-Den" and "Not this game" (`CardTrays.tsx`); the other player gets a report. The
    sideboard is hidden from the other player.
12. **Stickers:** the sticker window shows your three sheets as on paper. Usable stickers glow, used ones say "used", too
    dear or the wrong kind are dimmed with the reason when pointed at; "Don't put a sticker" only when the card says
    "may". Where a name word goes (names with no blank only): the finished names as buttons. Which card of a mutated pile
    keeps its stickers: the choosing window. **Sheets on the plate:** a player with sheets has a Stickers row; a click
    shows them to either player, the used ones marked, to look at only. The player selects no sheets: a sticker deck gets
    10 of the 48 from Arena at random, the game dealing 3 (CR 123.2a).
13. **Attacking and blocking on the board:** a steel blade with an orange middle follows the mouse from the attackers you pick and snaps to what
    you point at. Several going to one place join in smooth curves into one arrow with one head. After you choose it
    strikes, then fades; pointing at an attacker shows it again. Blocking is the same, in blue. Tapping lands never moves
    your other permanents: the tapped lands overlap each other, and the row tidies at your next untap. No zZz on an
    attacking creature; swords on the part of an attacker that shows. A token entering attacking isn't asked about when
    only one defender is possible. Tapping one creature of a pile leaves the rest in place.
14. **Elsewhere:** card states, sigils and the close-up are Standard 6.

### More rules of this standard

- The discard down to hand size at the end of the turn is an exception to "one pick = the click answers": a click on a
  hand card only picks it, and only the act button ("Discard Elvish Warrior") discards. A wrong click costs nothing
  (owner's choice).
- The game's refusal of the last answer, and "Playing for <player>" when you answer for the other seat, are drawn by the
  shared window frame (`WindowFactLines`), not by each window. A window that draws its own shell must include it, as the
  opening hand does.
- The graveyard and exile viewer lists cards newest first, and shows copies as one only when nothing tells them apart:
  same name and picture, no counters, not exiled by something, not playable from there.
- The reason shown on a wrong click is read off the game's own facts and never decides anything: what is offered stays
  Forge's answer, whatever the note says. When no fact explains it, the note says so plainly instead of guessing. It
  never names a face-down or hidden card (owner's choice).
- A creature that can't block says which rule stops it, in that card's own words; with more than two different reasons it
  says "It can't block any of the attackers." (owner's choice)
- Cancel at "Choose one" is offered only on the caster's own first, required mode pick of a spell or ability being cast
  from priority. It is never offered on a triggered ability, a copy, modes another player chooses, a later pick, or a
  "choose up to" pick, where passing already means no mode (owner's choice).

## Standard 5 — Casting a card and the stack

Binding on every spell, ability and trigger from the hand or table to the stack and off it, now and in future (AGENTS
UI-013).

1. **Kept:** the big casting card the mana pops into, and its floating while casting.
2. **One card, one journey:** no swap, dim, swell, vanish or fade-in. After paying, the same card calms and glides at full
   strength onto its exact stack spot; nothing is blank between. The countdown and its ring start when the card lands,
   never before. **No card goes see-through:** a stack card with nothing flying it in slides in solid; a stack card under
   its own flying copy switches at once; a casting card not cast from the hand rises solid from its graveyard or exile
   tile; a card leaving the hand rises solid; a spell that resolved before it was shown glides to
   where the board says its card is, or is gone at once when the board puts it nowhere. The stack-fade check allows only
   the exceptions it names (`ALLOWED` in `ci/look/check-stack-fades.mjs`).
3. **Answering a stack item:** the big card floats beside the stack, never over it or its caption, with an aim line to the
   target while choosing. After landing the target wears the target corners (item 5).
4. **No fades, no jumps, one size:** pointing over the stack fades nothing and brings nothing forward. The big card steps
   aside only when a stack card must be chosen. The stack keeps one size for both players.
5. **A readable pile:** **no line of words on a stack card.** What an item aims at is shown by the target corners and
   outline and named by the Next label (item 6). No item is hidden: on a long stack the name strips behind the front card
   roll, the front card staying (`stackRoll.ts`; Standard 2 item 19). The other player's items have a **dark red** edge.
   - **The X coin** is over the stack card's top-right corner, its outer edge 8 px (1080 units) short of the side column;
     nothing hangs over the column.
   - **No words over a stack card's picture:** a trigger or ability is its card's whole picture, on the stack and as it
     leaves it; a modal spell is its picture alone. Pointing at any stack card, or Tab, opens its popup (Standard 2 item
     12): TRIGGER, ABILITY or the keyword, the Next label's name in its owner's colour, the game's words (a spell: no
     heading, its chosen modes). A card with no picture is the plaque: gold frame, name, words, type. Nothing marks a trigger tucked behind its
     own spell.
   - **No whose-only line:** an item that aims at nothing says so nowhere; its edge and the Next label say whose it is.
   - **The target corners, no lines:** nothing is drawn from a stack item to what it targets, and no numbered pointers.
     4 corners close in round the target and stay, in the item's owner's colour (gold yours, red theirs): always the
     front item's targets, a lower item's instead while it is pointed at; round a player's life shield; round a stack
     card a counterspell aims at. The targets you choose for your own spell wear them gold. They hug the card's own
     corners and turn with it, so they cover no name, mark or number. With reduced motion they stand still. Only while
     you choose does a line show: a gold ribbon from the card being cast to where you point.
   - **No source thread:** no dotted thread from a stack item to the card it came from; pointing at the stack item lights
     its source in the item's owner's colour.
6. **The Next label:** on the plate column under the act button, never over a card: a small "Next", the spell or ability in
   its owner's colour, then its targets by name. The act button says whose move it is and shows the countdown. No "N more"
   wording.
   - **Short of room** it takes smaller words and wraps, then shows its targets' first names, as many as fit ("→ Grizzly
     Bears, Hill Giant, …", down to the first one); pointing at it then shows every target in a note. Never a count, never
     gone (`NextLabel.tsx`, `fitOf`).
   - **A modal spell's chosen modes** stand under its name, each after the mode gem in the card's words ("◆ Counter target
     spell."), then the targets. A mode longer than two lines ends in "…" and pointing at the label shows it whole.
   - **Whose each target is:** every target is named with whose it is and drawn in its owner's colour ("your Grizzly
     Bears" gold, "Pat's Serra Angel" red, "you" / "Pat"). A copy on the stack is "a copy of your Grapeshot", never the
     card itself. No verb line ("deals 3 damage to …"): the arrow stays for every spell.
   - **Resolve with the label:** while the front item is still arriving the act button offers no Resolve for it; both
     appear on the same board. The label names only a card that has landed.
7. **Leaving the stack:** the resolving card's own card goes to where it goes (graveyard, battlefield with its face), then
   the rest moves down.
   - **Countered:** the card slides out beside the stack, a spell circle in the countering card's colour lands on it, fire
     eats it from the middle out, and its sparks stream to the pile it went to.
   - **Its target is gone:** grey corners open and fall where the target was; the card's glow dies and it burns from its
     edges in its own colour, with no circle.
8. **The other player's cast:** their back rises beside the stack (never over your spell), turns over in place, and that
   same card settles in. Hidden cards stay hidden. **Their red from the first frame:** the rising, turning and settling
   card wears their dark red edge (and glow) throughout, the edge it keeps on the stack; gold only for yours.
9. **Abilities and triggers:** a small card paid like a spell, one face throughout, then the same glide. **Paid under its
   own card,** also when the stack is not empty; no "Still to pay" words; each mana symbol lands in its circle. **Spells
   too:** each paid circle shows the symbol of the land that paid it. **No words on the card being paid for:** the pay
   window explains it. The card has no popup (the pointer passes through it), and the other player sees the clean card
   until it is on the stack.
10. **Always faults, never a look:** blank frames, a late countdown, the other player's card back over your spell, a
    missing big card while choosing a mode, fades over cards you can't choose.
11. **Safety:** timings never delay priority or the countdown wrongly; the worker's stack-rest timings are re-measured with
    any change. Transform and opacity only. No new per-snapshot data unless measured. Nothing jumps. The far spot beside
    the stack stays clear for windows. Standards 1-4 apply.

### More rules of this standard

- When a permanent leaves while a spell or ability on the stack still aims at it, its place stays on the table as a dashed
  outline with its name until that spell or ability is done. The outline has its own id, never the card's, so nothing can
  be done with it (owner's choice).
- While a card under the casting card is spent, sacrificed or tapped to pay for the spell, the casting card slides just far
  enough to uncover it, on both players' screens, then returns to its place at the stack. With reduced motion it goes
  see-through for that moment instead (owner's choice).
- The whole game screen has one pointer; it does not change with the action. Text boxes keep the text cursor and resizing
  the chat keeps its arrows (owner's choice).
- When a spell's target changes, the board is held for a moment so its pointer is seen on the new target before the spell
  resolves (owner's choice).
- The question box that waits for a cast card to reach its place waits 1.8 seconds at most (`RISE_CAP_MS`), then shows
  anyway, so a hidden tab or a card that is never drawn can't hold a question back.

## Standard 6 — Card information

Binding on every card on the battlefield, its close-up and the player plates, now and in future (AGENTS UI-014).

1. **Names:** ability sigils, state sigils and player sigils; counters; aim marks (the number banner for picks; the target
   corners, gold yours and red theirs); attachment tabs. A pick is never called or drawn like a state.
2. **At a glance:** every combat ability and every can't / must state shows all the time, printed or given. Haste shows
   only on the turn it matters, where the zZz would be. Abilities that matter at one moment share one "more abilities"
   sigil with a number; its note is titled "Other abilities", no count, and names each.
   - **Statuses in the left column,** bone-rimmed, each with a line in the close-up: case solved (a case-file folder with
     a tick), exhaust used and power-up used (one shared empty-battery sigil, one per card; the close-up and note name
     which ability), harnessed (an infinity sign with an over-under crossing). A battle's protector is a knight's helm
     with a T-shaped slit, its note naming the protector.
   - **"Must block"** is a state sigil on the creature. **"Perpetual"** is a sigil on a card changed for the rest of the
     game, the change named in its close-up. **A lasting text change** is a line under "Changed"
     in the close-up: what it says now, what it was, the card that did it and for how long. Speed, extra land plays and no maximum hand size are rows on the player plate (item 7). A skipped step
     is hatched on the turn bar, its note showing the card that skipped it.
   - **No mark for a specialized card's colour:** its name, picture and cost already say it. Its picture is its own.
3. **The sigils:** rims by group (ice protection and survival, orange combat and evasion, violet can't / must, bone the
   rest), never gold. They grow with the card, never under 20 px. They stand in the left column in a fixed order of 6
   groups. Overflow folds into a "…" mark you can point at, its note "Also on this card" naming each. With room for one
   mark the first mark shows, never a lone "…", its note also naming the rest. Each evasion kind has its own picture,
   never a letter as the meaning.
   - **The tile:** every card sigil is a cut-corner tile with a silver metal frame whose rim light is its group's colour
     (tapped grey; never gold, never theirs), and a raised ivory emblem with **no ring** round
     it. On cards the simple tile (emblem 80% of the sigil); in the close-up and the pointing note the full tile. The rows
     on a player's plate (item 7) wear the same tile.
   - **Attacking and blocking** have no tile: a steel sword with orange enamel and a steel shield with blue enamel, a quarter of the card's
     height (48 px on a full-size card), between the left column and the number banner.
   - **What a protection holds:** a protection or hexproof sigil holds what it names: a colour's mana symbol inside the
     ivory shield; a claw for creatures, a gear for artifacts, a star for everything. **Hexproof** is a hexagon with a
     crossed-out aim mark; **ward** a dome barrier with a coin.
   - **Regeneration:** several shields show one sigil with the count, like prevent and sprocket.
   - **Stickers:** a stickered card shows the name word as a small sticker on its name bar and one sticker sigil with the
     count. The close-up has a Stickers section, the printed name, and size and ability lines naming the sticker as their
     source.
4. **Given abilities:** a plain "+" corner. Pointing lights the attachment tab that gives it, or the source card itself
   when there's no tab ("Trample. From Rancor, while attached"). Pointing at a tab lights everything it gives. A source is
   never guessed.
5. **Power and toughness:** the card shows only its current size. Damage shows the toughness taken down, in orange
   ("7/5"); cleanup resets it. Printed numbers and the breakdown live in the close-up only. Counters are pictures (rare
   kinds a plain counter picture, named on pointing); a battle's defense is in its bottom bar.
6. **The close-up:** one page with fixed sections: "Power and toughness" (one line per source, a total, damage on its own
   orange line), printed abilities, given abilities (source and how long), counters (where they came from), each attached
   card and the pairing on its own line with what it gives, the sigils on this card (the mark key), the owner, and Turn
   over for two-faced cards. **A picture that fails to load:** the close-up shows the card's name and type on the block.
7. **Players:** every mark of a player is a row on their plate, one look and one order. A row is one box: the tile, the
   name, and the number in its shaded end. Violet hurts the player (poison, rad, a Curse), ice protects them, bone is the
   rest, never gold. Counts first, then titles, then rules.
   - At most six rows, five while mana floats. Past that the most important stay and the last row is a "See all" button
     naming the marks behind it. Pointing at a row says what it means, its card and how long; a click opens the player's
     list, every mark explained in the same order. Floating mana has its own line at the plate's inner edge. The shield
     holds only the life. Rows grow toward the middle: life, the piles, the turn bar and the main button never move.
   - **The turn is a bar:** whose turn, the day or night medal and the turn number; eight pieces; the step in words with
     combat's part, or the next step; "Game 2" and who is watching on a line below, with "Extra combat next" while another
     combat waits.
   - **"This turn"** appears when turn 1 begins, in its place, not while opening hands are chosen. It lists all the game
     keeps.
   - **The rules on a player** are each a row while the game says so: can't gain life, can't cast, one spell or draw a
     turn, no lands, a skipped turn or step, a smaller hand limit (violet); an extra turn, all damage prevented (ice).
   - **A Curse landing** runs a thin gold light once from its card to its row's picture.
   - **Dungeons:** one row for the dungeon and the ones completed, its note naming them.
   - **The sideboard:** a Sideboard pile on the player's own plate only, in the one row of piles. A chosen companion waits
     as a small face-up card beside its player's plate, seen by both; clicking it pays {3} to put it into the hand.
8. **No words across cards:** attacking and blocking are state sigils in the middle strip; every other state is a sigil in
   the left column; a target wears corners and a chosen card a banner.
   - **Tapped:** one grey tap mark on the top-left corner of every tapped card, however it was tapped, never over another
     mark; no gold tap sign on a table card. Its picture is the owner's Tapped.svg inside the silver tile. The
     number banner hangs from the name bar at the picture's right, 0.19 of the card's height wide and 0.251 tall.
   - **The "seen" eye** sits on the cut-corner tile like every other card mark, no ring.
   - **The pile fan's marks:** foretold, plotted and usable-from-there wear the same tile, bone rim, the seen eye's size;
     the suspend teal count stays. **Its last place** is an "Open Pile" card, no count; its note, "Also playable", names
     each card behind it.
9. **Blocks:** blockers line up with their attacker. **The chain:** a steel chain from the foot of each blocker
   curves to its attacker, the chains of one fight meeting at one small steel shield in the gap just above the attacker,
   never over a card's name; the same for one, two or three blockers, on either side. **The 28 px block gap:** while
   blocks are set, each fight's blockers and its attacker glide apart to about a 28 px gap (12 px otherwise), using only
   spare room, and glide back after combat. **Borrowed cards:** they cross to their controller's side and back; a violet
   "borrowed" sigil names the owner and how long.
10. **Said right:** goad names the creature that must attack. One keyword counter shows once. "Life can't change" stays on
    the plate while it lasts. Counter-source sentences read as sentences. Protection says what from and how long. The
    close-up says what attachments give.
    - **A card with no picture on the table** (or whose picture fails) shows its name across the picture's place in the
      card-title letters, on a face of its colour (several colours or none: the look's own face), and wears its keyword
      marks as any table card; no printed words and no popup.
    - **Elsewhere** (the stack, the hand, a window's small picture) it shows its name, type and rules text, with mana
      symbols. The text keeps its size and ends in an ellipsis when cut; the close-up shows it all.
11. **Safety:** the game alone decides what a card has. No source is inferred. Nothing stale after an effect ends. Hidden
    cards stay hidden (a face-down card shows only what the rules make public). New per-snapshot data only on change and
    measured. Nothing jumps. Standards 1-5 apply.

### More rules of this standard

- A close-up never shows a half-painted card: the table's small picture stays until the sharp one has arrived whole.
  During a game the close-ups of cards in view are fetched ahead, each once and two at a time, so they never crowd out the
  game.
- Pointing at a hand card shows the whole printed card at 2.6 times its size, clear above the hand; the hand card itself
  only rises a little, so every card stays under the pointer. The other player's revealed cards do the same below their
  hand (owner's choice).
- The pile fan shows at most seven places, whole cards that never overlap. Past seven, the newest six show and the last
  place is "Open Pile", which opens the pile viewer; the cards you may play glow there and a click plays them, so no play
  is out of reach (owner's choice).
- Every save looks the same way: the shield is fully up 0.15 seconds before the hit (on the canvas clock), and a grey
  number rises, 0 or the damage lived through (owner's choice).
- "Bigger text" in the game menu is kept in this browser only (`proxic.biggerText`); there are no player preferences on
  the server (owner's choice).
- Both cards of a soulbond pair wear a link mark, pointing at one lifts its partner, and the close-up says "Paired with"
  and the partner's name. A face-down partner the viewer may not identify is "a face-down creature" (owner's choice).
- When a card's marks do not all fit, they fold in this order: "more abilities" first, then what the card is, then combat,
  then can't and must; protection and survival fold last (owner's choice).
- These are left off a player's plate on purpose: graveyard and devotion counts, the cost of attacking you, doubled damage,
  cards playable from a pile, and starting life (owner's choice).
- Every frame that holds a card picture on a page rounds by the printed card's own curve, `--pa-card-curve`, never by a
  radius of its own (owner's choice).
- A card drawn in a game window shows its whole name, wrapped to a second line if needed, and only power and toughness at
  its foot (owner's choice).

## Standard 7 — Pages

The pages around the game: the Lobby, Deck Depot, Account, the Hall, sign-in, watching and the rest.

1. **The game's button look** on every page and in the game chat: Standard 2 item 13. The pages keep their own two button
   sizes (40 px and 32 px).
2. **The pages' corners and colours:** the pages take the game's look rules (corners of 2, 4, 8 or 12; the game's colour
   names) and the same checks.
3. **The keyboard on the pages:** one Tab stop for a row of the Hall's badges; the arrow keys move inside it, each badge
   showing its note. The header tabs get the white focus ring. The Proxic logo is never a Tab stop (still clickable to the
   Lobby). During a game, Tab skips the hidden page header.
4. **The "Not playable yet" mark:** the Lobby's red "Your deck needs attention" card says "Some cards in this deck can't be
   played yet. They're marked in Deck Depot." with an Open in Deck Depot button, and names no cards. Deck Depot marks each
   such card under its greyed picture, in the card's name line, in red: "Not playable yet". A red line under the deck's
   name names every one: "Can't be played yet: Oracle of the Alpha and Faceless Agent".
5. **Lists name everything.** The owner: "Whenever we can avoid it we need to stay away from N+ wording/options". The
   Lobby's Voice Chat faces strip ends "See All 11" (everyone, not "more"); Deck Depot's "Can't be played yet" line names
   every card, never "and N more".

### More rules of this standard

- Every notice is the same card, top right, on the pages and the table: newest on top, three at a time, and none replaces
  another. News goes after 8 seconds and waits while pointed at; a question or a problem stays until it is answered or
  closed (owner's choice).
- A notice never takes the keyboard focus. On the table, one with nothing to click lets clicks through to the card under
  it.
- The notice that a new version is ready waits until the player's game is over, except when the server
  speaks a newer protocol than the page: the game can't go on in that page, so it shows at once.
- The only sound is a soft chime when a question arrives (an invitation or a request to join). The Sounds switch on the
  Account page turns it off for that browser.
- A player's picture that fails to load shows a grey outline, never a broken-image sign, and tries again by itself: after
  1, 2, 4 and 8 seconds, then every 30, and at once when the page reconnects or is looked at again.
- Outside the game, a title stands alone: no explanation or count beside or under it. The one exception is the chat's
  unread count (owner's choice).
- A page draws what it read last time at once and reads again behind it (`useKept`); kept data belongs to one signed-in
  person, lives in memory only and goes at sign-out. What a page reads on opening is listed once, in
  `early/earlyPages.ts`, and starts beside the sign-in check: a new page, or a new opening read, is added there.
- A page does no repeated work while its tab is hidden: use `everyWhileShown`, and `useMinute` for words that move with the
  clock ("Last seen", "Away"), never `Date.now()` while drawing. Admin reads only its open section, not every list.
- The Lobby's Online and Offline groups are always open, and a player who can't be invited shows a word ("In a game") or
  nothing, never a greyed button (owner's choice).
- Account fits 1920x1080 without scrolling.
- The pages share one frame (`main.pa-frame`): the title and the first box sit at the same height on the Lobby, the Hall of
  Champions, Deck Depot, Account and Admin, so nothing jumps when you switch pages. The Lobby, the Hall and Deck Depot
  fill the window inside 20 px sides, with no maximum width; Account (1,400 px) and Admin (1,800 px) are centred (owner's
  choice). The Deck Builder has the same frame, with three columns of its own.
- The scrollbar's place is always kept, so a page that scrolls is as wide as one that does not. On the Hall, in a window
  1,100 px wide or more, the app element scrolls and not the window: anything that reads or keeps the scroll position must
  handle both.
- The page bar stays locked at the top of every page that has the page frame, with a soft shadow only while the page is
  scrolled; the game screen, `/watch` and the sign-in pages do not lock it (owner's choice). Whatever is scrolled to or
  reached with Tab must stop below the bar: the bar's measured height is `--pa-bar-height`, used as the scroll padding.
- A button's label stays on one line, uncut, with room for it to be 20% wider (owner's choice). The browser tests measure
  this with `expectOneLine` (`frontend/e2e/oneLine.ts`); use it for a new long label.
- Two stand-in avatars are never mixed up: a player who has chosen none gets the owner's picture (`no-avatar.webp`), and
  the grey outline (`default.svg`) shows only while a chosen picture is still loading (owner's choice).
- The notice that an update is coming has no close mark and never fades: it stays until the update hold ends (owner's
  choice).
- Every window on a page uses `usePageWindow`: the focus goes into it, Tab stays in it, Escape closes it, and the focus
  returns to what opened it. A row of tabs, a set of choices or a menu uses `arrowKeys`. The game's own windows use
  `GameWindow` and `focusHold.ts` instead, where the window itself takes the focus and not a button, because a focused
  button would take Enter and Space from the act button and Peek.
- After an Admin action the open section's list and the numbers are read again before the page says how it went, reads
  begun before the action are dropped, and the other sections' kept lists are forgotten. The page never shows the old list
  as if it were the new one (owner's choice).
- Only timers that refresh what is on screen stop in a hidden tab. Clocks that decide something keep running: going away,
  the lobby connection's beat, the game connection's silence check.
- An answer that names a person carries their avatar, and the page passes it to `learnAvatars`, so the right face is there
  at the first draw. A person whose avatar is not known has the default face, never an empty circle (owner's choice).

## How the standards are checked

The records that prove Standards 1 to 6 hold. Standard 7 is held by the pages' own tests and checks.

1. **Every behaviour group:** each of the 400 groups in `docs/register/behaviour-groups.json` is checked by machine, and
   one card from each is seen on screen with a screenshot, or it has an owner's disposition
   (`docs/register/group-verification.md` has the counts). A group with no question, target, cost or click may be seen
   through a recorded Lab board replayed into the real game page, labelled "replay"; every other group gets a live
   real-click game. Test games may put chosen cards onto the battlefield before turn 1, behind the test-deal switch only,
   and may fix die rolls and random picks. `scripts/card-groups/evidence.py --check` also reads each group's recipe, so a
   replay of a group whose own card targets, answers a question, activates an ability or is plotted fails.
2. **The component catalog:** `/dev/catalog` draws every on-screen piece with the game's own components, each with its
   "meets its standard" box read from the compliance matrix (`docs/register/compliance-matrix.json`), never typed into the
   page. A game window with no catalog entry fails a test, with no exception (`catalog/catalogWindows.test.ts`).
3. **AGENTS rules:** Standard 5 is AGENTS UI-013, Standard 6 UI-014, and Magic rules fidelity ARCH-007, each with its gate.
