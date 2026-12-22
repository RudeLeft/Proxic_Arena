# 0234 — One hover note, one button look

**Status:** **Approved by the owner 2026-12-17 (by prompt; Phase 12 Decision 101 S2 A and Decision
102 S2 A).** **Built (on main), released in 1.110.0.**
**Follows:** spec 0231 (one window shell: `WindowButton` is where both decisions attach), spec 0185
(the plate's sigil note), spec 0171 (one window look), specs 0223 and 0226 (the look list,
`look-tokens.css`), spec 0132 (the pages' button family).
**Canvases:** Canvas 42 sections 1 and 2 (`local/notes/phase-12/canvases/canvas-42-buttons-notes-words/`,
the 28 places) and Canvas 43 section 2 (`local/notes/phase-12/canvases/canvas-43-digits-page-buttons/`,
the page measurements), on the owner's PC.
**Built beside:** specs 0232 (words, dates and numbers) and 0233 (words when a picture fails, on
pages). This spec touches the notes and the buttons only.

## Why

Twenty-eight controls in a game showed the browser's own grey tooltip (`title=`): small, slow, in
the system's font, and on some computers never at all. The game already had its own note, the one
the sigils and the Monarch mark use (a title and a line, in the window family). Decision 101 S2 A:
"the game's own note on all 28 controls ... and one for the companion card on the plate."

The pages (lobby, Deck Depot, Account, Admin, sign-in, join, the Hall, status) drew their buttons
in an older brass with 6 px corners and a brass ring, and the game chat kept five old slate
buttons. Decision 102 S2 A: "the game's button look (its gold, 8 px corners, the white focus ring
with its dark halo, the outlined second button, its letter spacing) on every page and in the game
chat ... The pages keep their own two button sizes (40 px and 32 px)."

## What the player sees

### 1. The game's note on every control (Decision 101 S2 A)

Pointing at a control, or reaching it with the Tab key, shows the game's note beside it: a bold
title and, where there is more to say, one line. A click's focus shows none, a press hides it until
the pointer leaves, and a touch shows none (a phone's long press would otherwise leave it up). The
note follows its control: a pile that grows while the note is up shows the new count.

The words (digits in our own words, Decision 102; "your" on your own plate, the player's name on
theirs):

| # | Control | Title | Line |
|---|---|---|---|
| 1 | Library tile | Your library / Pat's library | 40 cards. (nearly empty: 3 cards left. Drawing from an empty library loses the game.; one: One card left. ...) |
| 2 | Graveyard tile | Your graveyard / Pat's graveyard | 3 cards. Open it to look through them. (+ "You can play some of them from there." when it glows) |
| 3 | Exile tile | Your exile / Pat's exile | as the graveyard |
| 4 | Sideboard tile | Your sideboard | 15 cards. Open it to look at them; nothing to choose. |
| 5 | The player's name | RudeLeft | That's you. (your own plate; none on the other) |
| 6 | The Belt | Champion's Belt | You hold the Champion's Belt. / Pat holds the Champion's Belt. |
| 7 | Counters (the count badge) | the counters' words, e.g. "2 experience counters" | Open it to see the whole list. |
| 8 | Dungeon | Lost Mine of Phandelver | In Cave Entrance. Open it to see the map. |
| 9 | Emblem | the emblem's name | what it says (or "An emblem.") |
| 10 | Poison | Poison | 3 poison counters. A player with 10 loses the game. |
| 11 | Damage prevented | Damage prevented | Prevent the next 3 damage to you this turn. |
| 12 | The gear | Game menu | Bigger text, Join voice, Concede and Abandon match. (Join voice only when the table has voice) |
| 13 | Chat: float | Float the chat | Move it over the battlefield, where you can drag it and size it. |
| 14 | Chat: dock | Dock the chat | Put it back on the edge of the battlefield. |
| 15 | Chat: pop out | Open the chat in its own window | It stays in step with the game. |
| 16 | Chat: pop in | Put the chat back in the game | Its own window closes. |
| 17 | Chat: close | Close the chat | Open it again from its tab. |
| 18 | Peek | Peek | Hold to see the battlefield (or hold Space). |
| 19 | Replay | Replay | Play this move again on the battlefield. |
| 20 | "Look at …" | Look at Lightning Bolt | Opens its close-up. |
| 21 | The colour choice | the colour's name (White, Blue ...) | -- |
| 22 | The sticker button | Used / Not now | why (e.g. "This sticker is already on a card.") |
| 23 | Power/toughness | Power and toughness | 7/7 with 2 damage (as before) |
| 24 | "Makes …" | Makes | Green or blue mana. |
| 25 | The card held in exile | the card's name (or "A face-down card") | Ixalan's Binding holds it in exile. |
| 26 | The curse tab | the Curse's name | A Curse on this player. |
| 27 | Cancel (casting, paying) | Cancel | It goes back to your hand. Nothing is spent. (Esc) |
| 28 | "The game was restarted" | Game 2 | The game was restarted. Turn 1 is this game's first turn. |
| +1 | The companion on the plate | the companion's name | Your companion. Pay 3 mana to put it into your hand. / Pat's companion. |

Found while building and given the same note (they showed the grey tooltip in a game too): the
Hall rank medal on a player's picture ("Reigning Proxic Champion", "In the Hall of Champions."),
and in the game chat the line's edited mark, its reactions, and the React, Edit and Delete buttons
("Answer this line with an emoji.", "Change your message.", "Remove this message for everyone.").
The lobby's chat, the plate's picture and name on the pages keep the browser's title there (pages
are not the game screen).

