# The capitals standard

This standard is the owner's choice: ask before changing it. AGENTS UI-022 points here.

**What names a thing or does something has its main words capitalized. What is read starts with a capital, like any
sentence.** All capitals are only for the 12 px labels.

| How | Where | Examples |
|---|---|---|
| **Main Words** | Names of pages, menu tabs, panels and sections; badges; buttons; a game window's title and its buttons; the act button's big word; a message's title at the top of a page; menu choices, switches, settings, box labels, columns, filters; a question that asks before doing something | "Deck Depot", "Put in Deck Depot", "Which Resolves First?", "Keep This Hand?", "To Blocks", "Email New Reports", "Mana Value" |
| **First word only** | Short notes under a number or a name; statuses; hover notes; the line under a button's word; a hint inside a box; explanations; messages; chat and log lines; emails, their subject and heading too | "Nobody away", "In the lobby", "Your move", "2 attackers, 7 power" |
| **ALL CAPITALS** | The 12 px labels (the style does it, never the words), and a word a person types to confirm | "ONLINE NOW", "RESET" |
| **As written** | Players', decks' and cards' names; a card's printed words, a listed choice of a card's included; addresses; quoted words | "big mike's Hand", "Target creature gets -2/-2 until end of turn" |

## Main words

- Every word, except the joining words: a, an, the, and, or, of, in, on, at, to, for, with, from, by.
- A joining word has a capital when it comes first, last, or first after a colon: "Keep It On", "Bob: In Effect for Them".
- A word joined by a hyphen has both: "Sign-Ins", "Face-Down".
- Words that carry on from a name in a line stay small: "Pat beat RudeLeft on turn 5".

## In a sentence

- Names keep their capitals: Deck Depot, Deck Builder, Hall of Champions, Champion's Belt, Open Format, Commander,
  Game Changers, Scryfall, Discord, Main 1, Main 2. So do PDF, CPU and GB.
- Ordinary Magic words stay small ("the battlefield", "a creature", "your graveyard"), and so does "the lobby".
- A sentence that is said ends with a full stop. Titles, buttons, labels and short notes don't. A button that is a
  whole sentence keeps its full stop and reads as one: "End the game. You win."

## Where it is done, and what checks it

- **The pages** write their words with their capitals.
- **A game window's title and buttons** are capitalized where they are drawn, by `Titled`
  (`frontend/src/battlefield/windows/Titled.tsx`, `mainWords` in
  `frontend/src/base/words.ts`), because the same words are also said inside a
  sentence. It leaves sentences, quoted words, a card's printed words and the game's players and cards alone.
- `node ci/look/check-capitals.mjs` in CI's checks job reads every button, title, heading, column, menu choice and
  label of the pages. Notes, statuses and sentences are checked by eye.
- `frontend/src/testing/mainWords.test.ts` holds the rule; `typeScale.test.ts` holds "all capitals only on the 12 px labels".
