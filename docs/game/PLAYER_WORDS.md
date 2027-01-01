# Player words

The rules for every word a player reads: the windows, the play log, the act button, the close-ups, the player plate, the
pages, the server's sentences and the emails. The admin pages and `arena-admin` follow them with a lighter touch (at the
end). The word table and every rule below are the owner's choice, except the "Working rules" list: ask before changing one.

Capital letters are in `docs/development/CAPITALS.md`: titles, buttons, menus, settings and labels have their main words
capitalized; notes, statuses and messages only their first word.

## Spelling, numbers and marks

- **"color", American,** as on the cards: "color", "colorless", "gray", "canceled". Never "colour".
- **Numbers are digits in our own words:** "Draw 2 cards?", "Bob drew 7 cards", "2 more lands each turn", "3 triggers at
  once", "Choose up to 2 more targets", "Put 2 charge counters on Pentad Prism?", "12 Goblin tokens". So are printed game
  terms and game values: "Scry 2", "Main 1", "deals 3 damage", "20 life", "3/3". Kept as words:
  - "a" or "an" for one thing ("Draw a card?", "an extra land"), and "one" where an article can't stand ("One more
    land each turn"); the digit 1 is only the board's own figures, progress ("1 of 2") and what you count as you choose
    ("Choose up to 1 more target", "1 target chosen", "Attack with 1", the owner's choice), and a tally ("Votes so far: Grizzly
    Bears, 1 (Bob).", "keeping 1 on top and putting 2 on the bottom");
  - "once" and "twice", then "3 times"; "both" for two;
  - "first" to "tenth" ("first to resolve"), then "11th"; standings are "1st", "2nd";
  - zero as "no": "no cards".
- **A card's own printed text stays exactly as printed:** its rules text, the close-up, a dungeon room's words, quoted
  Oracle text ("Draw two cards."). Our yes/no buttons are our words: "Draw 2 Cards" / "Don't Draw" over a card that says
  "you may draw two cards".
- **The minus** in our own words is the true minus: "+1/−1". A card's own words keep the game's hyphen.
- **Lists:** "A", "A and B", "A, B and C", never "A and B and C". One helper on each side (`andList` / `orList`,
  `PlainWords.and` / `PlainWords.or`).
- **Name the things, never count the hidden ones:** no "+3", "and 2 more" or "N more" where the things can be named.
- **Dates and times** are written by the game, never by the viewer's computer language, so every viewer reads the same:
  month first, short, "Dec 17"; the year only when it is not this year ("Nov 28, 2025"); a deadline keeps its weekday
  ("Sun, Dec 20"); the 12-hour clock with no leading zero, "4:07 PM", "7:14 AM"; together "Dec 17, 4:07 PM"; a log's line
  has its seconds too, "4:07:32 PM". One formatter, `frontend/src/base/dates.ts` (`gameDate`, `gameDay`, `gameTime`,
  `gameDateTime`), in the viewer's own time zone; the server's emails write the same style in UTC (`EmailFrame.until`:
  "Thu, Dec 17 at 8:19 PM UTC").
- **Short times:** "29 min", "1 hour", "17 hours", "less than 1 minute", never "29m", "17 h" or "in 0 min" (`shortTime` in
  `frontend/src/base/words.ts`).
- **Dashes.** Our own sentences never use one: no em or en dash, no " -- ", no spaced hyphen " - ". Two exceptions, both
  printed:
  - the type line keeps its dash: "Creature — Human Knight";
  - printed card text quoted in a label or window keeps its own dashes: ability words ("Landfall —"), "Choose one —",
    keyword costs ("Ward—{2}", "Suspend 4—{U}").
- **" · "** stands only between separate facts on a button or label ("Lightning Bolt · {R}", "Away 7 min · in the lobby"), never inside
  a sentence: "Nothing can attack. On to Main 2." On the game screen it is only for WHO · CARD and the exceptions
  `ci/look/check-words.mjs` lists.
- **The straight apostrophe** ('), never the curly one, and "…" for an ellipsis, never three dots.
- **A full stop** ends a sentence and every news line; titles and buttons have none.

## One word for one thing

A new word for an idea that has one needs the owner.

| Idea | The word | Never |
|---|---|---|
| A game | "game", for players and administrators, on every page, in every message, email and title ("Start Game", "Abandon Game", "No games yet.") | "match" as a noun. The verb stays ("Doesn't match yet" under a password), and so do code names, addresses and stored values |
| Any decision | "Choose" | "Pick", "select", "tick". "Click" only for how to take a pick back, for a click that itself pays, and for "Click to Skip" while the game catches up |
| Turning a card | "Tap" is only the Magic tap | "Tap to skip" |
| The zone | "the battlefield" | "the board", "the table", "in play". "Table" is only the people's (voice, room) |
| The other player | their name; with no name, "your opponent" | "Seat 2" |
| The role chosen when inviting | "Player", "Admin" | "A player", "An administrator" |
| May not | "can't" | "cannot" |
| A form's boxes | "(required)", "(optional)" | "(needed)" |
| The app and version | "Proxic Arena 1.110.0" | "Proxic 1.110.0", "Arena 1.110.0" |
| Voice | "the voice chat for RudeLeft's room", "the voice chat for your table" | "RudeLeft's room's voice" |
| A length of text | "Up to 12 characters." | "letters" |
| An admin page, in a sentence | "the Reports page in Admin" | "Admin → Reports" |

A setting is described, never named by its code: "This server doesn't check for new releases. That's switched off in its
settings."

## Sentences

- **Say what the card says, and no more.** Headers printed on a card ("Choose one", "Scry 2") are titles as printed.
- **Titles:** a command for a required choice ("Choose a target creature"), a question for an optional one ("Splice a card
  onto it?", "Keep this hand?"). No bare label where the game knows more.
- **An instruction keeps every limit the card sets:** how many (exactly or "up to"), whose, "another", the order, and
  whether it may or must be done. A short line that drops one is wrong.
- **Say "target" only when the card targets** ("Choose a target creature"); a choice that does not target says "Choose a
  creature". Hexproof, shroud and ward depend on the difference. "Any target" is a creature, player, planeswalker or
  battle.
- **One fact is told three ways:** the player asked reads an instruction, the other player reads a waiting line that says
  who is doing what, and the play log reads the event. None of them ever names a card its reader may not see.
- **Use the rules' own verbs exactly:** destroyed, sacrificed, died, exiled, countered. A card put onto the battlefield is
  never "cast". Name who did it when the game knows ("Bob sacrificed ..."), and use the passive only when nobody is known.
- **4 words put something away:** "Close" puts away something you were looking at, "Cancel" leaves without doing it,
  "Stop" ends something that is running, and "Keep ..." is the no to "Are you sure?", saying what you keep ("Keep Deck").
  Never "Dismiss", "OK", "Back to ..." or "Done" for these.
- **Each button word has one meaning:** "Cancel" backs out, "Don't ..." declines something optional, "Done" ends a choice
  of several, "Pass" gives priority away, and "No" stands only beside "Yes". A result is named where it says more ("Find
  Nothing", "Keep Them"). A sentence never names a button that is not on the screen.
- **A refusal names the card and the reason** ("Mogg Flunkies can't attack alone."); the engine's own reason is used only
  when no sentence of ours fits.
- **Never talk about the screen** ("the line above"): point at the thing, not the layout.
- **No filler and no repeats:** no line that repeats the title, no "You have to choose.", no "please".
- **Articles.** "an Island", "a Forest", "the other card": a card that is a kind of thing (a basic land) takes "a" or
  "an"; a card's proper name takes none ("putting Goblin Matron into their hand").
- A name takes "'s" even when it ends in s.
- Every player is "they" and "their", never "he" or "she".
- **No code words.** No card numbers ("Grizzly Bears (68)"), no "(s)", no braces read aloud ("Tap: add one red mana.",
  never "left brace T right brace"), no Forge labels ("Damage Source:", "Zone Changer:"), no enum or id names
  ("First_strike", an `actionId`), and never the word "Forge" (admin and logs are exempt).
- **No screen-reader words at all** (AGENTS TEST-014): what a player needs to know is on the screen. A button or card that
  is only a picture is named by its hover note (UI-017), whose words follow the same rules as any other.
- The player who splits piles for somebody else's card reads what the caster will do with them, in sentences the worker
  knows by pattern. A card with no known sentence gets no line at all, never a guessed one.
- In List choices, casting a permanent spell normally reads "Cast <name>." and then the card's own words without reminder
  text, never Forge's type line ("Creature 2 / 2").

### Working rules

- **Plurals:** several cards of one name take a plural ("3 Goblin Pikers"); a name whose plural would read wrong becomes "2
  copies of Fact or Fiction". A name that starts with "The" takes no "your" or "Pat's" before it.
- **When a word is missing,** the page still never shows an id or code: a player with no name is "your opponent", an option
  with no label is "This choice".
- "None" is said only of an answer that came. A page whose read failed says what could not be loaded and offers Try Again
  ("The rooms could not be loaded."), and one still waiting says it is loading. Use the pieces in
  `frontend/src/ui/LoadState.tsx` for every new list or box.
- A fault on our side is never told as the player's mistake. Only a 401 says the email or password is incorrect; any other
  failed sign-in without its own sentence says "Signing in didn't work just now."

## Where the rules live in code

- **The helpers.** Every sentence builder uses them; none keeps its own number table.
  - Worker: `PlainWords.number`, `PlainWords.count`, `PlainWords.some`, `PlainWords.withArticle`, `PlainWords.and`
    (`PlainWords.java`, on Forge's `forge.util.Lang`).
  - Page: `numberWord`, `countWords`, `someWords`, `ordinalWord`, `timesWord`, `andList`, `symbolWords` in
    `frontend/src/base/words.ts`.
  - Server: `PlayerWords.number`, `PlayerWords.count`, `PlayerWords.waitWords` ("about 15 minutes", "a minute", "a few
    seconds") and `PlayerWords.megabytes` (`server/src/main/kotlin/net/barnflix/proxic/base/PlayerWords.kt`). A worker's
    deck-check reason is never passed on: `CardResolution.wordsFor` gives fixed words by its status ("Arena doesn't know
    this card yet.").
- **Safety net 1, the CI check over real games.** `scripts/traces/check-wording.py`, run in ci.yml over every Mechanics Lab
  trace. It reads every player-visible text field of the game frames (never Forge's `GAME_LOG`), with card and player names
  as placeholders. It fails on:
  - a dash outside the type line and quoted card text (matched against the card's own Forge script and the printed fields
    the frames carry), " (N)", "(s)", a double space, "colour" and "Forge";
  - Forge's raw search words "Looking at cards in" (ours are "You are looking at Island, ...";
    `scripts/lab/check-search-words.py`);
  - in every string, names and printed text included: Forge's placeholders "CARDNAME" and "NICKNAME" (the worker fills them
    in one place, `PlainWords.named`), a word glued to "from" ("fromBoot Nipper"), and the engine's note after a trigger's
    words, "[Label: value]" (the worker cuts it where the words are made, `PlainWords.withoutNote`; a card's own brackets,
    "[+1]:", are no label).

  `--self-test` has one case per rule.
- **Safety net 2, the worker cleanup.** `PlainWords.tidy` runs on every player-visible string the worker sends that holds
  Forge's pass-through words, after our own rewrites: `WorkerMain` (a question's prompt, labels, refusal, reasons; `about`
  through `CardNamesKept.tidyAbout`) and `CardNamesKept.tidyTexts` (every board: report window, reveal tray, stack, play
  log, notices, passing, moves, command list). It strips " (N)" card numbers (digits only: a card's own name in brackets,
  "Hazmat Suit (Used)", is kept, read from Forge's cards by `CardNamesKept.namesToKeep`), fixes "(s)" by the count beside
  it, turns a joining " - " into ": " (a type line's into the printed "—"), collapses spaces and trims. Forge's English
  file is never edited (VEND-001); Forge's own question templates are reworded in `EngineWords.forgeWords`.
- **Safety net 3, the source sweep.** `scripts/traces/check-wording.py --source`, run in ci.yml's checks job: every string
  of the player pages (`frontend/src`, read with the frontend's own TypeScript by `scripts/upkeep/page-strings.mjs`), every
  server string (`server/src/main/kotlin`) and the worker's deck-check words (`ForgeRuntime.Resolution`), with the same
  rules, number words, "match" as a noun, "cannot" and the curly apostrophe. Logs, exception messages, comments, code
  (class names, SQL, CSS, imports), development pages and tests are left out (`PAGE_EXEMPT`, `SERVER_EXEMPT`,
  `PAGE_CODE_HOLDERS`, `SERVER_CODE_HOLDERS`, `NOT_WORDS`; `check_source` applies them). On Admin's pages and routes only
  the last three rules are read (`ADMIN_WORDS`).
- **The battlefield's word list.** `ci/look/check-words.mjs` (AGENTS UI-011) fails the build on a retired word in the game
  screen's code or the worker's sentences; its `ALLOW` list names each exception and why.
- **PROTO-006.** No page behaviour and no test locator hangs on these words: tests read a window's words from the window and
  assert them; they find a card by its name bar, picture or hover note and a page control by its native role or a data
  attribute.
- Pages show the `detail` of a server error as it was sent, so a player's error sentence is corrected in the Kotlin, not on
  the page. The error code beside it is the contract and does not change with the words.
- Two page functions still read engine English, only to reword it: `winWords` (Forge's "has won due to effect of '...'")
  and `plainPrompt` (cuts "You are looking at ..."). Check both when Forge or the worker changes those sentences.
- When no pattern of ours fits an engine sentence, it is shown cleaned but unchanged in meaning, never losing a number, a
  "may", an "up to" or a target. It is also written once to the worker's log as `proxic: engine words: kind=..., card=...,
  text=...`; those lines are the list of sentences still to be worded.

## Admin pages and owner-only text

- The same rules, with two differences: the word "Forge" is allowed, and compact forms in tables and chips stay ("Pat vs
  Sam"). Times are written as on the player pages: "5 minutes ago", "up 3 days", "closes in 2 hours", "1 hour 5 min".
- No enum or exception class names, no "(s)", no server `detail` glued into the page's own sentence.
- A stored failure code is sent as the code and worded by the page (`games.ts` `REASON_WORDS`, "Problem (CODE)" in the
  tooltip as the last resort).
- For a game that stopped while it was played, Admin also shows the worker's own failure detail; no player page does.
