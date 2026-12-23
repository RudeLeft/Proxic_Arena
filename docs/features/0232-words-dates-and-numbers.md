# 0232 — Words, dates and numbers: "A, B and C", one date and time style, digits in our own words

**Status:** **Under Phase 12 Decisions 101 and 102** (owner, by prompt, 2026-12-17: Canvas 42
section 3, S3a, S3c and S3d; Canvas 43 section 1, S1 A). Frontend, worker and server words, and the
word checks; no engine patch, no layout. **Built (on main), released in 1.110.0.**
**Follows:** `docs/history/phases/phase-12/PHASE_12_DECISIONS.md` Decisions 101 and 102; Canvas 42 section 3 and
Canvas 43 section 1 (`local/notes/phase-12/canvases/canvas-42-buttons-notes-words/`,
`canvas-43-digits-page-buttons/`, with the survey `tools/survey.txt` and `tools/classified.json`;
on the owner's PC); `docs/architecture/PLAYER_WORDS.md`; AGENTS UI-011.
**Out of scope:** the hover notes (Decision 101 S2) and the button look (Decision 102 S2) are other
specs; spec 0231 (the window shell) is built beside this one and owns the windows' frames.

## Why

- **Lists.** The game's rule is "A, B and C", and almost every list followed it. Two places joined
  every item with "and": the "Targeting …" line of the "Use this triggered ability?" window
  ("Targeting Grizzly Bears and Llanowar Elves and Pat") and a card's "Chosen:" note with three or
  more things chosen. Thirteen more places built the same list by hand.
- **Dates and times.** Six date styles, four of them following the language the viewer's computer is
  set to, so two people could see the same page with different dates ("Dec 17" on the Hall, "17 Dec"
  in the admin's delete box, "Dec 17, 19:47" or "17 Dec, 19:47" in Admin, Games). Chat and most of
  Admin used the 24-hour clock; the link code, the admin's report list and the invitation followed
  the computer.
- **Numbers.** The words-one-to-ten rule (spec 0113) left a play log reading "You drew two cards",
  "Pat dealt 3 damage to you", "Pat gained 4 life": three counts, two styles, in three lines. The
  survey found about 360 number places, 9 already off the old rule, and 69 number words typed
  straight into sentences.

## What changed

### 1. Lists read "A, B and C" everywhere (Decision 101 S3a)

- The "Targeting …" line (`TriggerWindows.tsx`) and the "Chosen:" note (`states.ts`) use the one
  list helper, `andList` in `frontend/src/words.ts`.
- The hand-made lists now use it too: `states.ts` (seven more: a duration's clauses, must-block, a
  perpetual change's keywords, colors and types, the sticker line, goaded by), `closeUpLines.ts`
  and `marks.tsx` (their own copies removed), `DiceWindows.tsx` (the rolls), `Board.tsx` (a card's
  attachments), `QuestionWindows.tsx` (its exported copy removed), and `orList` for the protection
  colors (`marks.tsx`).
- The worker's counterpart is `PlainWords.and`: the reveal line (`revealSaid`) and the trample line
  (`trampleKept`) use it instead of their own joins, and `GeneratedControllerBase.about` (the
  admin's record) no longer joins with "and" twice.

### 2. One date and time style, written by the game (Decision 101 S3c, S3d)

`frontend/src/dates.ts` is the one formatter: `gameDate` ("Dec 17", the year only when it is not
this year, "Nov 28, 2025"), `gameDay` (a deadline's weekday, "Sun, Dec 20"), `gameTime` (the
12-hour clock with no leading zero, "4:07 PM", "7:14 AM") and `gameDateTime` ("Dec 17, 4:07 PM").
It writes its own month and day names, so no viewer's computer language changes them; the time zone
is the viewer's own clock (a date-only value such as the delete box's "2026-12-17" is read in UTC
so its day never moves).

| Place | File | Today | Now |
|---|---|---|---|
| The Hall's record cards, rivalries, badges | `hall.ts` `dayText` | "Dec 17" (fixed US) | "Dec 17" (the same; "Nov 28, 2025" from another year) |
| The Belt: Hall, lobby, Admin's Belt box | `hall.ts` `shortDate` | "Sun, Dec 20" | "Sun, Dec 20" (the same, now the game's own) |
| A season badge's end | `HallPage.tsx` | "This season ends Jan 1" | "This season ends Jan 1, 2027" (next year) |
| Deck Depot | `DecksPage.tsx` `sentOn` | "Sent Dec 17" | "Sent Dec 17" |
| Admin, delete box | `admin.ts` `dayText` | "ended before 17 Dec" | "ended before Dec 17" |
| Admin, Games | `AdminPage.tsx` `when` | "Dec 17, 19:47" / "17 Dec, 19:47" (by computer) | "Dec 17, 7:47 PM" |
| Admin, Sign-Ins and people | `AdminPage.tsx` `clock` | "19:47" | "7:47 PM" |
| Admin, Reports | `AdminReports.tsx` `when` | "Dec 6, 02:31 AM" (by computer) | "Dec 6, 2:31 AM" |
| Linked computers (Account, Admin) | `devices.ts` `shortDate` | "Dec 17" / "17 Dec" (by computer) | "Dec 17" |
| The link code's "until" | `devices.ts` `clockTime` | "until 8:21 PM" / "until 20:21" (by computer) | "until 8:21 PM" |
| Admin, the invitation's "until" | `AdminInvites.tsx` | "Thursday, December 17 at 08:19 PM" (by computer) | "Thu, Dec 17 at 8:19 PM" |
| Invitation and account emails | `AccountEmails.kt` `EmailFrame.until` | "Thursday 17 December at 20:19 UTC" | "Thu, Dec 17 at 8:19 PM UTC" |
| Lobby and game chat, "Edited at" | `LobbyChat.tsx` `timeOf` | "16:07", "07:14" | "4:07 PM", "7:14 AM" |

The admin's report viewer keeps its log file's raw clock (a log line, not the game's words); the
date box in the delete form is the browser's own control.

### 3. Every number in our own words is a digit (Decision 102 S1 A)

- **The helpers.** `numberWord` and `capitalNumber` (`frontend/src/words.ts`),
  `PlainWords.number` and `capitalNumber` (worker) and `PlayerWords.number` (server) write digits.
  One thing stays a word: "a"/"an" (`someWords`, `PlainWords.some`, unchanged), or "one" where an
  article can't stand ("Choose up to one more target", "One more land each turn"; the digit 1 is
  only the board's own figures). `timesWord` keeps "once" and "twice", "3 times" from three;
  `ordinalWord` keeps "first" to "tenth"; zero is "no cards" (`countWords`, and now
  `PlainWords.count` too). These helpers carry about 180 page uses, 120 worker uses and 30 server
  uses, so every window, note, play-log line, plate note and server message they build follows
  the rule at once.
- **The typed-in words** (the survey's 69, and the others the new check found): about 50 on the
  pages and game screen (the Hall's badge rules and empty-board line, "Last 5", the season help,
  the lobby's away line, the mulligan hint, "Split these into 2 piles", the menace and lure notes,
  the poison loss line, the plate's own number list, "Shown after 5 games", "the 4 things" in the
  Discord box), 5 in the worker ("can't attack unless 2 other creatures attack", the menace
  refusal, the Forage cost), 12 in the server (the test-deal limits, "a 2-player game", the deck
  file's "2 files with the same name").
- **The yes/no buttons** (spec 0221) follow: "Draw 2 cards?" with "Draw 2 cards" / "Don't draw";
  the card's own close-up still says "you may draw two cards".
- **Kept exactly as printed:** card rules text, close-ups, a dungeon room's words ("Put two +1/+1
  counters on target creature"), quoted Oracle text, and the engine's keyword lines the worker
  reads (never shown).
- Two numbers side by side are avoided: "Roll 2 dice with 6 sides" (was "two six-sided dice").

### The before and after, by sentence kind (real examples)

| Kind | Before | After |
|---|---|---|
| A list of three (trigger window) | Targeting Grizzly Bears and Llanowar Elves and Pat | Targeting Grizzly Bears, Llanowar Elves and Pat |
| A card's "Chosen:" note | Chosen: red and Elf and Counterspell and Lightning Bolt | Chosen: red, Elf, Counterspell and Lightning Bolt |
| Yes/no window (spec 0221) | Draw two cards? · DRAW TWO CARDS · DON'T DRAW | Draw 2 cards? · DRAW 2 CARDS · DON'T DRAW |
| Play log, draws | Alice drew seven cards | Alice drew 7 cards |
| Play log, scry | Bob scried 3, keeping one on top and putting two on the bottom | Bob scried 3, keeping one on top and putting 2 on the bottom |
| Report window, a look at the top | RudeLeft looked at the top two cards of their library, … | RudeLeft looked at the top 2 cards of their library, … |
| Report window, trample kept | Bob put three on your Grizzly Bears and two on your Llanowar Elves; none trampled over. | Bob put 3 on your Grizzly Bears and 2 on your Llanowar Elves; none trampled over. |
| Plate note (extra lands) | Two more lands each turn | 2 more lands each turn |
| Plate note, dungeons | Dungeons completed: three | Dungeons completed: 3 |
| Counters, close-up and badge | Two +1/+1 counters · From three +1/+1 counters | 2 +1/+1 counters · From 3 +1/+1 counters |
| Triggers | Goblin Arsonist · three triggers at once | 3 triggers at once |
| Targets | Choose up to two more targets · Done with two targets | Choose up to 2 more targets · Done with 2 targets |
| Choose-modes title | Choose one to three (two chosen) | Choose one to 3 (2 chosen) |
| Opening hand | Keep these seven · Draw seven again and put one back | Keep these 7 · Draw 7 again and put one back |
| Costs | Put two +1/+1 counters on Weaponcraft Enthusiast? · Pay it three times | Put 2 +1/+1 counters on Weaponcraft Enthusiast? · Pay it 3 times |
| Energy | You have three energy. | You have 3 energy. |
| Attack refusal | Goblin Goon can't attack unless two other creatures attack. Choose two more attackers with it. | Goblin Goon can't attack unless 2 other creatures attack. Choose 2 more attackers with it. |
| Sigil notes | It can't be blocked except by two or more creatures. | It can't be blocked except by 2 or more creatures. |
| Game end | Bob got ten poison counters | Bob got 10 poison counters |
| Screen reader | Bob's hand, seven cards · one generic and two red | Bob's hand, 7 cards · one generic and 2 red |
| Hall | Last five · Nobody is ranked yet: five finished games … · 3 of five | Last 5 · Nobody is ranked yet: 5 finished games … · 3 of 5 |
| Badges | Won after falling to three life or less. · Played ten games, then 25 for Veteran | Won after falling to 3 life or less. · Played 10 games, then 25 for Veteran |
| Belt | Defend by Sun, Dec 20 · two days left · Finish a game every three days | Defend by Sun, Dec 20 · 2 days left · Finish a game every 3 days |
| Admin, the Belt | Pat holds it · defended 1 time | Pat holds it · defended once (as the Hall says it) |
| Admin, Games and Reports | 18/12/2026, 06:43 (the computer's language) | Dec 18, 6:43 AM |
| Lobby and game chat | 06:41 or 6:41 AM (the computer's language) | 6:41 AM |
| Deck Depot, linked computers | Sent 18 Dec · Linked 18/12/2026 | Sent Dec 18 · Linked Dec 18 |
| Email deadline | Thursday 17 December at 20:19 UTC | Thu, Dec 17 at 8:19 PM UTC |
| Server message, waits and resets | about two minutes · sent five resets today · out of three devices | about 2 minutes · sent 5 resets today · out of 3 devices |
| Lobby | You were away for ten minutes, so you left the room. · Away for seven minutes | You were away for 10 minutes, so you left the room. · Away for 7 minutes |
| Account | At least 12 characters: two more to go · Shown after five games | At least 12 characters: 2 more to go · Shown after 5 games |
| Server message | Open Format allows at most four copies of "Lightning Bolt". This deck has five. | Open Format allows at most 4 copies of "Lightning Bolt". This deck has 5. |
| Server message | Open Format is a two-player game. · At most seven cards for a hand. | Open Format is a 2-player game. · At most 7 cards for a hand. |
| Kept: one thing | Draw a card? · Choose up to one more target · Pay it once | the same |
| Kept: order words, standings | first to resolve · 1st, 2nd | the same |
| Kept: zero | no cards in graveyard | the same |
| Kept: the card's own text | (close-up) Divination: "Draw two cards." | the same |

## The check

- **`ci/check-words.mjs`** (AGENTS UI-011's gate; the game screen, `matchText.tsx` and every worker
  string) has a new rule, "number word": a number word from "two" up ("two" to "twenty", the tens,
  "hundred", "thousand") in our own words fails. Quoted text ("…you may draw two cards") is a card's
  own and is not read; "a"/"an", "one", "once", "twice", "first" to "tenth", "both" and "no cards"
  are kept words and never caught; "Two-Headed Giant" is a format's name. Its allow list holds two
  engine strings the worker only matches (Forge's keyword line "CARDNAME must be blocked by two or
  more creatures if able." and the "Two"/"Three" first words that read on in lower case). Self-test:
  15 new cases (5 caught, 10 clean).
- **`scripts/check-wording.py --source`** (the other pages and the server's messages) has the same
  rule, and reads a lowercase run of words it used to pass over as a class list (" of five", JSX
  text beside a value; an id such as "five-gems" has no space and is never read). Self-test: four
  new page cases and two server cases.
- **Bite checks** (each planted, run, then put back; the repository is clean after each):

  | Planted | Check | Result |
  |---|---|---|
  | `OpeningHand.tsx`: "Draw seven again and put … back" | `node ci/check-words.mjs` | caught: `OpeningHand.tsx: number word … "Draw seven again and put ${...} back"`, exit 1 |
  | `YesNoWords.java`: "Investigate three times?" | `node ci/check-words.mjs` | caught: `YesNoWords.java: number word … "Investigate three times?"` |
  | `hall.ts`: "five games to be ranked" | `check-wording.py --source` | caught: `hall.ts: number (five)`, 1 hit |
  | `TestDeals.kt`: "At most seven cards for a hand." | `check-wording.py --source` | caught: `TestDeals.kt: number (seven)`, 1 hit |
  | the number rule in `check-words.mjs` returning false | `--self-test` | fails: "number word: expected 1 fault(s), got 0" |
  | the number rule in `check-wording.py` removed | `--self-test` | fails: the source rules miss `('Deck.kt','number')` and both `('Page.tsx','number')` |
  | `dates.ts`: a leading zero on the hour | `vitest dates.test.ts` | 2 fail: "expected '04:07 PM' to be '4:07 PM'" |
  | `dates.ts`: day before month | `vitest dates.test.ts` | 4 fail: "expected '17 Dec' to be 'Dec 17'" |

## Rules and boundaries

- **Presentation only.** Every count is the count the game gave; no question, answer, option,
  timing, cost, target or hidden fact changes (RULES_FIDELITY.md row 0232).
- A card's printed text is never changed (UI-011); no "Forge" in player text.
- No layout, colour, layer or motion change; the window frames are spec 0231's.

## Acceptance tests

- **F-0232-A (lists):** `wording0113a.test.tsx` "three targets read 'A, B and C'";
  `fixes0196.test.tsx` the Chosen note; `words.test.ts` `andList`.
- **F-0232-B (dates):** `dates.test.ts`: month first, the year only for another year, the weekday
  for a deadline, the 12-hour clock with no leading zero, a date-only value in UTC, every page
  helper (Hall, Belt, linked computers, the link code, the delete box) through it, and no page
  asking the computer's language (`toLocaleDateString`/`toLocaleTimeString`) but the report
  viewer's log; the server's `EmailFrame.until` in `AccountEmails0232Test`.
- **F-0232-C (digits):** `words.test.ts`, `TidyTest`, `Words0113Test`, `Words0221Test`,
  `PlayLogTest`, `TrampleTest` and the page tests whose words changed (about 180 expectations);
  on the server `Words0114Test` "spec 0232 numbers are digits, one thing is one" (`PlayerWords.number`,
  `count`, `waitWords`) and the message tests whose words changed (`Words0114DeckTest`,
  `Words0115Test`, `Sideboard0215Test`, `MatchPreflightTest`, `PasswordResetTest`, `AdminToolTest`,
  `HallTest`, `HallConcessionTest`, `ReportMailTest`).
- **F-0232-D (the check):** `node ci/check-words.mjs --self-test`,
  `python scripts/check-wording.py --self-test`, both clean over the repository.
- **E2E:** the specs whose expected words changed are updated (belt-records, match-card-trays,
  match-card-words, match-choosing, match-clicks, match-clicks-0177, match-closeup, match-dice,
  match-modes-doing, match-numbers, match-sideboard, match-trample, match-trample-walkers,
  match-what-happened, match-wording, match-wording-pages, match-words-0221).
- **One real-click game** on local stack C (2026-12-18, RudeLeft and Pat, real clicks; the host
  dealt Azusa, Lost but Seeking and Consecrated Sphinx), shots in
  `local/notes/phase-12/shots/0232/`, each looked at:
  - `01-lobby-chat-time.png`: lobby chat times "4:07 PM", "7:14 AM"; the Belt line "defend by Sun, Dec 20".
  - `02-deck-depot-sent.png`: "SENT DEC 18".
  - `03-plate-note-2-more-lands.png`: the plate note "2 more lands each turn · You may play 2 extra
    lands on each of your turns. From Azusa, Lost but Seeking, while it stays."
  - `04-yes-no-draw-2-cards.png`: "Draw 2 cards?" with "DRAW 2 CARDS" / "DON'T DRAW"; the Sphinx's
    own text beside it stays "you may draw two cards".
  - `05-game-chat-time.png`: game chat "RudeLeft 6:41 AM".
  - `06-play-log-digits.png`: "Pat drew 7 cards", "RudeLeft drew Forest, Island, … Island and Forest",
    "RudeLeft drew Island and Forest".
  - `07-hall.png`: "Defend by Mon, Dec 21 · 2 days left", "every 3 days", records "Dec 17", "Dec 5".
  - `08-link-code-until.png`: "It works once, until 6:53 AM".
  - `09-linked-computer-date.png`: "Linked Dec 18 · not used yet".
  - `10-admin-games.png`: "Dec 18, 6:43 AM", "3 turns · 2 min".
  - `11-admin-records-delete-box.png`: the Belt "Defend by Mon, Dec 21 · 2 days left" (this shot
    found "defended 1 time", fixed to "defended once").
  - `12-admin-reports.png`: "Dec 6, 2:31 AM".

*(2026-12-22, a documentation check: the "Screen reader" row's words went with every other screen-reader piece in spec 0260 item 4 (Decision 125, AGENTS TEST-014); nothing on the screen changed.)*