Every control keeps its `aria-label` (a screen reader's words are unchanged). Poison and damage
prevented gained `role="img"` so their label is read. The plate's sigils (spec 0185) now show their
note on the Tab key's focus too, as every other control does.

### 2. One button look (Decision 102 S2 A)

Every page's buttons are drawn in the game's look: the game's gold (main: `--c-main-top` to
`--c-main-bottom`, edge `--c-main-edge`, ink `--c-main-ink`), 8 px corners (`--radius-8`), the
white focus ring with its dark halo (`--c-focus`, `--shadow-focus-visible`, as on the game screen),
the outlined second button (gold line at 55%, gold words, no fill) and the game's letter spacing
(0.06em). The pages keep their two sizes, 40 px and 32 px. The game chat's buttons are the game's
own (`gs-win-btn`: Send the main gold, the emoji, Close, Delete and Cancel outlined). The notes
page's buttons (`pa-note-button`) follow the same look.

Measured before (main, 4c96869f) and after, on the same server (stack C) at 1920 x 1080, 17 page
views, 84 buttons, plus the Report window and Admin's "Reset the Belt":

| | Before | After |
|---|---|---|
| Corners | 6 px | 8 px |
| Letter spacing | 0.09em (1.44 px at 16, 1.26 px at 14) | 0.06em (0.96 px, 0.84 px) |
| Main | gradient #EBB25A to #D6963C, edge #F0C477 | the game's gold, #E6C27A to #C89A4C, edge #F0D49A |
| Second | brass words on a #5A4A30 line | gold #D9B26A words on a 55% gold line |
| Focus ring | 2 px brass #E0A44A, brass glow | 2 px white, offset 2 px, 5 px dark halo (rgba 0,0,0,0.7) |
| Heights | 16 at 40 px, 68 at 32 px | the same |
| Widths | -- | 1.7 to 9.2 px narrower (the letter spacing) |
| Wraps, clips, overlaps, page height | none new | none new |

The four buttons whose words sit on two "lines" in both measurements (the "i" mark, the arrow and
the ▾ are their own glyph boxes) keep their heights.

## What changed behind the scenes

- **`frontend/src/battlefield/ControlNote.tsx` (new):** `noteAttrs(title, line?)` writes
  `data-hover-note` and `data-hover-note-line` on a control; `ControlNotes` (one per screen, in
  `GameScreen.tsx`, the popped-out chat window and the catalog's `ScreenStage`) listens on its screen
  for pointer and focus and draws `ControlNote`, the sigils' note window (`bf-sigil-note`,
  `role="tooltip"`), placed beside the plate when the control is on one (`plateNotePlace`) and beside
  the control otherwise. One listener per screen, nothing per card (Phase 11's redraw budget). The
  name is `data-hover-note` so the card badges' existing `data-note` (spec 0178) keeps its meaning.
- **Its level:** `LEVEL.note` in `layers.ts`, `closeups + 100`, in the close-ups' family as the play
  log's card peek is: above windows and the chat (a note on a chat button must show), under nothing
  but loading. No new layer (UI-009).
- **The shared pieces:** `FitName`, `BeltMark` and `Avatar` take the game's note when the game
  draws them and keep their `title` on the pages; `LobbyChat`'s `look="game"` uses the note and the
  game's buttons.
- **The pages:** `shell/base.css` imports `look-tokens.css` and `main.tsx` calls
  `ensureColourStyles()`, so the page family reads the same names as the game (one source). The old
  slate `.pa-button` family is gone, and with it the three leftover rules that pointed at nothing
  (`.gs-inspect-text .pa-button`, `.gs-peek-foot .pa-button`, `.gs-spectator-over-buttons
  .pa-button`) and the chat's red delete rule. The main bundle grows by the colour list (about 18 KB
  before gzip).

