# The font standard

The two tables of looks below are the owner's choice: ask before changing them. AGENTS UI-021 points here.

**Beleren gives something its name. Source Serif 4 is for everything you read, count or type.** There is no third font.

| What | Font | Size on the page |
|---|---|---|
| A page's title | Beleren | 28 |
| A panel's or window's title | Beleren | 22 |
| A player's name standing alone | Beleren | 18 (22 or 28 as a headline) |
| A deck's name | Beleren | 18 (22 for the open deck, 28 as Deck Depot's headline) |
| The top menu, the gold main button | Beleren | 18 (a small gold button, or one in a game window, 16) |
| Victory, Defeat | Beleren | 80 |
| The words drawn on a card, a card's name as a headline | Beleren | follows the card |
| Reading text, settings, inputs, other buttons | Source Serif 4 Regular; Semibold for a setting's name or a button | 16 (a small button 14) |
| Notes, tooltips, chat, rows, a setting's note | Source Serif 4 Regular; Semibold for a name in a row | 14 |
| Statistics | Source Serif 4 Semibold | 16; the main number 22; a record 28 |
| A small label above or beside something | Source Serif 4 Semibold, capitals, spaced 0.06em | 12 |
| Life totals | Source Serif 4 Bold | 48 |
| The piles' names on a player's plate | Source Serif 4 Semibold | 12 |

The game's side rail is drawn 1.2 times on a 1080-high screen, so its 48 and 12 are 40 and 10 in `styles.css`.

A player's, deck's or card's name inside a sentence, a chat line or a long list stays Source Serif 4, as the words round it.

## Boxes and windows outside the game

| What | Its look |
|---|---|
| A text box or pick-list, on every page (Sign In too) | 40 high, 8 px corners |
| A window | Its own name first ("Deck Stats: New Deck"), a line under the title, the one × (`WindowClose.tsx`) when it is only to look at, else Cancel first and the gold button last |

Checked by `deck-builder-looks.spec.ts`.

## The rules

| Rule | Checked by |
|---|---|
| Two fonts, both sent with the app, named once in `frontend/src/styles.css` (`--pa-card` Beleren, `--pa-text` Source Serif 4, called "Proxic Reading" there) | `typeScale.test.ts`, `look.test.ts` |
| Eight sizes: 12, 14, 16, 18, 22, 28, 48, 80 (`--pa-size-*`; words drawn on a card follow the card) | `typeScale.test.ts` |
| Regular 400 and Semibold 600; Bold 700 for the life totals alone | `typeScale.test.ts` |
| Capitals are only the 12 px labels, spaced one way (`--pa-track-label`) | `typeScale.test.ts` |
| Digits have equal widths, so a changing number doesn't shake | by eye |
| A sign neither font has is drawn (`frontend/src/ui/Sign.tsx`), never typed. Emoji in the chat stay | by eye |
| Emails ask for Source Serif 4 and use 12, 14, 16 and 22; a mail program may show its own font | by eye |

- The text sizes are written in `rem`, so a player's own browser text size is followed (owner's
  choice). Checked by `typeScale.test.ts`.
- Source Serif 4 comes twice: small files with the everyday letters, declared last so they are used
  first, and whole files for the rest. Both name their letters in `unicode-range`; without that
  list on the whole files, one emoji would fetch over 60 KB and still not be in it.
- Its files are the small-text version, drawn at 102.2% so it looks as it did when the owner chose it; the large-text
  version is thinner and narrower. Its license keeps the name "Source" for unchanged files, so the cut ones are named
  "Proxic Reading".
