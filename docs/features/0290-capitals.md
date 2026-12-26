# 0290 — One rule for capital letters

**Status:** Built, released in 1.135.0 (2026-12-26). Approved (Decision 166, 2026-12-25). The canvas is
`local/notes/canvases/canvas-89-capitals/index.html`. The standard is `docs/standards/CAPITALS.md` (AGENTS UI-022).

## What players see

Names, titles, buttons, menus and settings have their main words capitalized on every page and in the game: "Open a
Room", "Which Resolves First?", "Email New Reports". Notes, statuses and messages start with a capital and go on as a
sentence: "Nobody away", "Your move". Nothing else about a page or a window changes; no button got wider or taller.

## How it works

- The pages' own words are written with their capitals.
- A game window's title and buttons are capitalized where they are drawn: `Titled` in the window's kicker, its buttons,
  the pile viewer, the report window, the plate's window, the close-up's sections and the act button. The words that
  come from the server, and the sentences that use them, are not touched.
- A question that a card asks in its printed words, and the choices a card lists, stay as printed.
- A new deck is called "New Deck"; one already made keeps its name.
- A report's "Where Were You?" is sent with the new words; the emails read the old ones too.

## Tests

`mainWords.test.ts` (the rule), `ci/check-capitals.mjs` with its self-test, and the page and game tests that read titles
and buttons.