### The gate (`ci/check-notes.mjs`, AGENTS UI-017)

Fails a `title=` on a lowercase JSX element (or a forwarding component, `WindowButton`), a `title`
key in a spread object, `setAttribute("title", ...)`, `.title =` and an SVG `<title>`, in
`frontend/src/battlefield` (tests, `Dev*Page`s and `catalog/` aside) and the shared pieces the game
draws (`matchText.tsx`, `LobbyChat.tsx`, `FitName.tsx`, `BeltMark.tsx`, `avatars.tsx`,
`Hourglass.tsx`). Four allowed exceptions, each explained in the script: the page-side `title` of
`FitName`, `BeltMark` and the rank medal, and the presence dot's status on the pages. An allowed
line that is gone fails too (the list only shrinks). `--self-test`: 21 planted cases. In CI's checks
job and so in `ci/preflight.mjs`.

**Bite check:** run on `git archive 4c96869f frontend/src` (the tree before this spec) it fails 34
places: 27 in the battlefield, the game chat's 5, `BeltMark` and the medal. It does not catch
`FitName`'s old `<Tag title={name}>` (an element held in a capitalised variable reads as a
component); that one is held by `fixes0234.test.tsx` instead.

*(2026-12-21, a documentation check: spec 0238 widened this gate (`createElement`, a props object
kept in a name, sub-folders, the shared pieces found by `ci/game-scope.mjs`) and added a fifth
allowed place, the pages' report coin in `ReportDialog.tsx`; spec 0250 widened `BeltMark`'s entry
to any `title=` there. The self-test is now 36 cases.)*

## Rules and boundaries

- Presentation only: no question, answer, option or state reaches the engine differently.
- No new layer, colour or look value: the note is the sigils' note; the buttons read the game's
  names.
- No "click" in the words (UI-011): "Open it", "Hold".
- The pages keep their sizes and their layout (Canvas 43 measured, re-measured above).

## Acceptance tests

- **F-0234-A** (`frontend/src/battlefield/fixes0234.test.tsx`): pointing shows the title and line
  in the sigils' note window, leaving hides it; a press hides it until the pointer leaves; a touch
  shows none; the Tab key's focus shows it, a click's does not; the words follow the control; counts
  as the game writes them ("No cards", "One card", "12 cards").
- **F-0234-B**: no element in any catalog drawing has a `title` (the catalog's own labels aside);
  the plate, table and window pieces carry the note; poison and damage prevented keep their screen
  reader's words; Peek keeps its accessible name; the shared pieces keep their page title.
- **F-0234-C**: the page family reads the game's names (corners, spacing, main, second), the same
  focus ring as the game screen, the two sizes; the slate button and the leftover rules are gone;
  the game chat's buttons are `gs-win-btn`.
- The page tests (account, auth, page-frame, pages0140, lobby, admin, decks, belt-records) on a
  local stack; the measurement above; a real game showing the notes.
- Catalog: `win-control-note` (the note), `btn-chat` (the chat's buttons), `btn-page` (the page
  buttons); compliance matrix rows.

## As built (2026-12-18)

Built in a worktree from 4c96869f. Shots in `local/notes/phase-12/shots/0234/` (owner's PC): every
page before and after (`page-<view>-{before,after}.png`), each page's focus ring
(`focus-<view>-{before,after}.png`, the Report window and "Reset the Belt" included), and the game
notes from a real game on stack C (`game-*.png`).

## Follow-up (2026-12-18, the coordinator's review)

- The library warning (`libraryWords`, shared with the tile's `aria-label`) follows Decision 102:
  "3 cards left", "2 cards left", "One card left" (through spec 0232's `countWords`); its tests
  (`SeeingWhatHappened.test.ts`, `wording0113b.test.tsx`) hold the digits and no number word, and
  `ci/check-words.mjs`'s self-test plants the old "Three cards left. ..." and the gate fails it.
- A note's count is written by the same `countWords` (`countNote`): "No cards", "One card",
  "12 cards" -- one thing in a word, as Decision 102 keeps it, every other count in digits.

## Not done

- The pages' own `title` tooltips (lobby chat, plate pictures on the pages) stay: Decision 101 is
  the game screen's.

*(2026-12-22, a documentation check: "every control keeps its `aria-label`" and the `role="img"` and `role="tooltip"` above
held until spec 0260 item 4 (Decision 125) took every `aria-*` and `role` out; a picture-only control is named by its note,
and `check-notes` no longer counts an `aria-label` as naming a button.)*
