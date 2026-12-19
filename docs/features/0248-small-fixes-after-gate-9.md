# 0248 — Small fixes after Gate 9

**Status:** **Approved by the owner 2026-12-19 (in chat: "go ahead a correct the small fixes you stated").**
**Built, released in 1.111.1.**

Plain bugs, one fix each (Phase 12 Decision 4): no new look, word or option.

## What changes

1. **The right card's picture.** When the other player's Barter in Blood asked you to sacrifice and you held a Barter in
   Blood of your own, the window could show yours. A question now shows the card the game names by its id, else the spell on
   the stack as the stack shows it, else one of that name on the table. Your hand only counts for a question
   about a card still in your hand (its kicker).
2. **A deck import asks the card checker twice.** Java itself crashed once while a deck was being checked
   (2026-12-19, stack B, in its own compiler), and the import was refused. A checker that dies without an answer is
   asked once more, in the time that is left, as a game's start has done since spec 0126. One that stays silent to
   the end is not.
3. **The long stack's "8 more" mark stays off the card being cast** when a "×12" beside it pushes it left: the card
   moves as far. Nine of one trigger, drawn as one card, now count as one card of the stack here too.
4. **A Lab game that never reached its moment gets one more game, not two** (Decision 111, AGENTS TEST-013): 16 scripts.
   One that misses twice fails, so CI plays no third.
5. **Out-of-date documents** (deep dive 3: D-04, D-05, D-06, D-08, D-24, D-25, and D-27's five checked fields):
   the sideboard, the second engine patch (now counted by `check-software-index.py`), CR 708.5, the latest version, the
   set-up commands, the Phase 12 standards and canvas list. The `LOG_LEVEL` setting did nothing and is gone.

## Rules check

Nothing about a rule changes: no question, answer or option. Item 1 shows only what the stack already shows
everyone (HID rules): a card gone from every place you can see gets no picture.

## Checks

| | |
|---|---|
| 1 | `QuestionWindows.test.ts`: theirs, not yours of the same name; by id; none when it is gone; your kicker |
| 2 | `CardCheckerSilenceTest`: a crash, then an answer; two deaths; a silent one asked once |
| 3 | `stepAside.test.ts`, at six screen sizes |
| 4 | `check-lab-verdicts.py` |
