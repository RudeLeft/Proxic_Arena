# Player words

The rules every word a player reads in a game follows: the windows, the
play log, the act button, the close-ups and the player plate. Owner decisions 2026-11-19b (item 3) and 2026-11-20
("Keep as printed"); built by spec 0113 (the game screen) and spec 0114
(the player pages, the server's sentences a player reads, and the emails).
Spec 0115 applies them to the admin pages, the Admin API's sentences and
`arena-admin` with a lighter touch (below).

## The rules

- **Spelling: "color".** American, as on the cards: "color",
  "colorless", "gray". Never "colour".
- **Numbers: digits in our own words** (spec 0232, Phase 12 Decision 102
  S1 A; it replaced spec 0113's words one to ten). Every number in our own
  words is a digit: the windows, the notes, the play log, the plate's notes,
  the pages and the server's messages: "Draw 2 cards?", "Bob drew 7 cards",
  "2 more lands each turn", "3 triggers at once", "Choose up to 2 more
  targets", "Put 2 charge counters on Pentad Prism?", "12 Goblin tokens".
  Printed game terms and game values keep their digits as before: "Scry 2",
  "Main 1", "deals 3 damage", "20 life", "3/3". Kept as words:
  - "a" or "an" for one thing ("Draw a card?", "an extra land"), and "one"
    where an article can't stand ("Choose up to one more target", "One more
    land each turn"); the digit 1 is only the board's own figures;
  - "once" and "twice", then "3 times";
  - "first" to "tenth" ("first to resolve"), then "11th"; standings stay
    "1st", "2nd";
  - zero as "no": "no cards".

  **A card's own printed text stays exactly as printed**: its rules text,
  the close-up, a dungeon room's words, quoted Oracle text ("Draw two
  cards."). Our yes/no buttons are our words: "Draw 2 Cards" / "Don't
  Draw" (capitals: `docs/development/CAPITALS.md`) over a card that says
  "you may draw two cards".
- **Lists** (spec 0232, Decision 101 S3a): "A", "A and B", "A, B and C",
  never "A and B and C"; one helper on each side (`andList` / `orList`,
  `PlainWords.and` / `PlainWords.or`).
- **Dates and times** (spec 0232, Decision 101 S3c and S3d): written by the
  game, never by the viewer's computer language, so every viewer reads the
  same: month first, short, "Dec 17", the year only when it is not this
  year ("Nov 28, 2025"); a deadline keeps its weekday the same way ("Sun,
  Dec 20"); the 12-hour clock with no leading zero, "4:07 PM", "7:14 AM";
  together "Dec 17, 4:07 PM". One formatter: `frontend/src/base/dates.ts`
  (`gameDate`, `gameDay`, `gameTime`, `gameDateTime`), in the viewer's own
  time zone; the server's emails write the same style in UTC
  (`EmailFrame.until`: "Thu, Dec 17 at 8:19 PM UTC").
- **Short times** (spec 0244, Decision 107 S4): "29 min", "1 hour", "17
  hours", "less than 1 minute", never "29m" or "17 h" (`shortTime` in
  `words.ts`); a log's line has its seconds too, "4:07:32 PM".
- **One word for one thing** (spec 0244, Decision 107 S4): "game", never
  "match", on every page, in every server message and email, in a title and in
  hidden text, for players and administrators alike. The verb stays ("Doesn't
  match yet" under a password). "Choose", not "Pick"; "(required)" beside
  "(optional)"; "Player" and "Admin"; "Proxic Arena 1.110.0"; "the voice chat
  for RudeLeft's room"; "can't", never "cannot"; the straight apostrophe; a
  news line ends with a full stop. The list:
  `docs/features/wording/0244-wording-table.md`. Code names, addresses and
  stored values keep "match".
- **Articles.** "an Island", "a Forest", "the other card": a card that
  is a kind of thing (a basic land) takes "a" or "an"; a card's proper
  name takes none ("putting Goblin Matron into their hand").
- **Dashes.** Our own sentences never use one: no em or en dash, no
  " -- ", no spaced hyphen " - ". Two exceptions, both printed:
  - the type line keeps its dash, as printed: "Creature — Human Knight";
  - printed card text quoted in a label or window keeps its own dashes:
    ability words ("Landfall —"), "Choose one —", keyword costs
    ("Ward—{2}", "Suspend 4—{U}").
- **" · "** only between separate facts on a button or label
  ("Lightning Bolt · {R}", "Away · 3 min"), never inside a sentence:
  "Nothing can attack. On to Main 2.", not "Nothing can attack · to
  Main 2".
- **No code words.** No card numbers ("Grizzly Bears (68)"), no "(s)",
  no braces read aloud ("Tap: add one red mana.", never "left brace T
  right brace"), no Forge labels ("Damage Source:", "Zone Changer:"), no
  enum or id names ("First_strike", an `actionId`), no "Seat 2" for a
  player, and never the word "Forge" (admin and logs are exempt).
- **Capital letters** (spec 0290, owner 2026-12-25, Decision 166; it
  replaces spec 0151's rule for titles alone): titles, buttons, menus,
  settings and labels have their main words capitalized; notes, statuses
  and messages only their first word. `docs/development/CAPITALS.md`.
- **No screen-reader words at all** (spec 0247, Decision 109; since spec
  0260, Decision 125, none are left: AGENTS TEST-014): what a player needs
  to know is on the screen. A button or card that is only a picture is
  named by its hover note (UI-017, Decision 127), whose words follow the
  same rules as any other.
- Every player is "they" and "their", never "he" or "she".
- Several cards of one name take a plural ("3 Goblin Pikers"); a name whose plural would read
  wrong becomes "2 copies of Fact or Fiction". A name that starts with "The" takes no "your" or
  "Pat's" before it.
- "None" is said only of an answer that came. A page whose read failed says what could not be
  loaded and offers Try Again ("The rooms could not be loaded."), and one still waiting says it
  is loading. Use the pieces in `ui/LoadState.tsx` for every new list or box.
- The player who splits piles for somebody else's card reads what the caster will do with them,
  in sentences the worker knows by pattern. A card with no known sentence gets no line at all,
  never a guessed one (owner's choice).
- In List choices, casting a permanent spell normally reads "Cast <name>." and then the card's
  own words without reminder text, never Forge's type line ("Creature 2 / 2"). (owner's choice)
- When a word is missing, the page still never shows an id or code: a player with no name is
  "the other player" ("Your opponent" on the result), an option with no label is "This choice".
- A fault on our side is never told as the player's mistake. Only a 401 says the email or
  password is incorrect; any other failed sign-in without its own sentence says "Signing in
  didn't work just now."
- An instruction keeps every limit the card sets: how many (exactly or "up to"), whose,
  "another", the order, and whether it may or must be done. A short line that drops one is
  wrong. (owner's choice)
- Say "target" only when the card targets ("Choose a target creature"); a choice that does not
  target says "Choose a creature". Hexproof, shroud and ward depend on the difference. (owner's
  choice)
- One fact is told three ways: the player asked reads an instruction, the other player reads a
  waiting line that says who is doing what, and the play log reads the event. None of them ever
  names a card its reader may not see. (owner's choice)
- Use the rules' own verbs exactly: destroyed, sacrificed, died, exiled, countered. A card put
  onto the battlefield is never "cast". Name who did it when the game knows ("Bob sacrificed
  ..."), and use the passive only when nobody is known. (owner's choice)
- Each button word has one meaning: "Cancel" backs out, "Don't ..." declines something optional,
  "Done" ends a choice of several, and "No" stands only beside "Yes". A sentence never names a
  button that is not on the screen. (owner's choice)
- A refusal names the card and the reason ("Mogg Flunkies can't attack alone."); the engine's
  own reason is used only when no sentence of ours fits. (owner's choice)
- A name takes "'s" even when it ends in s. (owner's choice)

## Where the rules live in code

- **The helpers.** Worker: `PlainWords.number`, `PlainWords.count`,
  `PlainWords.some`, `PlainWords.withArticle`, `PlainWords.and`
  (`forge-worker/.../game/report/PlainWords.java`, on Forge's
  `forge.util.Lang`). Page: `numberWord`, `countWords`, `someWords`,
  `ordinalWord`, `timesWord`, `andList`, `symbolWords` in
  `frontend/src/base/words.ts` (`manaWords` and `manaTextWords`, which only
  made screen-reader words, went with spec 0260 item 4). Every sentence
  builder uses them; none keeps its own number table.
- **Safety net 2, the worker cleanup.** `PlainWords.tidy` runs on every
  player-visible string the worker sends that holds Forge's pass-through
  words, after our own rewrites: `WorkerMain` (a question's prompt,
  labels, refusal, reasons; `about` through `CardNamesKept.tidyAbout`) and `CardNamesKept.tidyTexts` (every
  board: report window, reveal tray, stack, play log, notices, passing,
  moves, command list). It strips " (N)" card numbers (digits only: a
  card's own name in brackets, "Hazmat Suit (Used)", is kept, read from
  Forge's cards by `CardNamesKept.namesToKeep`), fixes "(s)" by the count
  beside it, turns a joining " - " into ": " (a type line's into the
  printed "—"), collapses spaces and trims. Forge's English file is never
  edited (VEND-001); Forge's own question templates are reworded in
  `EngineWords.forgeWords`.
- **Safety net 1, the CI check.** `scripts/traces/check-wording.py`, run in
  ci.yml over every Mechanics Lab trace: it reads every player-visible
  text field of the game frames (never Forge's `GAME_LOG`), with card and
  player names as placeholders, and fails on a dash outside the type line
  and quoted card text (matched against the card's own Forge script and
  the printed fields the frames carry), " (N)", "(s)", a double space,
  "colour" and "Forge", and on Forge's raw search words "Looking at cards
  in" (2026-12-07: a library search was asked "Evolving Wilds: Looking at
  cards in Island, ..."; the worker says W1-189's "You are looking at
  Island, ..." instead, `scripts/lab/check-search-words.py`). Since spec 0205
  it also fails on Forge's placeholders "CARDNAME" and "NICKNAME" and on a
  word glued to "from" ("fromBoot Nipper"), read in every string of those
  frames, names and printed text included; the worker substitutes the
  placeholders in one place, `PlainWords.named`. Since spec 0207 (Phase 12
  Decision 74) it also fails on the engine's note after a trigger's words,
  "[Label: value]" ("[Number Attackers: [Raffine, Scheming Seer, Grizzly
  Bears]]"), read in every string as well; the worker cuts it where the
  words are made, `PlainWords.withoutNote` (a card's own brackets, "[+1]:",
  are no label). `--self-test` has one case per rule.
- **Safety net 3, the source sweep** (spec 0114). `scripts/traces/check-wording.py
  --source`, run in ci.yml's checks job: every string of the player pages
  (`frontend/src`, read with the frontend's own TypeScript by
  `scripts/upkeep/page-strings.mjs`), every server string
  (`server/src/main/kotlin`) and the worker's deck-check words
  (`ForgeRuntime.Resolution`), with the same rules (no dash outside the
  type line, no "(s)", no "colour", no "Forge"). Admin pages and
  `arena-admin`, logs, exception messages, comments and code (class
  names, SQL, CSS, imports) are left out, and so are the development pages and tests (`PAGE_EXEMPT`,
  `SERVER_EXEMPT`, `PAGE_CODE_HOLDERS`, `SERVER_CODE_HOLDERS` and
  `NOT_WORDS` in `scripts/traces/check-wording.py`; `check_source` applies them).
  Since spec 0244 three rules are read on Admin's pages and routes too
  (`ADMIN_WORDS`): "match" as a noun, "cannot" and the curly apostrophe.
- **The server's helpers.** `PlayerWords.number`, `PlayerWords.count`,
  `PlayerWords.waitWords` ("about 15 minutes", "a minute", "a few
  seconds") and `PlayerWords.megabytes`
  (`server/.../proxic/base/PlayerWords.kt`). A worker's deck-check reason is
  never passed on: `CardResolution.wordsFor` gives fixed words by its
  status ("Arena doesn't know this card yet.").
- **Admin pages and owner-only text (spec 0115, the lighter touch).** The
  same rules, except that the word "Forge" is allowed (admin and logs are
  exempt) and the compact short forms in admin tables and chips are kept
  (owner 2026-11-20, "Keep short forms"): "3h ago", "2d 5h", "in 2 h",
  "Pat vs Sam". *(2026-12-22, a documentation check: the time short forms are gone; since spec 0244
  (1.111.0), and spec 0262 for a game's length, Admin writes the same time words as the player pages:
  "5 minutes ago", "up 3 days", "closes in 2 hours", "1 hour 5 min". "Pat vs Sam" stays.)* No enum or exception class names, no "(s)", no server
  `detail` glued into the page's own sentence. A stored failure code is
  sent as the code and worded by the page (`games.ts` `REASON_WORDS`,
  "Problem (CODE)" in the tooltip as the last resort). For a game that
  stopped while it was played, Admin also shows the worker's own failure
  detail; no player page does. The admin pages stay outside the
  CI source sweep (`PAGE_EXEMPT`, `SERVER_EXEMPT`).
- **PROTO-006.** No page behaviour and no test locator hangs on these
  words: tests read a window's words from the window and assert them; they
  find a card by its name bar, picture or hover note (Decision 127) and a
  page control by its native role or a data attribute.
- Pages show the `detail` of a server error as it was sent, so a player's error sentence is
  corrected in the Kotlin, not on the page. The error code beside it is the contract and does
  not change with the words.
- Two page functions still read engine English, only to reword it: `winWords` (Forge's "has won
  due to effect of '...'") and `plainPrompt` (cuts "You are looking at ..."). Check both when
  Forge or the worker changes those sentences.
- When no pattern of ours fits an engine sentence, it is shown cleaned but unchanged in meaning,
  never losing a number, a "may", an "up to" or a target. It is also written once to the
  worker's log as `proxic: engine words: kind=..., card=..., text=...`; those lines are the list
  of sentences still to be worded.
